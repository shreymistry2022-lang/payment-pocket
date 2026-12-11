import { useMemo, useState } from 'react';
import { Plus, Trash2, Edit3, CheckCircle2 } from 'lucide-react';
import {
  HouseholdMember,
  Loan,
  PaymentRecord,
  UserSettings,
} from '../types/finance';
import {
  ScheduledInstallmentItem,
  deletePaymentRecord,
} from '../hooks/useAppData';
import { formatCurrency, formatDisplayDate } from '../lib/format';
import { PaymentStatusChip } from '../components/ui/StatusChip';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';

interface PaymentsPageProps {
  loans: Loan[];
  members: HouseholdMember[];
  payments: PaymentRecord[];
  scheduledInstallments: ScheduledInstallmentItem[];
  settings: UserSettings;
  onRecordPayment: (installment?: ScheduledInstallmentItem) => void;
  onEditPayment: (payment: PaymentRecord) => void;
}

export function PaymentsPage({
  loans,
  members,
  payments,
  scheduledInstallments,
  settings,
  onRecordPayment,
  onEditPayment,
}: PaymentsPageProps) {
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [loanFilter, setLoanFilter] = useState<string>('All');
  const [memberFilter, setMemberFilter] = useState<string>('All');
  const [monthFilter, setMonthFilter] = useState<string>('');

  const loanMap = useMemo(() => new Map(loans.map((l) => [l.id, l])), [loans]);
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  // Combine scheduled upcoming/due/overdue items + actual recorded payment history
  const combinedItems = useMemo(() => {
    const rows: Array<{
      id: string;
      kind: 'scheduled' | 'recorded';
      loan?: Loan;
      member?: HouseholdMember;
      dueDate: string;
      actualDate?: string;
      amountCents: number;
      principalCents: number;
      interestCents: number;
      extraCents: number;
      status: PaymentRecord['status'];
      scheduledRef?: ScheduledInstallmentItem;
      recordedRef?: PaymentRecord;
    }> = [];

    for (const s of scheduledInstallments) {
      rows.push({
        id: s.id,
        kind: 'scheduled',
        loan: s.loan,
        member: s.member,
        dueDate: s.dueDate,
        amountCents: s.amountDueCents,
        principalCents: s.principalDueCents,
        interestCents: s.interestDueCents,
        extraCents: 0,
        status: s.status,
        scheduledRef: s,
      });
    }

    for (const p of payments) {
      const loan = loanMap.get(p.loanId);
      const member = memberMap.get(
        p.paidByMemberId || loan?.primaryMemberId || ''
      );
      rows.push({
        id: p.id,
        kind: 'recorded',
        loan,
        member,
        dueDate: p.scheduledDueDate,
        actualDate: p.actualPaymentDate,
        amountCents: p.amountPaidCents,
        principalCents: p.principalPaidCents,
        interestCents: p.interestPaidCents,
        extraCents: p.extraPrincipalCents,
        status: p.status,
        recordedRef: p,
      });
    }

    return rows.sort((a, b) =>
      (b.actualDate || b.dueDate).localeCompare(a.actualDate || a.dueDate)
    );
  }, [scheduledInstallments, payments, loanMap, memberMap]);

  const filtered = useMemo(() => {
    return combinedItems.filter((item) => {
      if (statusFilter !== 'All' && item.status !== statusFilter) return false;
      if (loanFilter !== 'All' && item.loan?.id !== loanFilter) return false;
      if (memberFilter !== 'All' && item.member?.id !== memberFilter)
        return false;
      if (
        monthFilter &&
        !(item.actualDate || item.dueDate).startsWith(monthFilter)
      )
        return false;
      return true;
    });
  }, [combinedItems, statusFilter, loanFilter, memberFilter, monthFilter]);

  const totalPaidFiltered = useMemo(
    () =>
      filtered
        .filter((r) => r.kind === 'recorded' && r.status !== 'Skipped')
        .reduce((s, r) => s + r.amountCents, 0),
    [filtered]
  );

  const memberPaymentSummary = useMemo(() => {
    return members.map((m) => {
      const upcomingCents = scheduledInstallments
        .filter((s) => s.loan.primaryMemberId === m.id && s.status !== 'Paid')
        .reduce((sum, s) => sum + s.amountDueCents, 0);
      const paidCents = payments
        .filter(
          (p) =>
            p.status !== 'Skipped' &&
            (p.paidByMemberId === m.id ||
              loanMap.get(p.loanId)?.primaryMemberId === m.id)
        )
        .reduce((sum, p) => sum + p.amountPaidCents, 0);
      return {
        member: m,
        upcomingCents,
        paidCents,
      };
    });
  }, [members, scheduledInstallments, payments, loanMap]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
            Payment Tracker
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Track scheduled obligations, full or partial payments, and extra
            principal contributions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onRecordPayment()}
          className="pp-btn pp-btn-primary"
        >
          <Plus className="h-4 w-4" />
          Record Payment
        </button>
      </div>

      {/* Member Diversification Strip */}
      {memberPaymentSummary.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {memberPaymentSummary.map((item) => (
            <button
              key={item.member.id}
              type="button"
              onClick={() =>
                setMemberFilter((prev) =>
                  prev === item.member.id ? 'All' : item.member.id
                )
              }
              className={`pp-stat-card flex items-center justify-between gap-3 text-left transition-all ${
                memberFilter === item.member.id
                  ? 'border-[var(--primary-strong)] ring-2 ring-[var(--primary)]/20'
                  : ''
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: item.member.avatarColor }}
                >
                  {item.member.initials}
                </span>
                <div>
                  <div className="text-sm font-bold text-[var(--ink)]">
                    {item.member.name}
                  </div>
                  <div className="text-[11px] text-[var(--ink-soft)]">
                    Paid: {formatCurrency(item.paidCents, settings.currency)}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[var(--ink-soft)]">
                  Scheduled Due
                </div>
                <div className="font-display num text-base font-bold text-[var(--primary-strong)]">
                  {formatCurrency(item.upcomingCents, settings.currency)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="pp-card flex flex-wrap items-center gap-3 p-4">
        <select
          className="pp-select w-44"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="All">All Payments</option>
          <option value="Upcoming">Upcoming</option>
          <option value="Due Today">Due Today</option>
          <option value="Overdue">Overdue</option>
          <option value="Paid">Paid</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Paid Ahead">Paid Ahead</option>
          <option value="Skipped">Skipped</option>
        </select>

        <select
          className="pp-select w-48"
          value={loanFilter}
          onChange={(e) => setLoanFilter(e.target.value)}
        >
          <option value="All">All Loans</option>
          {loans.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>

        <select
          className="pp-select w-44"
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value)}
        >
          <option value="All">All Members</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <input
          type="month"
          className="pp-input w-40"
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          aria-label="Filter by month"
        />

        {monthFilter && (
          <button
            type="button"
            onClick={() => setMonthFilter('')}
            className="pp-btn pp-btn-ghost pp-btn-sm"
          >
            Clear month
          </button>
        )}

        <div className="ml-auto text-xs text-[var(--ink-soft)]">
          Recorded total:{' '}
          <strong className="num text-[var(--ink)]">
            {formatCurrency(totalPaidFiltered, settings.currency)}
          </strong>
        </div>
      </div>

      {/* List / Table */}
      <section className="pp-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-[var(--ink-soft)]">
            No payment records match your filters.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line)]">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[var(--bg)]/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--ink)]">
                      {item.loan?.name ?? 'Unknown Loan'}
                    </span>
                    <PaymentStatusChip status={item.status} />
                    {item.kind === 'recorded' && (
                      <span className="text-[11px] font-medium text-[var(--ink-soft)]">
                        (Recorded)
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                    Due: {formatDisplayDate(item.dueDate, settings.dateFormat)}
                    {item.actualDate
                      ? ` · Paid: ${formatDisplayDate(item.actualDate, settings.dateFormat)}`
                      : ''}{' '}
                    · {item.member?.name ?? 'Self'} · Prin:{' '}
                    {formatCurrency(item.principalCents, settings.currency)} ·
                    Int: {formatCurrency(item.interestCents, settings.currency)}
                    {item.extraCents > 0
                      ? ` · Extra: ${formatCurrency(item.extraCents, settings.currency)}`
                      : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="font-display text-base font-bold text-[var(--ink)]">
                    <MoneyDisplay
                      cents={item.amountCents}
                      currency={settings.currency}
                    />
                  </div>
                  {item.kind === 'scheduled' && item.scheduledRef ? (
                    <button
                      type="button"
                      onClick={() => onRecordPayment(item.scheduledRef)}
                      className="pp-btn pp-btn-primary pp-btn-sm"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Pay
                    </button>
                  ) : item.recordedRef ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditPayment(item.recordedRef!)}
                        className="pp-btn pp-btn-outline pp-btn-sm"
                        aria-label="Edit payment"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePaymentRecord(item.recordedRef!.id)}
                        className="pp-btn pp-btn-ghost pp-btn-sm text-[var(--danger)]"
                        aria-label="Undo payment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
