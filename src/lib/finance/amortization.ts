import {
  AmortizationRow,
  AmortizationSummary,
  ExtraAllocationMode,
  ExtraPaymentComparison,
  Loan,
  LoanRateHistory,
  PaymentFrequency,
  PaymentRecord,
} from '../../types/finance';
import {
  addDaysISO,
  addMonthsWithAnchorDay,
  diffDaysISO,
  todayISO,
} from '../format';

export function getTotalTermMonths(
  termCount: number,
  termUnit: 'months' | 'years'
): number {
  const safeCount = Math.max(0, Math.round(termCount));
  return termUnit === 'years' ? safeCount * 12 : safeCount;
}

export function getPeriodsPerYear(frequency: PaymentFrequency): number {
  switch (frequency) {
    case 'weekly':
      return 52;
    case 'biweekly':
      return 26;
    case 'quarterly':
      return 4;
    case 'monthly':
    default:
      return 12;
  }
}

/**
 * Standard fixed-rate periodic payment formula:
 * P * r / (1 - (1 + r)^(-n))
 * Handles zero-interest loans cleanly.
 */
export function calculatePeriodicPaymentCents(
  principalCents: number,
  annualRatePercent: number,
  totalPeriods: number,
  frequency: PaymentFrequency = 'monthly'
): number {
  if (principalCents <= 0 || totalPeriods <= 0) return 0;
  if (annualRatePercent <= 0) {
    return Math.round(principalCents / totalPeriods);
  }
  const periodsPerYear = getPeriodsPerYear(frequency);
  const r = annualRatePercent / 100 / periodsPerYear;
  const factor = Math.pow(1 + r, -totalPeriods);
  const payment = (principalCents * r) / (1 - factor);
  return Math.round(payment);
}

export function calculateFixedMonthlyPaymentCents(
  principalCents: number,
  annualRatePercent: number,
  totalMonths: number
): number {
  return calculatePeriodicPaymentCents(
    principalCents,
    annualRatePercent,
    totalMonths,
    'monthly'
  );
}

export function nextDueDateForPeriod(
  firstPaymentDueDate: string,
  periodIndex1Based: number,
  frequency: PaymentFrequency,
  anchorDueDay?: number
): string {
  const offset = periodIndex1Based - 1;
  switch (frequency) {
    case 'weekly':
      return addDaysISO(firstPaymentDueDate, offset * 7);
    case 'biweekly':
      return addDaysISO(firstPaymentDueDate, offset * 14);
    case 'quarterly':
      return addMonthsWithAnchorDay(
        firstPaymentDueDate,
        offset * 3,
        anchorDueDay
      );
    case 'monthly':
    default:
      return addMonthsWithAnchorDay(firstPaymentDueDate, offset, anchorDueDay);
  }
}

export function getEffectiveAnnualRate(
  baseRate: number,
  dueDate: string,
  rateHistory?: LoanRateHistory[]
): number {
  if (!rateHistory || rateHistory.length === 0) return baseRate;
  const sorted = [...rateHistory].sort((a, b) =>
    a.effectiveDate.localeCompare(b.effectiveDate)
  );
  let activeRate = baseRate;
  for (const item of sorted) {
    if (item.effectiveDate <= dueDate) {
      activeRate = item.interestRateAnnual;
    }
  }
  return activeRate;
}

export interface ScheduleOptions {
  rateHistory?: LoanRateHistory[];
  recordedPayments?: PaymentRecord[];
  oneTimeExtra?: {
    effectiveDate?: string;
    monthIndex?: number; // 1-based period index
    amountCents: number;
    allocationMode: ExtraAllocationMode;
  };
  recurringExtra?: {
    amountCents: number;
    startDate?: string;
    allocationMode: ExtraAllocationMode;
  };
  yearlyExtra?: {
    amountCents: number;
    allocationMode: ExtraAllocationMode;
  };
  recastAfterExtra?: boolean;
  recastTargetPeriods?: number;
  fromCurrentBalance?: boolean;
  maxPeriods?: number;
}

export function generateAmortizationSchedule(
  loan: Loan,
  options: ScheduleOptions = {}
): AmortizationSummary {
  const {
    rateHistory,
    recordedPayments = [],
    oneTimeExtra,
    recurringExtra,
    yearlyExtra,
    recastAfterExtra = false,
    recastTargetPeriods,
    fromCurrentBalance = false,
    maxPeriods = 720,
  } = options;

  const totalMonths = getTotalTermMonths(loan.termCount, loan.termUnit);
  const periodsPerYear = getPeriodsPerYear(loan.paymentFrequency);
  const totalTermPeriods =
    loan.paymentFrequency === 'monthly'
      ? totalMonths
      : Math.max(1, Math.round((totalMonths / 12) * periodsPerYear));

  const baseMonthlyPICents =
    loan.scheduledMonthlyPICents > 0
      ? loan.scheduledMonthlyPICents
      : calculatePeriodicPaymentCents(
          loan.originalPrincipalCents,
          loan.interestRateAnnual,
          totalTermPeriods,
          loan.paymentFrequency
        );

  const itemizedEscrow =
    (loan.propertyTaxCents || 0) +
    (loan.homeownersInsuranceCents || 0) +
    (loan.mortgageInsuranceCents || 0);
  const effectiveEscrow =
    loan.escrowCents > 0 ? loan.escrowCents : itemizedEscrow;
  const escrowAndFeesCents = effectiveEscrow + (loan.otherFeesCents || 0);

  const rows: AmortizationRow[] = [];
  let balance = fromCurrentBalance
    ? loan.currentBalanceCents
    : loan.originalPrincipalCents;

  if (loan.status === 'Paid Off' && fromCurrentBalance) {
    balance = 0;
  }

  let cumulativePrincipal = 0;
  let cumulativeInterest = 0;
  let hasNegativeAmortization = false;
  let warningMessage: string | undefined;

  if (loan.calculationMethod === 'precomputed') {
    warningMessage =
      'Precomputed interest loan: extra payments may not automatically reduce future interest. Check your lender payoff quote for exact balance treatment.';
  }

  // Index recorded payments by period or dueDate so actuals are preserved,
  // and collect standalone/extra-only payments so they also reduce principal.
  const paymentsByPeriod = new Map<number, PaymentRecord>();
  const paymentsByDueDate = new Map<string, PaymentRecord>();
  const standaloneExtras: PaymentRecord[] = [];
  for (const p of recordedPayments) {
    const isStandaloneExtra =
      !p.schedulePeriodIndex &&
      p.principalPaidCents === 0 &&
      p.interestPaidCents === 0 &&
      p.extraPrincipalCents > 0;
    if (isStandaloneExtra) {
      standaloneExtras.push(p);
      continue;
    }
    if (p.schedulePeriodIndex) {
      paymentsByPeriod.set(p.schedulePeriodIndex, p);
    } else {
      paymentsByDueDate.set(p.scheduledDueDate, p);
    }
  }
  const appliedStandaloneIds = new Set<string>();

  let currentScheduledPI = baseMonthlyPICents;
  let oneTimeApplied = false;
  let prevDate = loan.originationDate || loan.startDate;
  const startDateAnchor = fromCurrentBalance
    ? getNextUpcomingDueDate(loan)
    : loan.firstPaymentDueDate;

  // For precomputed interest, total interest over the original term is fixed
  const precomputedTotalInterest =
    loan.calculationMethod === 'precomputed'
      ? Math.max(
          0,
          baseMonthlyPICents * totalTermPeriods - loan.originalPrincipalCents
        )
      : 0;
  const precomputedInterestPerPeriod =
    totalTermPeriods > 0
      ? Math.round(precomputedTotalInterest / totalTermPeriods)
      : 0;

  let period = 1;
  while (balance > 0 && period <= maxPeriods) {
    const dueDate = nextDueDateForPeriod(
      startDateAnchor,
      period,
      loan.paymentFrequency,
      loan.paymentDueDay
    );
    const activeRate = getEffectiveAnnualRate(
      loan.interestRateAnnual,
      dueDate,
      rateHistory
    );

    const recorded =
      !fromCurrentBalance
        ? paymentsByPeriod.get(period) || paymentsByDueDate.get(dueDate)
        : undefined;

    if (recorded && (recorded.status === 'Paid' || recorded.status === 'Partially Paid' || recorded.status === 'Paid Ahead')) {
      const principalPaid = Math.min(balance, recorded.principalPaidCents);
      let extraFromStandalone = 0;
      for (const sp of standaloneExtras) {
        if (!appliedStandaloneIds.has(sp.id) && sp.actualPaymentDate <= dueDate) {
          appliedStandaloneIds.add(sp.id);
          extraFromStandalone += sp.extraPrincipalCents;
        }
      }
      const extraPaid = Math.min(
        Math.max(0, balance - principalPaid),
        recorded.extraPrincipalCents + extraFromStandalone
      );
      const closing = Math.max(0, balance - principalPaid - extraPaid);
      cumulativePrincipal += principalPaid + extraPaid;
      cumulativeInterest += recorded.interestPaidCents;

      rows.push({
        period,
        dueDate: recorded.scheduledDueDate,
        interestRateAnnual: activeRate,
        openingBalanceCents: balance,
        scheduledPaymentCents: recorded.amountDueCents,
        principalCents: principalPaid,
        interestCents: recorded.interestPaidCents,
        extraPrincipalCents: extraPaid,
        escrowAndFeesCents: recorded.escrowPaidCents + recorded.feesPaidCents,
        closingBalanceCents: closing,
        cumulativePrincipalCents: cumulativePrincipal,
        cumulativeInterestCents: cumulativeInterest,
        isNegativeAmortization: false,
        isPaid: recorded.status === 'Paid' || recorded.status === 'Paid Ahead',
        isActual: true,
        actualStatus: recorded.status,
      });

      balance = closing;
      prevDate = dueDate;
      period++;
      continue;
    }

    // Calculate interest for this period
    let interestCents = 0;
    if (loan.calculationMethod === 'precomputed') {
      interestCents = precomputedInterestPerPeriod;
    } else if (loan.calculationMethod === 'daily_simple') {
      const elapsedDays = Math.max(1, diffDaysISO(prevDate, dueDate));
      const dayCount = loan.dayCountConvention || 365;
      interestCents = Math.round(
        balance * (activeRate / 100) * (elapsedDays / dayCount)
      );
    } else {
      // Standard monthly / periodic amortization
      const periodicRate = activeRate / 100 / periodsPerYear;
      interestCents = Math.round(balance * periodicRate);
    }

    // Determine scheduled P&I (handle recast if rate changed or extra applied)
    let scheduledPI = currentScheduledPI;
    const totalDueBeforeCap = balance + interestCents;

    // On the final contractual period of a non-overridden standard loan,
    // absorb minor per-period rounding residuals (e.g. < $1/period) so the term finishes cleanly.
    if (
      period === totalTermPeriods &&
      !loan.isPaymentOverridden &&
      !oneTimeExtra &&
      !recurringExtra &&
      totalDueBeforeCap > scheduledPI &&
      totalDueBeforeCap - scheduledPI <= totalTermPeriods
    ) {
      scheduledPI = totalDueBeforeCap;
    }

    if (scheduledPI > totalDueBeforeCap) {
      scheduledPI = totalDueBeforeCap;
    }

    let isNegAm = false;
    if (scheduledPI < interestCents && balance > 0) {
      isNegAm = true;
      hasNegativeAmortization = true;
      warningMessage =
        'Scheduled payment is insufficient to cover accrued interest (negative amortization).';
    }

    const regularPrincipalCents = isNegAm
      ? scheduledPI - interestCents // negative principal increases balance
      : Math.min(balance, Math.max(0, scheduledPI - interestCents));

    let extraPrincipalCents = 0;

    // Apply any unlinked standalone extra-principal payments whose date <= dueDate
    if (!fromCurrentBalance && loan.calculationMethod !== 'precomputed') {
      for (const sp of standaloneExtras) {
        if (!appliedStandaloneIds.has(sp.id) && sp.actualPaymentDate <= dueDate) {
          appliedStandaloneIds.add(sp.id);
          extraPrincipalCents += sp.extraPrincipalCents;
        }
      }
    }

    // One-time extra payment (supports either monthIndex or effectiveDate)
    const oneTimeMatches =
      oneTimeExtra &&
      !oneTimeApplied &&
      oneTimeExtra.amountCents > 0 &&
      (oneTimeExtra.monthIndex !== undefined
        ? period >= oneTimeExtra.monthIndex
        : oneTimeExtra.effectiveDate
          ? dueDate >= oneTimeExtra.effectiveDate
          : false);

    if (oneTimeMatches && oneTimeExtra) {
      oneTimeApplied = true;
      if (
        oneTimeExtra.allocationMode === 'principal_only' ||
        oneTimeExtra.allocationMode === 'standard_lender'
      ) {
        if (loan.calculationMethod !== 'precomputed') {
          extraPrincipalCents += oneTimeExtra.amountCents;
        }
      }
    }

    // Recurring extra payment
    if (recurringExtra && recurringExtra.amountCents > 0) {
      const startOk =
        !recurringExtra.startDate || dueDate >= recurringExtra.startDate;
      if (
        startOk &&
        (recurringExtra.allocationMode === 'principal_only' ||
          recurringExtra.allocationMode === 'standard_lender') &&
        loan.calculationMethod !== 'precomputed'
      ) {
        extraPrincipalCents += recurringExtra.amountCents;
      }
    }

    // Yearly extra payment (every 12th period)
    if (
      yearlyExtra &&
      yearlyExtra.amountCents > 0 &&
      period % periodsPerYear === 0 &&
      (yearlyExtra.allocationMode === 'principal_only' ||
        yearlyExtra.allocationMode === 'standard_lender') &&
      loan.calculationMethod !== 'precomputed'
    ) {
      extraPrincipalCents += yearlyExtra.amountCents;
    }

    // Cap extra principal so balance never goes negative
    const remainingAfterRegular = Math.max(0, balance - regularPrincipalCents);
    extraPrincipalCents = Math.min(remainingAfterRegular, extraPrincipalCents);

    const closingBalanceCents = Math.max(
      0,
      balance - regularPrincipalCents - extraPrincipalCents
    );

    cumulativePrincipal += Math.max(
      0,
      regularPrincipalCents + extraPrincipalCents
    );
    cumulativeInterest += interestCents;

    rows.push({
      period,
      dueDate,
      interestRateAnnual: activeRate,
      openingBalanceCents: balance,
      scheduledPaymentCents: scheduledPI,
      principalCents: regularPrincipalCents,
      interestCents,
      extraPrincipalCents,
      escrowAndFeesCents,
      closingBalanceCents,
      cumulativePrincipalCents: cumulativePrincipal,
      cumulativeInterestCents: cumulativeInterest,
      isNegativeAmortization: isNegAm,
      isPaid: false,
      isActual: false,
    });

    balance = closingBalanceCents;
    prevDate = dueDate;

    // If recasting after extra payment, recalculate scheduled P&I over remaining periods
    const targetPeriods = recastTargetPeriods ?? totalTermPeriods;
    if (
      recastAfterExtra &&
      extraPrincipalCents > 0 &&
      balance > 0 &&
      targetPeriods - period > 0
    ) {
      currentScheduledPI = calculatePeriodicPaymentCents(
        balance,
        activeRate,
        targetPeriods - period,
        loan.paymentFrequency
      );
    }

    if (isNegAm && period >= Math.min(totalTermPeriods, 120)) {
      // Stop runaway negative amortization loop
      break;
    }

    period++;
  }

  const remainingRows = rows.filter((r) => !r.isPaid);
  const totalInterestCents = rows.reduce((sum, r) => sum + r.interestCents, 0);
  const remainingInterestCents = remainingRows.reduce(
    (sum, r) => sum + r.interestCents,
    0
  );
  const lastRow = rows[rows.length - 1];

  return {
    rows,
    monthlyPICents: currentScheduledPI,
    totalPaymentsCount: rows.length,
    remainingPaymentsCount: remainingRows.length,
    totalInterestCents,
    remainingInterestCents,
    payoffDate: lastRow ? lastRow.dueDate : todayISO(),
    hasNegativeAmortization,
    warningMessage,
  };
}

/**
 * Finds the next upcoming due date >= today (or the first unpaid scheduled date)
 * based on the loan's firstPaymentDueDate and paymentDueDay.
 */
export function getNextUpcomingDueDate(
  loan: Loan,
  referenceDate = todayISO()
): string {
  if (loan.status === 'Paid Off' || loan.status === 'Archived') {
    return loan.firstPaymentDueDate;
  }
  const first = loan.firstPaymentDueDate;
  if (first >= referenceDate) return first;

  for (let i = 1; i <= 720; i++) {
    const candidate = nextDueDateForPeriod(
      first,
      i,
      loan.paymentFrequency,
      loan.paymentDueDay
    );
    if (candidate >= referenceDate) {
      return candidate;
    }
  }
  return first;
}

/**
 * Compares original repayment vs accelerated repayment (one-time and/or recurring extra payment).
 */
export function compareExtraPaymentScenarios(
  loan: Loan,
  params: {
    oneTimeExtraCents?: number;
    oneTimeEffectiveDate?: string;
    oneTimeMonthIndex?: number;
    recurringExtraCents?: number;
    yearlyExtraCents?: number;
    allocationMode?: ExtraAllocationMode;
    recastAfterExtra?: boolean;
    rateHistory?: LoanRateHistory[];
  }
): ExtraPaymentComparison {
  const {
    oneTimeExtraCents = 0,
    oneTimeEffectiveDate = getNextUpcomingDueDate(loan),
    oneTimeMonthIndex,
    recurringExtraCents = 0,
    yearlyExtraCents = 0,
    allocationMode = 'principal_only',
    recastAfterExtra = false,
    rateHistory,
  } = params;

  const original = generateAmortizationSchedule(loan, {
    fromCurrentBalance: true,
    rateHistory,
  });

  const accelerated = generateAmortizationSchedule(loan, {
    fromCurrentBalance: true,
    rateHistory,
    oneTimeExtra:
      oneTimeExtraCents > 0
        ? {
            effectiveDate: oneTimeEffectiveDate,
            monthIndex: oneTimeMonthIndex,
            amountCents: oneTimeExtraCents,
            allocationMode,
          }
        : undefined,
    recurringExtra:
      recurringExtraCents > 0
        ? {
            amountCents: recurringExtraCents,
            allocationMode,
          }
        : undefined,
    yearlyExtra:
      yearlyExtraCents > 0
        ? {
            amountCents: yearlyExtraCents,
            allocationMode,
          }
        : undefined,
    recastAfterExtra,
    recastTargetPeriods: original.remainingPaymentsCount,
  });

  const totalExtraPrincipalCents = accelerated.rows.reduce(
    (sum, r) => sum + r.extraPrincipalCents,
    0
  );

  return {
    originalPayoffDate: original.payoffDate,
    newPayoffDate: accelerated.payoffDate,
    originalRemainingInterestCents: original.remainingInterestCents,
    newRemainingInterestCents: accelerated.remainingInterestCents,
    interestSavedCents: Math.max(
      0,
      original.remainingInterestCents - accelerated.remainingInterestCents
    ),
    paymentsSaved: Math.max(
      0,
      original.remainingPaymentsCount - accelerated.remainingPaymentsCount
    ),
    totalExtraPrincipalCents,
    recastMonthlyPICents: recastAfterExtra
      ? accelerated.monthlyPICents
      : undefined,
    originalSchedule: original.rows,
    acceleratedSchedule: accelerated.rows,
  };
}
