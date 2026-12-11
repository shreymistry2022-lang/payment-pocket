import { useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS, ensureSettings } from '../db/db';
import { loadSampleHousehold } from '../db/sampleData';
import { consumeDemoChange, IS_DEMO_MODE } from '../lib/demoMode';
import {
  HouseholdMember,
  Loan,
  LoanRateHistory,
  PaymentRecord,
  PaymentStatus,
  RevolvingAccount,
  RevolvingPaymentRecord,
  UserSettings,
} from '../types/finance';
import {
  generateAmortizationSchedule,
  nextDueDateForPeriod,
} from '../lib/finance/amortization';
import { addDaysISO, diffDaysISO, todayISO } from '../lib/format';
import { applyTheme } from '../lib/theme';

export interface ScheduledInstallmentItem {
  id: string;
  loan: Loan;
  member?: HouseholdMember;
  period: number;
  dueDate: string;
  amountDueCents: number;
  principalDueCents: number;
  interestDueCents: number;
  escrowAndFeesCents: number;
  remainingBalanceAfterCents: number;
  status: PaymentStatus;
  recordedPayment?: PaymentRecord;
}

export function useAppData() {
  const settingsRaw = useLiveQuery(() => db.settings.get('default'), []);
  const settings: UserSettings = settingsRaw ?? DEFAULT_SETTINGS;

  useEffect(() => {
    ensureSettings().then(async (s) => {
      if (IS_DEMO_MODE && !s.sampleModeActive) {
        await loadSampleHousehold();
      }
    });
  }, []);

  useEffect(() => {
    applyTheme(settings);
  }, [settings]);

  const isSample = settings.sampleModeActive;

  const allHouseholds = useLiveQuery(() => db.households.toArray(), []) ?? [];
  const allMembers = useLiveQuery(() => db.members.toArray(), []) ?? [];
  const allLoans = useLiveQuery(() => db.loans.toArray(), []) ?? [];
  const allRateHistory =
    useLiveQuery(() => db.loanRateHistory.toArray(), []) ?? [];
  const allPayments = useLiveQuery(() => db.paymentRecords.toArray(), []) ?? [];
  const allRevolving =
    useLiveQuery(() => db.revolvingAccounts.toArray(), []) ?? [];
  const allRevolvingPayments =
    useLiveQuery(() => db.revolvingPayments.toArray(), []) ?? [];

  const households = useMemo(
    () => allHouseholds.filter((h) => Boolean(h.isSample) === isSample),
    [allHouseholds, isSample]
  );

  const members = useMemo(
    () => allMembers.filter((m) => Boolean(m.isSample) === isSample),
    [allMembers, isSample]
  );

  const loans = useMemo(
    () => allLoans.filter((l) => Boolean(l.isSample) === isSample),
    [allLoans, isSample]
  );

  const rateHistory = useMemo(
    () => allRateHistory.filter((r) => Boolean(r.isSample) === isSample),
    [allRateHistory, isSample]
  );

  const payments = useMemo(
    () => allPayments.filter((p) => Boolean(p.isSample) === isSample),
    [allPayments, isSample]
  );

  const revolvingAccounts = useMemo(
    () => allRevolving.filter((r) => Boolean(r.isSample) === isSample),
    [allRevolving, isSample]
  );

  const revolvingPayments = useMemo(
    () => allRevolvingPayments.filter((r) => Boolean(r.isSample) === isSample),
    [allRevolvingPayments, isSample]
  );

  const memberMap = useMemo(() => {
    const map = new Map<string, HouseholdMember>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const loanSchedules = useMemo(() => {
    const map = new Map<string, ReturnType<typeof generateAmortizationSchedule>>();
    for (const loan of loans) {
      const loanRates = rateHistory.filter((r) => r.loanId === loan.id);
      const loanPayments = payments.filter((p) => p.loanId === loan.id);
      const hasUnrecordedPriorPaydown =
        loanPayments.length === 0 &&
        loan.currentBalanceCents < loan.originalPrincipalCents;
      map.set(
        loan.id,
        generateAmortizationSchedule(loan, {
          rateHistory: loanRates,
          recordedPayments: loanPayments,
          fromCurrentBalance: hasUnrecordedPriorPaydown,
        })
      );
    }
    return map;
  }, [loans, rateHistory, payments]);

  // Build upcoming & current scheduled installments across all active/upcoming loans
  const scheduledInstallments = useMemo(() => {
    const today = todayISO();
    const horizon30 = addDaysISO(today, 30);
    const items: ScheduledInstallmentItem[] = [];

    for (const loan of loans) {
      if (loan.status !== 'Active' && loan.status !== 'Upcoming') continue;
      if (loan.currentBalanceCents <= 0) continue;

      const sched = loanSchedules.get(loan.id);
      const loanPayments = payments.filter((p) => p.loanId === loan.id);
      const paymentByPeriod = new Map<number, PaymentRecord>();
      const paymentByDate = new Map<string, PaymentRecord>();
      for (const p of loanPayments) {
        if (p.schedulePeriodIndex) paymentByPeriod.set(p.schedulePeriodIndex, p);
        paymentByDate.set(p.scheduledDueDate, p);
      }

      if (!sched) continue;

      // Take unpaid rows up to 3 months ahead + any overdue unpaid rows
      let futureCount = 0;
      for (const row of sched.rows) {
        const recorded =
          paymentByPeriod.get(row.period) || paymentByDate.get(row.dueDate);
        if (recorded && (recorded.status === 'Paid' || recorded.status === 'Skipped' || recorded.status === 'Paid Ahead')) {
          continue;
        }
        const totalDue =
          row.scheduledPaymentCents + row.escrowAndFeesCents;
        let status: PaymentStatus = 'Scheduled';
        if (recorded?.status === 'Partially Paid') {
          status = 'Partially Paid';
        } else if (row.dueDate < today) {
          status = 'Overdue';
        } else if (row.dueDate === today) {
          status = 'Due Today';
        } else if (row.dueDate <= horizon30) {
          status = 'Upcoming';
        } else {
          status = 'Scheduled';
        }

        items.push({
          id: `${loan.id}-sched-${row.period}`,
          loan,
          member: memberMap.get(loan.primaryMemberId),
          period: row.period,
          dueDate: row.dueDate,
          amountDueCents: totalDue,
          principalDueCents: row.principalCents,
          interestDueCents: row.interestCents,
          escrowAndFeesCents: row.escrowAndFeesCents,
          remainingBalanceAfterCents: row.closingBalanceCents,
          status,
          recordedPayment: recorded,
        });

        if (row.dueDate >= today) {
          futureCount++;
          if (futureCount >= 3) break;
        }
      }
    }

    return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [loans, loanSchedules, payments, memberMap]);

  // Reminders (7d, 3d, 1d, due today, overdue)
  const activeReminders = useMemo(() => {
    if (!settings.remindersEnabled) return [];
    const today = todayISO();
    return scheduledInstallments.filter((item) => {
      if (item.status === 'Paid' || item.status === 'Skipped') return false;
      const diff = diffDaysISO(today, item.dueDate);
      if (diff < 0 && settings.reminderDays.overdue) return true;
      if (diff === 0 && settings.reminderDays.dueToday) return true;
      if (diff === 1 && settings.reminderDays.oneDay) return true;
      if (diff > 1 && diff <= 3 && settings.reminderDays.threeDays) return true;
      if (diff > 3 && diff <= 7 && settings.reminderDays.sevenDays) return true;
      return false;
    });
  }, [scheduledInstallments, settings.remindersEnabled, settings.reminderDays]);

  return {
    settings,
    households,
    members,
    loans,
    rateHistory,
    payments,
    revolvingAccounts,
    revolvingPayments,
    memberMap,
    loanSchedules,
    scheduledInstallments,
    activeReminders,
    isSample,
  };
}

export async function updateSettings(patch: Partial<UserSettings>) {
  await db.settings.update('default', patch);
}

export async function ensureActiveHousehold(isSample: boolean): Promise<string> {
  const households = await db.households.toArray();
  const match = households.find((h) => Boolean(h.isSample) === isSample);
  if (match) return match.id;
  const id = isSample ? 'sample-household-alex' : 'household-main';
  await db.households.put({
    id,
    name: 'My Household',
    isSample,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return id;
}

export async function saveLoan(loan: Loan) {
  if (!consumeDemoChange()) return;
  await db.loans.put({
    ...loan,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteLoan(loanId: string) {
  if (!consumeDemoChange()) return;
  await db.transaction(
    'rw',
    [db.loans, db.paymentRecords, db.loanRateHistory, db.extraPrincipalPayments],
    async () => {
      await db.loans.delete(loanId);
      const pays = await db.paymentRecords.where('loanId').equals(loanId).toArray();
      if (pays.length) await db.paymentRecords.bulkDelete(pays.map((p) => p.id));
      const rates = await db.loanRateHistory.where('loanId').equals(loanId).toArray();
      if (rates.length) await db.loanRateHistory.bulkDelete(rates.map((r) => r.id));
      const extras = await db.extraPrincipalPayments.where('loanId').equals(loanId).toArray();
      if (extras.length) await db.extraPrincipalPayments.bulkDelete(extras.map((e) => e.id));
    }
  );
}

export async function recordPayment(
  payment: Omit<PaymentRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
) {
  if (!consumeDemoChange()) return;
  const nowIso = new Date().toISOString();
  const id = payment.id ?? `pay-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  await db.transaction('rw', [db.paymentRecords, db.loans], async () => {
    const loan = await db.loans.get(payment.loanId);
    if (!loan) return;

    // Prevent duplicate payment for the same loan + scheduledDueDate unless editing existing
    if (!payment.id && payment.schedulePeriodIndex) {
      const existing = await db.paymentRecords
        .where('loanId')
        .equals(payment.loanId)
        .toArray();
      const dup = existing.find(
        (e) =>
          e.schedulePeriodIndex === payment.schedulePeriodIndex &&
          e.status === 'Paid'
      );
      if (dup) {
        throw new Error('A payment for this installment has already been recorded.');
      }
    }

    // If editing an existing payment, first reverse its previous principal reduction
    let baseBalance = loan.currentBalanceCents;
    if (payment.id) {
      const oldPayment = await db.paymentRecords.get(payment.id);
      if (oldPayment && oldPayment.status !== 'Skipped') {
        baseBalance = Math.min(
          loan.originalPrincipalCents,
          baseBalance +
            oldPayment.principalPaidCents +
            oldPayment.extraPrincipalCents
        );
      }
    }

    const totalPrincipalReduction =
      payment.status === 'Skipped'
        ? 0
        : payment.principalPaidCents + payment.extraPrincipalCents;

    const newBalance = Math.max(0, baseBalance - totalPrincipalReduction);

    const fullRecord: PaymentRecord = {
      ...payment,
      id,
      remainingBalanceAfterCents: newBalance,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await db.paymentRecords.put(fullRecord);
    await db.loans.update(loan.id, {
      currentBalanceCents: newBalance,
      status: newBalance === 0 ? 'Paid Off' : loan.status,
      updatedAt: nowIso,
    });
  });
}

export async function deletePaymentRecord(paymentId: string) {
  if (!consumeDemoChange()) return;
  await db.transaction('rw', [db.paymentRecords, db.loans], async () => {
    const existing = await db.paymentRecords.get(paymentId);
    if (!existing) return;
    const loan = await db.loans.get(existing.loanId);
    if (loan && existing.status !== 'Skipped') {
      const restored = Math.min(
        loan.originalPrincipalCents,
        loan.currentBalanceCents +
          existing.principalPaidCents +
          existing.extraPrincipalCents
      );
      await db.loans.update(loan.id, {
        currentBalanceCents: restored,
        status: restored > 0 && loan.status === 'Paid Off' ? 'Active' : loan.status,
        updatedAt: new Date().toISOString(),
      });
    }
    await db.paymentRecords.delete(paymentId);
  });
}

export async function saveMember(member: HouseholdMember) {
  if (!consumeDemoChange()) return;
  await db.members.put(member);
}

export async function deleteMember(memberId: string) {
  if (!consumeDemoChange()) return;
  await db.members.delete(memberId);
}

export async function saveRateChange(rate: LoanRateHistory) {
  await db.loanRateHistory.put(rate);
}

export async function saveRevolvingAccount(account: RevolvingAccount) {
  if (!consumeDemoChange()) return;
  await db.revolvingAccounts.put({
    ...account,
    updatedAt: new Date().toISOString(),
  });
}

export async function recordRevolvingPayment(
  payment: Omit<RevolvingPaymentRecord, 'id' | 'createdAt'>
) {
  if (!consumeDemoChange()) return;
  await db.transaction('rw', [db.revolvingPayments, db.revolvingAccounts], async () => {
    const acc = await db.revolvingAccounts.get(payment.accountId);
    if (!acc) return;
    const newBal = Math.max(0, acc.currentBalanceCents - payment.amountPaidCents);
    await db.revolvingPayments.put({
      ...payment,
      id: `revpay-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    });
    await db.revolvingAccounts.update(acc.id, {
      currentBalanceCents: newBal,
      status: newBal === 0 ? 'Paid Off' : 'Active',
      updatedAt: new Date().toISOString(),
    });
  });
}

export async function deleteRevolvingAccount(accountId: string) {
  await db.transaction('rw', [db.revolvingAccounts, db.revolvingPayments], async () => {
    await db.revolvingAccounts.delete(accountId);
    const pays = await db.revolvingPayments
      .where('accountId')
      .equals(accountId)
      .toArray();
    if (pays.length) await db.revolvingPayments.bulkDelete(pays.map((p) => p.id));
  });
}

export { nextDueDateForPeriod };
