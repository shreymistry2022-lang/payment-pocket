import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  AmortizationSummary,
  HouseholdMember,
  Loan,
  PaymentRecord,
  PaymentStatus,
  UserSettings,
} from '../types/finance';
import { ScheduledInstallmentItem } from '../hooks/useAppData';
import {
  daysInMonth,
  formatCurrency,
  formatDisplayDate,
  formatISODate,
  todayISO,
} from '../lib/format';
import { PaymentStatusChip } from '../components/ui/StatusChip';

interface CalendarPageProps {
  loans: Loan[];
  members: HouseholdMember[];
  payments: PaymentRecord[];
  loanSchedules: Map<string, AmortizationSummary>;
  settings: UserSettings;
  onRecordPayment: (installment?: ScheduledInstallmentItem) => void;
}

interface CalendarEvent {
  id: string;
  loan: Loan;
  member?: HouseholdMember;
  dueDate: string;
  amountCents: number;
  status: PaymentStatus;
  period: number;
  principalDueCents: number;
  interestDueCents: number;
  escrowAndFeesCents: number;
  closingBalanceCents: number;
}

export function CalendarPage({
  loans,
  members,
  payments,
  loanSchedules,
  settings,
  onRecordPayment,
}: CalendarPageProps) {
  const today = todayISO();
  const nowDate = new Date();
  const [year, setYear] = useState(nowDate.getFullYear());
  const [month, setMonth] = useState(nowDate.getMonth() + 1); // 1-12
  const [viewMode, setViewMode] = useState<'monthly' | 'weekly' | 'agenda'>(
    'monthly'
  );
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(
    null
  );

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;

  const eventsInMonth = useMemo(() => {
    const list: CalendarEvent[] = [];
    for (const loan of loans) {
      if (loan.status === 'Archived') continue;
      const sched = loanSchedules.get(loan.id);
      if (!sched) continue;
      const loanPays = payments.filter((p) => p.loanId === loan.id);

      for (const row of sched.rows) {
        if (!row.dueDate.startsWith(monthPrefix)) continue;
        const rec = loanPays.find(
          (p) =>
            p.schedulePeriodIndex === row.period ||
            p.scheduledDueDate === row.dueDate
        );
        let status: PaymentStatus = 'Upcoming';
        if (rec) status = rec.status;
        else if (row.dueDate < today) status = 'Overdue';
        else if (row.dueDate === today) status = 'Due Today';

        list.push({
          id: `${loan.id}-${row.period}`,
          loan,
          member: memberMap.get(loan.primaryMemberId),
          dueDate: row.dueDate,
          amountCents: row.scheduledPaymentCents + row.escrowAndFeesCents,
          status,
          period: row.period,
          principalDueCents: row.principalCents,
          interestDueCents: row.interestCents,
          escrowAndFeesCents: row.escrowAndFeesCents,
          closingBalanceCents: row.closingBalanceCents,
        });
      }
    }
    return list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [loans, loanSchedules, payments, monthPrefix, today, memberMap]);

  const totalScheduledMonthCents = useMemo(
    () => eventsInMonth.reduce((s, e) => s + e.amountCents, 0),
    [eventsInMonth]
  );

  const prevMonth = () => {
    if (month === 1) {
      setYear((y) => y - 1);
      setMonth(12);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setYear((y) => y + 1);
      setMonth(1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const numDays = daysInMonth(year, month);
  const firstDow = new Date(year, month - 1, 1).getDay(); // 0=Sun
  const leadingBlanks =
    settings.firstDayOfWeek === 1 ? (firstDow + 6) % 7 : firstDow;
  const weekdayNames =
    settings.firstDayOfWeek === 1
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const dotColor = (status: PaymentStatus) => {
    if (status === 'Paid' || status === 'Paid Ahead') return 'var(--success)';
    if (status === 'Overdue') return 'var(--danger)';
    if (status === 'Due Today') return 'var(--warning)';
    return 'var(--info)';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
            Payment Calendar
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Total scheduled payments this month:{' '}
            <strong className="num text-[var(--ink)]">
              {formatCurrency(totalScheduledMonthCents, settings.currency)}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2 py-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Previous month"
              className="rounded-full p-1 hover:bg-[var(--surface-alt)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-bold text-[var(--ink)]">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Next month"
              className="rounded-full p-1 hover:bg-[var(--surface-alt)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex rounded-full bg-[var(--surface)] p-1 border border-[var(--line)]">
            {(['monthly', 'weekly', 'agenda'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                  viewMode === m
                    ? 'bg-[var(--primary-strong)] text-white'
                    : 'text-[var(--ink-soft)]'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-[var(--ink-soft)]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--info)]" />
          Upcoming
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--warning)]" />
          Due Today
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--success)]" />
          Paid
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--danger)]" />
          Overdue
        </span>
      </div>

      {viewMode === 'monthly' && (
        <section className="pp-card p-4">
          <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase text-[var(--ink-soft)]">
            {weekdayNames.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: leadingBlanks }).map((_, idx) => (
              <div key={`blank-${idx}`} className="min-h-[78px] rounded-[10px]" />
            ))}
            {Array.from({ length: numDays }).map((_, idx) => {
              const day = idx + 1;
              const iso = formatISODate(year, month, day);
              const dayEvents = eventsInMonth.filter((e) => e.dueDate === iso);
              const isToday = iso === today;

              return (
                <div
                  key={iso}
                  className={`min-h-[82px] rounded-[10px] border p-1.5 text-xs ${
                    isToday
                      ? 'border-[var(--primary-strong)] bg-[var(--surface-alt)]'
                      : 'border-[var(--line)] bg-[var(--bg)]/40'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span
                      className={`num text-[11px] font-bold ${
                        isToday
                          ? 'text-[var(--primary-strong)]'
                          : 'text-[var(--ink-soft)]'
                      }`}
                    >
                      {day}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className="flex w-full items-center gap-1 truncate rounded-md bg-[var(--surface)] px-1.5 py-0.5 text-left text-[10.5px] font-semibold text-[var(--ink)] shadow-xs hover:ring-1 hover:ring-[var(--primary)]"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: dotColor(ev.status) }}
                        />
                        <span className="truncate">{ev.loan.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {(viewMode === 'agenda' || viewMode === 'weekly') && (
        <section className="pp-card divide-y divide-[var(--line)]">
          {eventsInMonth.length === 0 ? (
            <div className="p-10 text-center text-sm text-[var(--ink-soft)]">
              No scheduled payments in {monthLabel}.
            </div>
          ) : (
            eventsInMonth.map((ev) => (
              <div
                key={ev.id}
                onClick={() => setSelectedEvent(ev)}
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[var(--bg)]/60"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[var(--ink)]">
                      {ev.loan.name}
                    </span>
                    <PaymentStatusChip status={ev.status} />
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                    Due {formatDisplayDate(ev.dueDate, settings.dateFormat)} ·{' '}
                    {ev.member?.name ?? 'Self'} · {ev.loan.lender}
                  </div>
                </div>
                <div className="font-display num text-base font-bold text-[var(--ink)]">
                  {formatCurrency(ev.amountCents, settings.currency)}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* Event Details Drawer / Card */}
      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
          onClick={() => setSelectedEvent(null)}
        >
          <div
            className="pp-card w-full max-w-md space-y-4 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-xl font-bold text-[var(--ink)]">
                  {selectedEvent.loan.name}
                </h3>
                <p className="text-xs text-[var(--ink-soft)]">
                  {selectedEvent.loan.lender} ·{' '}
                  {selectedEvent.member?.name ?? 'Self'}
                </p>
              </div>
              <PaymentStatusChip status={selectedEvent.status} />
            </div>

            <div className="space-y-2 rounded-[14px] bg-[var(--bg)] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--ink-soft)]">Due Date</span>
                <span className="font-bold text-[var(--ink)]">
                  {formatDisplayDate(
                    selectedEvent.dueDate,
                    settings.dateFormat
                  )}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-soft)]">Total Amount Due</span>
                <span className="num font-bold text-[var(--ink)]">
                  {formatCurrency(selectedEvent.amountCents, settings.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--ink-soft)]">
                  Est. Principal / Interest
                </span>
                <span className="num text-[var(--ink)]">
                  {formatCurrency(
                    selectedEvent.principalDueCents,
                    settings.currency
                  )}{' '}
                  /{' '}
                  {formatCurrency(
                    selectedEvent.interestDueCents,
                    settings.currency
                  )}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="pp-btn pp-btn-ghost"
              >
                Close
              </button>
              {selectedEvent.status !== 'Paid' && (
                <button
                  type="button"
                  onClick={() => {
                    const ev = selectedEvent;
                    setSelectedEvent(null);
                    onRecordPayment({
                      id: ev.id,
                      loan: ev.loan,
                      member: ev.member,
                      period: ev.period,
                      dueDate: ev.dueDate,
                      amountDueCents: ev.amountCents,
                      principalDueCents: ev.principalDueCents,
                      interestDueCents: ev.interestDueCents,
                      escrowAndFeesCents: ev.escrowAndFeesCents,
                      remainingBalanceAfterCents: ev.closingBalanceCents,
                      status: ev.status,
                    });
                  }}
                  className="pp-btn pp-btn-primary"
                >
                  Record Payment
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
