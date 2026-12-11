export type LoanStatus =
  | 'Active'
  | 'Paid Off'
  | 'Upcoming'
  | 'Deferred'
  | 'Paused'
  | 'Archived';

export type InterestType = 'Fixed' | 'Variable';

export type CalculationMethod =
  | 'standard_monthly'
  | 'daily_simple'
  | 'precomputed'
  | 'manual';

export type PaymentFrequency = 'monthly' | 'biweekly' | 'weekly' | 'quarterly';

export type PaymentStatus =
  | 'Upcoming'
  | 'Due Today'
  | 'Paid'
  | 'Partially Paid'
  | 'Overdue'
  | 'Scheduled'
  | 'Skipped'
  | 'Paid Ahead';

export type ExtraAllocationMode =
  | 'principal_only'
  | 'standard_lender'
  | 'future_installment'
  | 'manual';

export const PREDEFINED_LOAN_CATEGORIES = [
  'Home Mortgage',
  'Auto Loan',
  'Motorcycle Loan',
  'Student Loan',
  'Personal Loan',
  'Business Loan',
  'Medical Financing',
  'Appliance Financing',
  'Furniture Financing',
  'Other Installment Loan',
] as const;

export const HOUSEHOLD_RELATIONSHIPS = [
  'Self',
  'Spouse',
  'Father',
  'Mother',
  'Brother',
  'Sister',
  'Children',
  'Other Family Member',
] as const;

export interface Household {
  id: string;
  name: string;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HouseholdMember {
  id: string;
  householdId: string;
  name: string;
  relationship: string;
  initials: string;
  avatarColor: string;
  notes?: string;
  isActive: boolean;
  isSample: boolean;
  createdAt: string;
}

export interface ResponsibilityShare {
  memberId: string;
  percentage: number; // 0..100
}

export interface Loan {
  id: string;
  householdId: string;
  isSample: boolean;
  name: string;
  category: string;
  lender: string;
  servicer?: string;
  primaryMemberId: string;
  responsibilityShares?: ResponsibilityShare[];
  description?: string;
  accountRef?: string;
  lastFourDigits?: string;
  notes?: string;

  // Financial details (all money in integer cents)
  originalPrincipalCents: number;
  currentBalanceCents: number;
  interestRateAnnual: number; // Contractual note rate, e.g. 5.5 for 5.5%
  aprAnnual?: number; // Disclosure APR (kept separate from note rate)
  interestType: InterestType;
  calculationMethod: CalculationMethod;
  dayCountConvention?: 365 | 360;
  termCount: number;
  termUnit: 'months' | 'years';
  originationDate: string; // YYYY-MM-DD
  startDate: string; // YYYY-MM-DD
  firstPaymentDueDate: string; // YYYY-MM-DD

  // Payment components (all in integer cents)
  calculatedMonthlyPICents: number;
  scheduledMonthlyPICents: number;
  isPaymentOverridden: boolean;
  propertyTaxCents: number;
  homeownersInsuranceCents: number;
  mortgageInsuranceCents: number;
  otherFeesCents: number;
  escrowCents: number;
  totalMonthlyPaymentCents: number;

  paymentFrequency: PaymentFrequency;
  paymentDueDay: number; // 1..31
  autopayEnabled: boolean;
  paymentMethod?: string;
  status: LoanStatus;

  // Optional lender-provided payoff quote for precomputed/reconciliation
  lenderPayoffQuoteCents?: number;
  lenderPayoffQuoteDate?: string;

  createdAt: string;
  updatedAt: string;
}

export interface LoanRateHistory {
  id: string;
  loanId: string;
  isSample: boolean;
  effectiveDate: string; // YYYY-MM-DD
  interestRateAnnual: number;
  notes?: string;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  loanId: string;
  householdId: string;
  isSample: boolean;
  schedulePeriodIndex?: number; // 1-based installment index if linked to schedule
  scheduledDueDate: string; // YYYY-MM-DD
  actualPaymentDate: string; // YYYY-MM-DD
  amountDueCents: number;
  amountPaidCents: number;
  principalPaidCents: number;
  interestPaidCents: number;
  extraPrincipalCents: number;
  escrowPaidCents: number;
  feesPaidCents: number;
  remainingBalanceAfterCents: number;
  paidByMemberId?: string;
  allocationMode: ExtraAllocationMode;
  paymentMethod?: string;
  notes?: string;
  status: PaymentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ExtraPrincipalPayment {
  id: string;
  loanId: string;
  householdId: string;
  isSample: boolean;
  effectiveDate: string; // YYYY-MM-DD
  amountCents: number;
  allocationMode: ExtraAllocationMode;
  isRecurring: boolean;
  notes?: string;
  createdAt: string;
}

export interface LoanPayoffScenario {
  id: string;
  householdId: string;
  isSample: boolean;
  name: string;
  strategy: 'snowball' | 'avalanche';
  extraMonthlyBudgetCents: number;
  createdAt: string;
}

export interface RevolvingAccount {
  id: string;
  householdId: string;
  memberId: string;
  isSample: boolean;
  nickname: string;
  issuer: string;
  accountType: 'Credit Card' | 'Line of Credit';
  creditLimitCents: number;
  currentBalanceCents: number;
  aprAnnual: number;
  minimumPaymentCents: number;
  statementClosingDay: number;
  paymentDueDay: number;
  autopayEnabled: boolean;
  notes?: string;
  status: 'Active' | 'Paid Off' | 'Closed';
  createdAt: string;
  updatedAt: string;
}

export interface RevolvingPaymentRecord {
  id: string;
  accountId: string;
  householdId: string;
  isSample: boolean;
  paymentDate: string; // YYYY-MM-DD
  amountPaidCents: number;
  notes?: string;
  createdAt: string;
}

export interface UserSettings {
  id: string;
  displayName: string;
  currency: string;
  dateFormat: 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD';
  firstDayOfWeek: 0 | 1; // 0 = Sunday, 1 = Monday
  defaultPaymentFrequency: PaymentFrequency;
  timezone: string;
  themeMode: 'light' | 'dark' | 'system';
  colorway: 'seafoam' | 'sunset' | 'iris' | 'honey' | 'berry' | 'custom';
  customPrimaryColor?: string;
  remindersEnabled: boolean;
  reminderDays: {
    sevenDays: boolean;
    threeDays: boolean;
    oneDay: boolean;
    dueToday: boolean;
    overdue: boolean;
  };
  browserNotificationsEnabled: boolean;
  sampleModeActive: boolean;
  customCategories: string[];
}

export interface AmortizationRow {
  period: number;
  dueDate: string; // YYYY-MM-DD
  interestRateAnnual: number;
  openingBalanceCents: number;
  scheduledPaymentCents: number;
  principalCents: number;
  interestCents: number;
  extraPrincipalCents: number;
  escrowAndFeesCents: number;
  closingBalanceCents: number;
  cumulativePrincipalCents: number;
  cumulativeInterestCents: number;
  isNegativeAmortization: boolean;
  isPaid?: boolean;
  isActual?: boolean;
  actualStatus?: PaymentStatus;
}

export interface AmortizationSummary {
  rows: AmortizationRow[];
  monthlyPICents: number;
  totalPaymentsCount: number;
  remainingPaymentsCount: number;
  totalInterestCents: number;
  remainingInterestCents: number;
  payoffDate: string;
  hasNegativeAmortization: boolean;
  warningMessage?: string;
}

export interface ExtraPaymentComparison {
  originalPayoffDate: string;
  newPayoffDate: string;
  originalRemainingInterestCents: number;
  newRemainingInterestCents: number;
  interestSavedCents: number;
  paymentsSaved: number;
  totalExtraPrincipalCents: number;
  recastMonthlyPICents?: number;
  originalSchedule: AmortizationRow[];
  acceleratedSchedule: AmortizationRow[];
}

export interface PayoffStrategyResult {
  strategy: 'snowball' | 'avalanche';
  debtFreeDate: string;
  monthsRequired: number;
  totalInterestCents: number;
  baselineInterestCents: number;
  interestSavedCents: number;
  payoffOrder: Array<{
    loanId: string;
    loanName: string;
    payoffMonth: number;
    payoffDate: string;
    startingBalanceCents: number;
    interestRateAnnual: number;
  }>;
  timeline: Array<{
    monthIndex: number;
    dateLabel: string;
    totalRemainingBalanceCents: number;
    baselineRemainingBalanceCents: number;
  }>;
}
