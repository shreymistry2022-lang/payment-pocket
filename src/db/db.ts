import Dexie, { type EntityTable } from 'dexie';
import {
  ExtraPrincipalPayment,
  Household,
  HouseholdMember,
  Loan,
  LoanPayoffScenario,
  LoanRateHistory,
  PaymentRecord,
  RevolvingAccount,
  RevolvingPaymentRecord,
  UserSettings,
} from '../types/finance';

export class PaymentPocketDB extends Dexie {
  households!: EntityTable<Household, 'id'>;
  members!: EntityTable<HouseholdMember, 'id'>;
  loans!: EntityTable<Loan, 'id'>;
  loanRateHistory!: EntityTable<LoanRateHistory, 'id'>;
  paymentRecords!: EntityTable<PaymentRecord, 'id'>;
  extraPrincipalPayments!: EntityTable<ExtraPrincipalPayment, 'id'>;
  payoffScenarios!: EntityTable<LoanPayoffScenario, 'id'>;
  revolvingAccounts!: EntityTable<RevolvingAccount, 'id'>;
  revolvingPayments!: EntityTable<RevolvingPaymentRecord, 'id'>;
  settings!: EntityTable<UserSettings, 'id'>;

  constructor() {
    super('PaymentPocketDB');
    this.version(1).stores({
      households: 'id, isSample',
      members: 'id, householdId, isSample, isActive',
      loans: 'id, householdId, primaryMemberId, status, category, isSample',
      loanRateHistory: 'id, loanId, effectiveDate, isSample',
      paymentRecords:
        'id, loanId, householdId, scheduledDueDate, actualPaymentDate, status, isSample',
      extraPrincipalPayments: 'id, loanId, householdId, effectiveDate, isSample',
      payoffScenarios: 'id, householdId, isSample',
      revolvingAccounts: 'id, householdId, memberId, status, isSample',
      revolvingPayments: 'id, accountId, householdId, paymentDate, isSample',
      settings: 'id',
    });
  }
}

export const db = new PaymentPocketDB();

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'default',
  displayName: 'Alex',
  currency: 'USD',
  dateFormat: 'MM/DD/YYYY',
  firstDayOfWeek: 0,
  defaultPaymentFrequency: 'monthly',
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York',
  themeMode: 'light',
  colorway: 'seafoam',
  remindersEnabled: true,
  reminderDays: {
    sevenDays: true,
    threeDays: true,
    oneDay: true,
    dueToday: true,
    overdue: true,
  },
  browserNotificationsEnabled: false,
  sampleModeActive: false,
  customCategories: [],
};

export async function ensureSettings(): Promise<UserSettings> {
  const existing = await db.settings.get('default');
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}
