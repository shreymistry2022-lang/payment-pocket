import {
  Household,
  HouseholdMember,
  Loan,
  PaymentRecord,
  RevolvingAccount,
} from '../types/finance';
import {
  calculateFixedMonthlyPaymentCents,
  generateAmortizationSchedule,
  getTotalTermMonths,
} from '../lib/finance/amortization';
import { addMonthsWithAnchorDay, todayISO } from '../lib/format';
import { db } from './db';

const SAMPLE_HOUSEHOLD_ID = 'sample-household-alex';

function buildSampleLoanWithHistory(params: {
  id: string;
  name: string;
  category: string;
  lender: string;
  servicer?: string;
  memberId: string;
  originalPrincipalCents: number;
  interestRateAnnual: number;
  aprAnnual?: number;
  termCount: number;
  termUnit: 'months' | 'years';
  monthsAlreadyPaid: number;
  dueDay: number;
  propertyTaxCents?: number;
  homeownersInsuranceCents?: number;
  autopayEnabled: boolean;
  paymentMethod: string;
}): { loan: Loan; payments: PaymentRecord[] } {
  const now = todayISO();
  const totalMonths = getTotalTermMonths(params.termCount, params.termUnit);
  const monthlyPICents = calculateFixedMonthlyPaymentCents(
    params.originalPrincipalCents,
    params.interestRateAnnual,
    totalMonths
  );
  const propertyTaxCents = params.propertyTaxCents ?? 0;
  const homeownersInsuranceCents = params.homeownersInsuranceCents ?? 0;
  const escrowCents = propertyTaxCents + homeownersInsuranceCents;
  const totalMonthlyPaymentCents = monthlyPICents + escrowCents;

  // Anchor firstPaymentDueDate so that `monthsAlreadyPaid` installments are in the past
  // and the next installment falls in the current/upcoming month.
  const firstPaymentDueDate = addMonthsWithAnchorDay(
    now,
    -params.monthsAlreadyPaid,
    params.dueDay
  );
  const originationDate = addMonthsWithAnchorDay(
    firstPaymentDueDate,
    -1,
    params.dueDay
  );

  const baseLoan: Loan = {
    id: params.id,
    householdId: SAMPLE_HOUSEHOLD_ID,
    isSample: true,
    name: params.name,
    category: params.category,
    lender: params.lender,
    servicer: params.servicer,
    primaryMemberId: params.memberId,
    originalPrincipalCents: params.originalPrincipalCents,
    currentBalanceCents: params.originalPrincipalCents,
    interestRateAnnual: params.interestRateAnnual,
    aprAnnual: params.aprAnnual,
    interestType: 'Fixed',
    calculationMethod: 'standard_monthly',
    termCount: params.termCount,
    termUnit: params.termUnit,
    originationDate,
    startDate: originationDate,
    firstPaymentDueDate,
    calculatedMonthlyPICents: monthlyPICents,
    scheduledMonthlyPICents: monthlyPICents,
    isPaymentOverridden: false,
    propertyTaxCents,
    homeownersInsuranceCents,
    mortgageInsuranceCents: 0,
    otherFeesCents: 0,
    escrowCents,
    totalMonthlyPaymentCents,
    paymentFrequency: 'monthly',
    paymentDueDay: params.dueDay,
    autopayEnabled: params.autopayEnabled,
    paymentMethod: params.paymentMethod,
    status: 'Active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Mathematically generate schedule and convert the first N installments into recorded payments
  const schedule = generateAmortizationSchedule(baseLoan, {
    fromCurrentBalance: false,
  });

  const payments: PaymentRecord[] = [];
  let latestBalance = params.originalPrincipalCents;

  for (let i = 0; i < params.monthsAlreadyPaid && i < schedule.rows.length; i++) {
    const row = schedule.rows[i];
    if (row.dueDate >= now) break;
    latestBalance = row.closingBalanceCents;
    payments.push({
      id: `${params.id}-pay-${row.period}`,
      loanId: params.id,
      householdId: SAMPLE_HOUSEHOLD_ID,
      isSample: true,
      schedulePeriodIndex: row.period,
      scheduledDueDate: row.dueDate,
      actualPaymentDate: row.dueDate,
      amountDueCents: totalMonthlyPaymentCents,
      amountPaidCents: totalMonthlyPaymentCents,
      principalPaidCents: row.principalCents,
      interestPaidCents: row.interestCents,
      extraPrincipalCents: 0,
      escrowPaidCents: escrowCents,
      feesPaidCents: 0,
      remainingBalanceAfterCents: row.closingBalanceCents,
      paidByMemberId: params.memberId,
      allocationMode: 'standard_lender',
      paymentMethod: params.paymentMethod,
      status: 'Paid',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  baseLoan.currentBalanceCents = latestBalance;
  return { loan: baseLoan, payments };
}

export async function loadSampleHousehold(): Promise<void> {
  await clearSampleHousehold();

  const household: Household = {
    id: SAMPLE_HOUSEHOLD_ID,
    name: "Alex's Family",
    isSample: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const alex: HouseholdMember = {
    id: 'sample-member-alex',
    householdId: SAMPLE_HOUSEHOLD_ID,
    name: 'Alex',
    relationship: 'Self',
    initials: 'AX',
    avatarColor: '#1e7e68',
    notes: 'Primary household organizer',
    isActive: true,
    isSample: true,
    createdAt: new Date().toISOString(),
  };

  const sarah: HouseholdMember = {
    id: 'sample-member-sarah',
    householdId: SAMPLE_HOUSEHOLD_ID,
    name: 'Sarah',
    relationship: 'Spouse',
    initials: 'SR',
    avatarColor: '#3d6fa6',
    notes: 'Co-managing household installment plans',
    isActive: true,
    isSample: true,
    createdAt: new Date().toISOString(),
  };

  const mortgage = buildSampleLoanWithHistory({
    id: 'sample-loan-mortgage',
    name: 'Home Mortgage',
    category: 'Home Mortgage',
    lender: 'Example Home Lending',
    servicer: 'Example Servicing Corp',
    memberId: alex.id,
    originalPrincipalCents: 25000000, // $250,000
    interestRateAnnual: 5.5,
    aprAnnual: 5.68,
    termCount: 30,
    termUnit: 'years',
    monthsAlreadyPaid: 14,
    dueDay: 1,
    propertyTaxCents: 32000,
    homeownersInsuranceCents: 11000,
    autopayEnabled: true,
    paymentMethod: 'Checking ••4821',
  });

  const carLoan = buildSampleLoanWithHistory({
    id: 'sample-loan-car',
    name: 'Car Loan',
    category: 'Auto Loan',
    lender: 'Example Auto Finance',
    memberId: alex.id,
    originalPrincipalCents: 2800000, // $28,000
    interestRateAnnual: 6.9,
    aprAnnual: 7.05,
    termCount: 60,
    termUnit: 'months',
    monthsAlreadyPaid: 16,
    dueDay: 15,
    autopayEnabled: true,
    paymentMethod: 'Checking ••4821',
  });

  const studentLoan = buildSampleLoanWithHistory({
    id: 'sample-loan-student',
    name: 'Student Loan',
    category: 'Student Loan',
    lender: 'Example Student Servicing',
    memberId: sarah.id,
    originalPrincipalCents: 1800000, // $18,000
    interestRateAnnual: 5.0,
    termCount: 120,
    termUnit: 'months',
    monthsAlreadyPaid: 22,
    dueDay: 20,
    autopayEnabled: true,
    paymentMethod: 'Joint Savings ••1904',
  });

  const personalLoan = buildSampleLoanWithHistory({
    id: 'sample-loan-personal',
    name: 'Personal Loan',
    category: 'Personal Loan',
    lender: 'Example Credit Union',
    memberId: sarah.id,
    originalPrincipalCents: 800000, // $8,000
    interestRateAnnual: 10.0,
    aprAnnual: 10.35,
    termCount: 36,
    termUnit: 'months',
    monthsAlreadyPaid: 8,
    dueDay: 25,
    autopayEnabled: false,
    paymentMethod: 'Manual Transfer',
  });

  const sampleCard: RevolvingAccount = {
    id: 'sample-revolving-card',
    householdId: SAMPLE_HOUSEHOLD_ID,
    memberId: alex.id,
    isSample: true,
    nickname: 'Household Rewards Card',
    issuer: 'Example National Bank',
    accountType: 'Credit Card',
    creditLimitCents: 1000000,
    currentBalanceCents: 185000,
    aprAnnual: 18.99,
    minimumPaymentCents: 5500,
    statementClosingDay: 18,
    paymentDueDay: 12,
    autopayEnabled: true,
    notes: 'Revolving balance tracked separately from installment loans',
    status: 'Active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await db.transaction(
    'rw',
    [
      db.households,
      db.members,
      db.loans,
      db.paymentRecords,
      db.revolvingAccounts,
      db.settings,
    ],
    async () => {
      await db.households.put(household);
      await db.members.bulkPut([alex, sarah]);
      await db.loans.bulkPut([
        mortgage.loan,
        carLoan.loan,
        studentLoan.loan,
        personalLoan.loan,
      ]);
      await db.paymentRecords.bulkPut([
        ...mortgage.payments,
        ...carLoan.payments,
        ...studentLoan.payments,
        ...personalLoan.payments,
      ]);
      await db.revolvingAccounts.put(sampleCard);
      await db.settings.update('default', { sampleModeActive: true });
    }
  );
}

export async function clearSampleHousehold(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.households,
      db.members,
      db.loans,
      db.loanRateHistory,
      db.paymentRecords,
      db.extraPrincipalPayments,
      db.payoffScenarios,
      db.revolvingAccounts,
      db.revolvingPayments,
      db.settings,
    ],
    async () => {
      const clearByFilter = async <T extends { id: string; isSample: boolean }>(
        table: { toArray: () => Promise<T[]>; bulkDelete: (ids: string[]) => Promise<void> }
      ) => {
        const items = await table.toArray();
        const ids = items.filter((i) => i.isSample).map((i) => i.id);
        if (ids.length > 0) await table.bulkDelete(ids);
      };
      await clearByFilter(db.households);
      await clearByFilter(db.members);
      await clearByFilter(db.loans);
      await clearByFilter(db.loanRateHistory);
      await clearByFilter(db.paymentRecords);
      await clearByFilter(db.extraPrincipalPayments);
      await clearByFilter(db.payoffScenarios);
      await clearByFilter(db.revolvingAccounts);
      await clearByFilter(db.revolvingPayments);
      await db.settings.update('default', { sampleModeActive: false });
    }
  );
}
