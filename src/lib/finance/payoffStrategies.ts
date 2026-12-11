import { Loan, PayoffStrategyResult } from '../../types/finance';
import { addMonthsWithAnchorDay, todayISO } from '../format';
import { calculateFixedMonthlyPaymentCents, getTotalTermMonths } from './amortization';

interface SimLoan {
  id: string;
  name: string;
  balanceCents: number;
  startingBalanceCents: number;
  annualRate: number;
  monthlyPICents: number;
  paidOffMonth: number | null;
}

function initSimLoans(loans: Loan[]): SimLoan[] {
  return loans
    .filter(
      (l) =>
        (l.status === 'Active' || l.status === 'Upcoming') &&
        l.currentBalanceCents > 0
    )
    .map((l) => {
      const months = getTotalTermMonths(l.termCount, l.termUnit);
      const pi =
        l.scheduledMonthlyPICents > 0
          ? l.scheduledMonthlyPICents
          : calculateFixedMonthlyPaymentCents(
              l.originalPrincipalCents,
              l.interestRateAnnual,
              months
            );
      return {
        id: l.id,
        name: l.name,
        balanceCents: l.currentBalanceCents,
        startingBalanceCents: l.currentBalanceCents,
        annualRate: l.interestRateAnnual,
        monthlyPICents: Math.max(100, pi), // guard against zero payment stalling
        paidOffMonth: null,
      };
    });
}

function runSimulation(
  loans: Loan[],
  strategy: 'snowball' | 'avalanche',
  extraMonthlyBudgetCents: number,
  maxMonths = 600
): {
  totalInterestCents: number;
  monthsRequired: number;
  monthlyBalances: number[];
  payoffOrder: Array<{
    loanId: string;
    loanName: string;
    payoffMonth: number;
    startingBalanceCents: number;
    interestRateAnnual: number;
  }>;
} {
  const simLoans = initSimLoans(loans);
  if (simLoans.length === 0) {
    return {
      totalInterestCents: 0,
      monthsRequired: 0,
      monthlyBalances: [0],
      payoffOrder: [],
    };
  }

  let totalInterestCents = 0;
  const monthlyBalances: number[] = [
    simLoans.reduce((s, l) => s + l.balanceCents, 0),
  ];
  const payoffOrder: Array<{
    loanId: string;
    loanName: string;
    payoffMonth: number;
    startingBalanceCents: number;
    interestRateAnnual: number;
  }> = [];

  const totalMinimumPool = simLoans.reduce((s, l) => s + l.monthlyPICents, 0);
  let month = 0;

  while (
    simLoans.some((l) => l.balanceCents > 0) &&
    month < maxMonths
  ) {
    month++;
    let availableBudget = totalMinimumPool + Math.max(0, extraMonthlyBudgetCents);

    // 1. Accrue monthly interest on all open loans
    for (const l of simLoans) {
      if (l.balanceCents <= 0) continue;
      const interest = Math.round(l.balanceCents * (l.annualRate / 100 / 12));
      totalInterestCents += interest;
      l.balanceCents += interest;
    }

    // 2. Pay minimum required on each open loan first
    for (const l of simLoans) {
      if (l.balanceCents <= 0) continue;
      const payment = Math.min(l.balanceCents, l.monthlyPICents);
      l.balanceCents -= payment;
      availableBudget = Math.max(0, availableBudget - payment);
      if (l.balanceCents === 0 && l.paidOffMonth === null) {
        l.paidOffMonth = month;
        payoffOrder.push({
          loanId: l.id,
          loanName: l.name,
          payoffMonth: month,
          startingBalanceCents: l.startingBalanceCents,
          interestRateAnnual: l.annualRate,
        });
      }
    }

    // 3. Apply remaining budget (extra budget + freed minimums from paid-off loans) by strategy
    while (availableBudget > 0 && simLoans.some((l) => l.balanceCents > 0)) {
      const openLoans = simLoans.filter((l) => l.balanceCents > 0);
      openLoans.sort((a, b) => {
        if (strategy === 'snowball') {
          if (a.balanceCents !== b.balanceCents) {
            return a.balanceCents - b.balanceCents;
          }
          return b.annualRate - a.annualRate;
        } else {
          if (a.annualRate !== b.annualRate) {
            return b.annualRate - a.annualRate;
          }
          return a.balanceCents - b.balanceCents;
        }
      });

      const target = openLoans[0];
      const extraPay = Math.min(target.balanceCents, availableBudget);
      target.balanceCents -= extraPay;
      availableBudget -= extraPay;

      if (target.balanceCents === 0 && target.paidOffMonth === null) {
        target.paidOffMonth = month;
        payoffOrder.push({
          loanId: target.id,
          loanName: target.name,
          payoffMonth: month,
          startingBalanceCents: target.startingBalanceCents,
          interestRateAnnual: target.annualRate,
        });
      }
    }

    const totalRemaining = simLoans.reduce((s, l) => s + l.balanceCents, 0);
    monthlyBalances.push(totalRemaining);
  }

  return {
    totalInterestCents,
    monthsRequired: month,
    monthlyBalances,
    payoffOrder,
  };
}

export function simulateDebtPayoffStrategy(
  loans: Loan[],
  strategy: 'snowball' | 'avalanche',
  extraMonthlyBudgetCents: number,
  startDateIso = todayISO()
): PayoffStrategyResult {
  const baseline = runSimulation(loans, strategy, 0);
  const accelerated = runSimulation(
    loans,
    strategy,
    extraMonthlyBudgetCents
  );

  const maxLen = Math.max(
    baseline.monthlyBalances.length,
    accelerated.monthlyBalances.length
  );

  const timeline: PayoffStrategyResult['timeline'] = [];
  // Sample points cleanly so charts remain fast even for 30-year mortgages
  const step = maxLen > 120 ? Math.ceil(maxLen / 60) : 1;
  for (let i = 0; i < maxLen; i += step) {
    const dateIso = addMonthsWithAnchorDay(startDateIso, i, 1);
    const label = dateIso.slice(0, 7); // YYYY-MM
    timeline.push({
      monthIndex: i,
      dateLabel: label,
      totalRemainingBalanceCents:
        accelerated.monthlyBalances[i] ?? 0,
      baselineRemainingBalanceCents:
        baseline.monthlyBalances[i] ?? 0,
    });
  }
  // Ensure final point is included
  if ((maxLen - 1) % step !== 0 && maxLen > 1) {
    const lastIdx = maxLen - 1;
    timeline.push({
      monthIndex: lastIdx,
      dateLabel: addMonthsWithAnchorDay(startDateIso, lastIdx, 1).slice(0, 7),
      totalRemainingBalanceCents:
        accelerated.monthlyBalances[lastIdx] ?? 0,
      baselineRemainingBalanceCents:
        baseline.monthlyBalances[lastIdx] ?? 0,
    });
  }

  const debtFreeDate = addMonthsWithAnchorDay(
    startDateIso,
    accelerated.monthsRequired,
    1
  );

  return {
    strategy,
    debtFreeDate,
    monthsRequired: accelerated.monthsRequired,
    totalInterestCents: accelerated.totalInterestCents,
    baselineInterestCents: baseline.totalInterestCents,
    interestSavedCents: Math.max(
      0,
      baseline.totalInterestCents - accelerated.totalInterestCents
    ),
    payoffOrder: accelerated.payoffOrder.map((p) => ({
      ...p,
      payoffDate: addMonthsWithAnchorDay(startDateIso, p.payoffMonth, 1),
    })),
    timeline,
  };
}
