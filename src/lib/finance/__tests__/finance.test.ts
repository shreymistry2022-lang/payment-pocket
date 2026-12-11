import { describe, expect, it } from 'vitest';
import { Loan, LoanRateHistory } from '../../../types/finance';
import {
  calculateFixedMonthlyPaymentCents,
  compareExtraPaymentScenarios,
  generateAmortizationSchedule,
} from '../amortization';
import { simulateDebtPayoffStrategy } from '../payoffStrategies';
import { addMonthsWithAnchorDay, isLeapYear } from '../../format';

function makeLoan(overrides: Partial<Loan> = {}): Loan {
  return {
    id: 'test-loan',
    householdId: 'hh-1',
    isSample: false,
    name: 'Test Loan',
    category: 'Auto Loan',
    lender: 'Test Bank',
    primaryMemberId: 'm-1',
    originalPrincipalCents: 2500000, // $25,000
    currentBalanceCents: 2500000,
    interestRateAnnual: 6.5,
    interestType: 'Fixed',
    calculationMethod: 'standard_monthly',
    termCount: 60,
    termUnit: 'months',
    originationDate: '2026-01-01',
    startDate: '2026-01-01',
    firstPaymentDueDate: '2026-02-01',
    calculatedMonthlyPICents: 48915,
    scheduledMonthlyPICents: 48915,
    isPaymentOverridden: false,
    propertyTaxCents: 0,
    homeownersInsuranceCents: 0,
    mortgageInsuranceCents: 0,
    otherFeesCents: 0,
    escrowCents: 0,
    totalMonthlyPaymentCents: 48915,
    paymentFrequency: 'monthly',
    paymentDueDay: 1,
    autopayEnabled: false,
    status: 'Active',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('Date & Leap Year Handling', () => {
  it('identifies leap years accurately', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2025)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
  });

  it('preserves 31st anchor due day across shorter months and leap years', () => {
    expect(addMonthsWithAnchorDay('2024-01-31', 1, 31)).toBe('2024-02-29');
    expect(addMonthsWithAnchorDay('2025-01-31', 1, 31)).toBe('2025-02-28');
    expect(addMonthsWithAnchorDay('2024-01-31', 2, 31)).toBe('2024-03-31');
    expect(addMonthsWithAnchorDay('2024-01-31', 3, 31)).toBe('2024-04-30');
  });
});

describe('Fixed-Rate & Zero-Interest Amortization', () => {
  it('calculates standard fixed monthly payment accurately', () => {
    // $25,000 at 6.5% for 60 months = $489.15
    const pmt = calculateFixedMonthlyPaymentCents(2500000, 6.5, 60);
    expect(pmt).toBe(48915);

    // $250,000 at 5.5% for 360 months = $1,419.47
    const mortgagePmt = calculateFixedMonthlyPaymentCents(25000000, 5.5, 360);
    expect(mortgagePmt).toBe(141947);
  });

  it('handles zero-interest loans cleanly', () => {
    const loan = makeLoan({
      originalPrincipalCents: 1200000, // $12,000
      currentBalanceCents: 1200000,
      interestRateAnnual: 0,
      termCount: 12,
      scheduledMonthlyPICents: 100000,
      calculatedMonthlyPICents: 100000,
    });
    const sched = generateAmortizationSchedule(loan);
    expect(sched.rows.length).toBe(12);
    expect(sched.totalInterestCents).toBe(0);
    expect(sched.rows[sched.rows.length - 1].closingBalanceCents).toBe(0);
  });

  it('caps final payment and never produces negative balance', () => {
    const loan = makeLoan();
    const sched = generateAmortizationSchedule(loan);
    expect(sched.rows.length).toBe(60);
    const last = sched.rows[sched.rows.length - 1];
    expect(last.closingBalanceCents).toBe(0);
    expect(sched.rows.every((r) => r.closingBalanceCents >= 0)).toBe(true);
  });
});

describe('Special Interest Methods & Edge Cases', () => {
  it('calculates daily simple interest using elapsed days', () => {
    const loan = makeLoan({
      calculationMethod: 'daily_simple',
      dayCountConvention: 365,
      originationDate: '2026-01-01',
      firstPaymentDueDate: '2026-02-01', // 31 days elapsed
    });
    const sched = generateAmortizationSchedule(loan);
    // 2,500,000 * 0.065 * (31 / 365) = 13,801 cents
    expect(sched.rows[0].interestCents).toBe(13801);
  });

  it('flags precomputed interest limitations and keeps warning', () => {
    const loan = makeLoan({ calculationMethod: 'precomputed' });
    const comp = compareExtraPaymentScenarios(loan, {
      recurringExtraCents: 10000,
      allocationMode: 'principal_only',
    });
    const sched = generateAmortizationSchedule(loan);
    expect(sched.warningMessage).toBeDefined();
    expect(comp.interestSavedCents).toBe(0);
  });

  it('detects negative amortization when payment < accrued interest', () => {
    const loan = makeLoan({
      originalPrincipalCents: 10000000,
      currentBalanceCents: 10000000,
      interestRateAnnual: 12,
      scheduledMonthlyPICents: 50000, // $500 < $1,000 monthly interest
    });
    const sched = generateAmortizationSchedule(loan);
    expect(sched.hasNegativeAmortization).toBe(true);
    expect(sched.rows[0].isNegativeAmortization).toBe(true);
  });

  it('applies variable rate history changes from effective date', () => {
    const loan = makeLoan({ interestType: 'Variable' });
    const history: LoanRateHistory[] = [
      {
        id: 'r1',
        loanId: loan.id,
        isSample: false,
        effectiveDate: '2026-04-01',
        interestRateAnnual: 8.5,
        createdAt: '2026-01-01',
      },
    ];
    const sched = generateAmortizationSchedule(loan, { rateHistory: history });
    expect(sched.rows[0].interestRateAnnual).toBe(6.5); // Feb
    expect(sched.rows[2].interestRateAnnual).toBe(8.5); // Apr
  });
});

describe('Extra Principal, Recast & Payoff Strategies', () => {
  it('calculates interest & payment savings from extra principal', () => {
    const loan = makeLoan({
      originalPrincipalCents: 3000000,
      currentBalanceCents: 3000000,
      interestRateAnnual: 7.0,
      scheduledMonthlyPICents: 50000,
      termCount: 74,
    });
    const comp = compareExtraPaymentScenarios(loan, {
      recurringExtraCents: 20000,
      allocationMode: 'principal_only',
    });
    expect(comp.interestSavedCents).toBeGreaterThan(0);
    expect(comp.paymentsSaved).toBeGreaterThan(0);
    expect(comp.newPayoffDate < comp.originalPayoffDate).toBe(true);
  });

  it('recalculates lower payment when recasting after one-time extra', () => {
    const loan = makeLoan();
    const comp = compareExtraPaymentScenarios(loan, {
      oneTimeExtraCents: 500000, // $5,000
      oneTimeEffectiveDate: '2026-02-01',
      recastAfterExtra: true,
    });
    expect(comp.recastMonthlyPICents).toBeDefined();
    expect(comp.recastMonthlyPICents!).toBeLessThan(
      loan.scheduledMonthlyPICents
    );
  });

  it('simulates Snowball and Avalanche strategies with Avalanche saving >= Snowball interest', () => {
    const smallLowRate = makeLoan({
      id: 'l1',
      name: 'Small Low Rate',
      currentBalanceCents: 300000,
      interestRateAnnual: 4.0,
      scheduledMonthlyPICents: 15000,
    });
    const largerHighRate = makeLoan({
      id: 'l2',
      name: 'Larger High Rate',
      currentBalanceCents: 1000000,
      interestRateAnnual: 12.0,
      scheduledMonthlyPICents: 25000,
    });

    const snowball = simulateDebtPayoffStrategy(
      [smallLowRate, largerHighRate],
      'snowball',
      45000
    );
    const avalanche = simulateDebtPayoffStrategy(
      [smallLowRate, largerHighRate],
      'avalanche',
      45000
    );

    expect(avalanche.interestSavedCents).toBeGreaterThanOrEqual(
      snowball.interestSavedCents
    );
    expect(snowball.payoffOrder[0].loanId).toBe('l1');
    expect(avalanche.payoffOrder[0].loanId).toBe('l2');
  });

  it('applies standalone extra-principal PaymentRecord and avoids escrow double-counting', () => {
    const loan = makeLoan({
      propertyTaxCents: 30000,
      homeownersInsuranceCents: 10000,
      escrowCents: 40000,
    });
    const extraRecord = {
      id: 'extra-1',
      loanId: loan.id,
      householdId: loan.householdId,
      isSample: false,
      scheduledDueDate: '2026-02-01',
      actualPaymentDate: '2026-02-01',
      amountDueCents: 0,
      amountPaidCents: 500000, // $5,000 extra
      principalPaidCents: 0,
      interestPaidCents: 0,
      extraPrincipalCents: 500000,
      escrowPaidCents: 0,
      feesPaidCents: 0,
      remainingBalanceAfterCents: 2000000,
      allocationMode: 'principal_only' as const,
      status: 'Paid' as const,
      createdAt: '2026-02-01T00:00:00Z',
      updatedAt: '2026-02-01T00:00:00Z',
    };
    const sched = generateAmortizationSchedule(loan, {
      recordedPayments: [extraRecord],
    });
    expect(sched.rows[0].escrowAndFeesCents).toBe(40000);
    expect(sched.rows[0].extraPrincipalCents).toBe(500000);
    expect(sched.rows.length).toBeLessThan(60);
  });
});
