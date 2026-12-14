import { useMemo, useState } from 'react';
import {
  Plus,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Lightbulb,
  Landmark,
  Compass,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  HouseholdMember,
  Loan,
  PaymentRecord,
  UserSettings,
} from '../types/finance';
import { ScheduledInstallmentItem } from '../hooks/useAppData';
import {
  AmortizationSummary,
} from '../types/finance';
import {
  addDaysISO,
  addMonthsWithAnchorDay,
  formatCurrency,
  formatDisplayDate,
  formatMonthYear,
  getGreeting,
  todayISO,
} from '../lib/format';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';
import { PaymentStatusChip } from '../components/ui/StatusChip';
import { AppRoute } from '../types/nav';

interface OverviewPageProps {
  settings: UserSettings;
  loans: Loan[];
  members: HouseholdMember[];
  payments: PaymentRecord[];
  loanSchedules: Map<string, AmortizationSummary>;
  scheduledInstallments: ScheduledInstallmentItem[];
  onNavigate: (route: AppRoute, loanId?: string) => void;
  onAddLoan: () => void;
  onRecordPayment: (installment?: ScheduledInstallmentItem) => void;
  onLoadSample: () => void;
  onStartTour: () => void;
}

const CHART_COLORS = [
  '#1e7e68',
  '#3aa88e',
  '#3d6fa6',
  '#b87314',
  '#8f5fa8',
  '#c24258',
];

export function OverviewPage({
  settings,
  loans,
  members,
  payments,
  loanSchedules,
  scheduledInstallments,
  onNavigate,
  onAddLoan,
  onRecordPayment,
  onLoadSample,
  onStartTour,
}: OverviewPageProps) {
  const [chartView, setChartView] = useState<'monthly' | 'quarterly' | 'yearly'>(
    'monthly'
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string>('Everyone');
  const today = todayISO();
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const allActiveLoans = useMemo(
    () =>
      loans.filter(
        (l) => l.status === 'Active' || l.status === 'Upcoming'
      ),
    [loans]
  );

  // Member-level diversification across the whole household (always computed from all active loans)
  const memberDiversification = useMemo(() => {
    const horizon30 = addDaysISO(today, 30);
    const totalHouseholdDebt = allActiveLoans.reduce(
      (s, l) => s + l.currentBalanceCents,
      0
    );

    return members.map((m) => {
      const mLoans = allActiveLoans.filter((l) => l.primaryMemberId === m.id);
      const debtCents = mLoans.reduce((s, l) => s + l.currentBalanceCents, 0);
      const monthlyCents = mLoans.reduce(
        (s, l) => s + l.totalMonthlyPaymentCents,
        0
      );
      const upcoming30Cents = scheduledInstallments
        .filter(
          (i) =>
            i.loan.primaryMemberId === m.id &&
            i.dueDate <= horizon30 &&
            i.status !== 'Paid'
        )
        .reduce((s, i) => s + i.amountDueCents, 0);
      const debtSharePct =
        totalHouseholdDebt > 0
          ? Math.round((debtCents / totalHouseholdDebt) * 100)
          : 0;

      return {
        member: m,
        loanCount: mLoans.length,
        debtCents,
        monthlyCents,
        upcoming30Cents,
        debtSharePct,
      };
    });
  }, [members, allActiveLoans, scheduledInstallments, today]);

  const activeLoans = useMemo(
    () =>
      selectedMemberId === 'Everyone'
        ? allActiveLoans
        : allActiveLoans.filter((l) => l.primaryMemberId === selectedMemberId),
    [allActiveLoans, selectedMemberId]
  );

  const filteredInstallments = useMemo(
    () =>
      selectedMemberId === 'Everyone'
        ? scheduledInstallments
        : scheduledInstallments.filter(
            (i) => i.loan.primaryMemberId === selectedMemberId
          ),
    [scheduledInstallments, selectedMemberId]
  );

  const filteredPayments = useMemo(() => {
    if (selectedMemberId === 'Everyone') return payments;
    const allowedLoanIds = new Set(
      loans
        .filter((l) => l.primaryMemberId === selectedMemberId)
        .map((l) => l.id)
    );
    return payments.filter(
      (p) =>
        p.paidByMemberId === selectedMemberId || allowedLoanIds.has(p.loanId)
    );
  }, [payments, loans, selectedMemberId]);

  // 6 Summary Metrics
  const totalOutstandingCents = useMemo(
    () => activeLoans.reduce((s, l) => s + l.currentBalanceCents, 0),
    [activeLoans]
  );

  const totalMonthlyPaymentCents = useMemo(
    () => activeLoans.reduce((s, l) => s + l.totalMonthlyPaymentCents, 0),
    [activeLoans]
  );

  const upcoming30DaysCents = useMemo(() => {
    const horizon = addDaysISO(today, 30);
    return filteredInstallments
      .filter((i) => i.dueDate <= horizon && i.status !== 'Paid')
      .reduce((s, i) => s + i.amountDueCents, 0);
  }, [filteredInstallments, today]);

  const totalRemainingInstallments = useMemo(() => {
    let sum = 0;
    for (const loan of activeLoans) {
      const sched = loanSchedules.get(loan.id);
      if (sched) sum += sched.remainingPaymentsCount;
    }
    return sum;
  }, [activeLoans, loanSchedules]);

  const totalEstimatedInterestRemainingCents = useMemo(() => {
    let sum = 0;
    for (const loan of activeLoans) {
      const sched = loanSchedules.get(loan.id);
      if (sched) sum += sched.remainingInterestCents;
    }
    return sum;
  }, [activeLoans, loanSchedules]);

  const totalPaidSoFarCents = useMemo(
    () =>
      filteredPayments
        .filter((p) => p.status !== 'Skipped')
        .reduce((s, p) => s + p.amountPaidCents, 0),
    [filteredPayments]
  );

  // Debt distribution by category
  const debtByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const loan of activeLoans) {
      if (loan.currentBalanceCents <= 0) continue;
      map.set(
        loan.category,
        (map.get(loan.category) ?? 0) + loan.currentBalanceCents
      );
    }
    return Array.from(map.entries())
      .map(([name, valueCents]) => ({
        name,
        value: Math.round(valueCents / 100),
        valueCents,
      }))
      .sort((a, b) => b.valueCents - a.valueCents);
  }, [activeLoans]);

  // Monthly / Quarterly / Yearly Payment Overview chart data
  const paymentOverviewData = useMemo(() => {
    const periods = chartView === 'monthly' ? 6 : chartView === 'quarterly' ? 4 : 3;
    const data: Array<{
      label: string;
      Recorded: number;
      Remaining: number;
    }> = [];

    for (let i = -2; i < periods - 2; i++) {
      if (chartView === 'monthly') {
        const monthPrefix = addMonthsWithAnchorDay(today, i, 1).slice(0, 7);
        const recorded = filteredPayments
          .filter(
            (p) =>
              p.status !== 'Skipped' &&
              p.actualPaymentDate.startsWith(monthPrefix)
          )
          .reduce((s, p) => s + p.amountPaidCents, 0);
        const scheduled = totalMonthlyPaymentCents;
        const remaining = Math.max(0, scheduled - recorded);
        data.push({
          label: monthPrefix,
          Recorded: Math.round(recorded / 100),
          Remaining: Math.round(remaining / 100),
        });
      } else if (chartView === 'quarterly') {
        const qIndex = i + 2;
        const label = `Q${qIndex + 1}`;
        const startMonth = addMonthsWithAnchorDay(today, i * 3, 1).slice(0, 7);
        const endMonth = addMonthsWithAnchorDay(today, i * 3 + 2, 1).slice(0, 7);
        const recorded = filteredPayments
          .filter(
            (p) =>
              p.status !== 'Skipped' &&
              p.actualPaymentDate.slice(0, 7) >= startMonth &&
              p.actualPaymentDate.slice(0, 7) <= endMonth
          )
          .reduce((s, p) => s + p.amountPaidCents, 0);
        const scheduled = totalMonthlyPaymentCents * 3;
        data.push({
          label,
          Recorded: Math.round(recorded / 100),
          Remaining: Math.round(Math.max(0, scheduled - recorded) / 100),
        });
      } else {
        const yearNum = new Date().getFullYear() + i + 1;
        const yearStr = String(yearNum);
        const recorded = filteredPayments
          .filter(
            (p) =>
              p.status !== 'Skipped' && p.actualPaymentDate.startsWith(yearStr)
          )
          .reduce((s, p) => s + p.amountPaidCents, 0);
        const scheduled = totalMonthlyPaymentCents * 12;
        data.push({
          label: yearStr,
          Recorded: Math.round(recorded / 100),
          Remaining: Math.round(Math.max(0, scheduled - recorded) / 100),
        });
      }
    }
    return data;
  }, [chartView, filteredPayments, today, totalMonthlyPaymentCents]);

  // Quick Insights (100% real calculated data)
  const insights = useMemo(() => {
    const list: string[] = [];
    if (activeLoans.length === 0) return list;

    list.push(
      `Your household has ${formatCurrency(totalOutstandingCents, settings.currency)} in outstanding installment debt across ${activeLoans.length} active loan${activeLoans.length === 1 ? '' : 's'}.`
    );

    const weekHorizon = addDaysISO(today, 7);
    const dueThisWeek = filteredInstallments.filter(
      (i) => i.dueDate <= weekHorizon && i.status !== 'Paid'
    );
    if (dueThisWeek.length > 0) {
      list.push(
        `You have ${dueThisWeek.length} scheduled payment${dueThisWeek.length === 1 ? '' : 's'} due within the next 7 days.`
      );
    }

    // Highest progress loan
    let bestLoan: { name: string; pct: number } | null = null;
    for (const l of activeLoans) {
      if (l.originalPrincipalCents > 0) {
        const pct = Math.round(
          ((l.originalPrincipalCents - l.currentBalanceCents) /
            l.originalPrincipalCents) *
            100
        );
        if (!bestLoan || pct > bestLoan.pct) {
          bestLoan = { name: l.name, pct };
        }
      }
    }
    if (bestLoan && bestLoan.pct > 0) {
      list.push(
        `Your ${bestLoan.name} is ${bestLoan.pct}% paid off in principal.`
      );
    }

    // Largest category share
    if (debtByCategory.length > 0 && totalOutstandingCents > 0) {
      const top = debtByCategory[0];
      const share = Math.round((top.valueCents / totalOutstandingCents) * 100);
      list.push(
        `${top.name} represents ${share}% of your total outstanding loan balance.`
      );
    }

    // Earliest projected payoff
    let earliestPayoff: { name: string; date: string } | null = null;
    for (const l of activeLoans) {
      const sched = loanSchedules.get(l.id);
      if (sched && sched.payoffDate) {
        if (!earliestPayoff || sched.payoffDate < earliestPayoff.date) {
          earliestPayoff = { name: l.name, date: sched.payoffDate };
        }
      }
    }
    if (earliestPayoff) {
      list.push(
        `Your next projected loan payoff is ${earliestPayoff.name} in ${formatMonthYear(earliestPayoff.date)}.`
      );
    }

    return list;
  }, [
    activeLoans,
    totalOutstandingCents,
    settings.currency,
    today,
    scheduledInstallments,
    debtByCategory,
    loanSchedules,
  ]);

  // Empty State for first-time user
  if (loans.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink)]">
              {getGreeting()}, {settings.displayName || 'there'}.
            </h1>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">
              Here&apos;s your household&apos;s loan and payment overview ·{' '}
              {formatDisplayDate(today, settings.dateFormat)}
            </p>
          </div>
          <button
            type="button"
            onClick={onAddLoan}
            className="pp-btn pp-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Add Loan
          </button>
        </div>

        <div className="pp-card p-8 text-center md:p-12">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface-alt)] text-[var(--primary-strong)]">
            <Landmark className="h-7 w-7" />
          </div>
          <h2 className="font-display mt-4 text-2xl font-bold text-[var(--ink)]">
            You haven&apos;t added any loans yet.
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-soft)]">
            Add your first loan to start tracking monthly payments, outstanding
            balances, and your debt-free journey — privately on this device.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddLoan}
              className="pp-btn pp-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Add Your First Loan
            </button>
            <button
              type="button"
              onClick={onLoadSample}
              className="pp-btn pp-btn-outline"
            >
              <Sparkles className="h-4 w-4 text-[var(--primary-strong)]" />
              Explore Sample Household
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* A. Welcome Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--ink)]">
            {getGreeting()}, {settings.displayName || 'there'}.
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Here&apos;s your household&apos;s loan and payment overview ·{' '}
            {formatDisplayDate(today, settings.dateFormat)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onStartTour}
            className="pp-btn pp-btn-outline"
            title="Six short stops that show where everything lives"
          >
            <Compass className="h-4 w-4 text-[var(--primary-strong)]" />
            Take a two-minute tour
          </button>
          <button
            type="button"
            onClick={() => onRecordPayment()}
            className="pp-btn pp-btn-outline"
          >
            <CheckCircle2 className="h-4 w-4 text-[var(--primary-strong)]" />
            Record Payment
          </button>
          <button
            type="button"
            onClick={onAddLoan}
            className="pp-btn pp-btn-primary"
          >
            <Plus className="h-4 w-4" />
            Add Loan
          </button>
        </div>
      </div>

      {/* Two-Minute Tour Banner */}
      <button
        type="button"
        onClick={onStartTour}
        className="flex w-full flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-left transition-colors hover:border-[var(--primary)] hover:bg-[var(--surface-alt)]/40"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--success-bg)] text-[var(--primary-strong)]">
            <Compass className="h-4 w-4" />
          </span>
          <div>
            <div className="text-xs font-bold text-[var(--ink)]">
              Take a two-minute tour · Six short stops that show where everything lives
            </div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              Walk through Overview, My Loans, Calendar, Calculator, Payoff Planner &amp; Settings
            </div>
          </div>
        </div>
        <span className="text-xs font-bold text-[var(--primary-strong)]">
          Start tour →
        </span>
      </button>

      {/* Member Filter Bar */}
      {members.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedMemberId('Everyone')}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              selectedMemberId === 'Everyone'
                ? 'bg-[var(--primary-strong)] text-white'
                : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            Everyone (Household)
          </button>
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() =>
                setSelectedMemberId((prev) => (prev === m.id ? 'Everyone' : m.id))
              }
              className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedMemberId === m.id
                  ? 'bg-[var(--primary-strong)] text-white'
                  : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold text-white"
                style={{ backgroundColor: m.avatarColor }}
              >
                {m.initials}
              </span>
              {m.name}
            </button>
          ))}
        </div>
      )}

      {/* B. Hero + Financial Summary Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="pp-hero-card flex flex-col justify-between p-6 lg:col-span-1">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--ink-soft)]">
              Total Outstanding Debt
            </div>
            <div className="font-display mt-2 text-4xl font-bold tracking-tight text-[var(--ink)]">
              <MoneyDisplay
                cents={totalOutstandingCents}
                currency={settings.currency}
              />
            </div>
            <p className="mt-2 text-xs text-[var(--ink-soft)]">
              Principal remaining across {activeLoans.length} active loan
              {activeLoans.length === 1 ? '' : 's'}
            </p>
          </div>
          <div className="mt-4 border-t border-[var(--line)] pt-3 text-xs font-medium text-[var(--ink-soft)]">
            Monthly obligation:{' '}
            <strong className="num text-[var(--ink)]">
              {formatCurrency(totalMonthlyPaymentCents, settings.currency)}/mo
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-3">
          <div className="pp-stat-card">
            <div className="text-xs font-semibold text-[var(--ink-soft)]">
              Total Monthly Payments
            </div>
            <div className="font-display mt-1.5 text-2xl font-bold text-[var(--ink)]">
              <MoneyDisplay
                cents={totalMonthlyPaymentCents}
                currency={settings.currency}
              />
            </div>
            <div className="mt-1 text-[11.5px] text-[var(--ink-soft)]">
              Scheduled P&amp;I + escrow
            </div>
          </div>

          <div className="pp-stat-card amber">
            <div className="text-xs font-semibold text-[var(--ink-soft)]">
              Upcoming (Next 30 Days)
            </div>
            <div className="font-display mt-1.5 text-2xl font-bold text-[var(--ink)]">
              <MoneyDisplay
                cents={upcoming30DaysCents}
                currency={settings.currency}
              />
            </div>
            <div className="mt-1 text-[11.5px] text-[var(--ink-soft)]">
              Unpaid installments due soon
            </div>
          </div>

          <div className="pp-stat-card">
            <div className="text-xs font-semibold text-[var(--ink-soft)]">
              Payments Remaining
            </div>
            <div className="font-display mt-1.5 text-2xl font-bold text-[var(--ink)] num">
              {totalRemainingInstallments}
            </div>
            <div className="mt-1 text-[11.5px] text-[var(--ink-soft)]">
              Scheduled installments across {activeLoans.length} loan
              {activeLoans.length === 1 ? '' : 's'}
            </div>
          </div>

          <div className="pp-stat-card">
            <div className="text-xs font-semibold text-[var(--ink-soft)]">
              Total Interest Remaining (Est.)
            </div>
            <div className="font-display mt-1.5 text-2xl font-bold text-[var(--ink)]">
              <MoneyDisplay
                cents={totalEstimatedInterestRemainingCents}
                currency={settings.currency}
              />
            </div>
            <div className="mt-1 text-[11.5px] text-[var(--ink-soft)]">
              Estimated future interest
            </div>
          </div>

          <div className="pp-stat-card calm sm:col-span-2 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[var(--ink-soft)]">
                  Total Paid So Far (Actual Recorded)
                </div>
                <div className="font-display mt-1.5 text-2xl font-bold text-[var(--ink)]">
                  <MoneyDisplay
                    cents={totalPaidSoFarCents}
                    currency={settings.currency}
                  />
                </div>
              </div>
              <div className="text-right text-[11.5px] text-[var(--ink-soft)]">
                <div>{filteredPayments.length} recorded payment(s)</div>
                <button
                  type="button"
                  onClick={() => onNavigate('payments')}
                  className="mt-1 font-semibold text-[var(--primary-strong)] hover:underline"
                >
                  View payment log →
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Member Diversification Breakdown */}
      {memberDiversification.length > 0 && (
        <section className="pp-card p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                Household Debt Diversification
              </h2>
              <p className="text-xs text-[var(--ink-soft)]">
                Outstanding balance, monthly obligation, and 30-day upcoming due
                per member (click a member to filter)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('household')}
              className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
            >
              Manage household →
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {memberDiversification.map((item) => {
              const isSelected = selectedMemberId === item.member.id;
              return (
                <button
                  key={item.member.id}
                  type="button"
                  onClick={() =>
                    setSelectedMemberId((prev) =>
                      prev === item.member.id ? 'Everyone' : item.member.id
                    )
                  }
                  className={`rounded-[14px] border p-3.5 text-left transition-all ${
                    isSelected
                      ? 'border-[var(--primary-strong)] bg-[var(--surface-alt)]/60 ring-2 ring-[var(--primary)]/20'
                      : 'border-[var(--line)] bg-[var(--bg)]/50 hover:border-[var(--primary)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: item.member.avatarColor }}
                      >
                        {item.member.initials}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-[var(--ink)]">
                          {item.member.name}
                        </div>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          {item.member.relationship} · {item.loanCount} loan
                          {item.loanCount === 1 ? '' : 's'}
                        </div>
                      </div>
                    </div>
                    <span className="pp-chip pp-chip-neutral num">
                      {item.debtSharePct}% of debt
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <div className="text-[var(--ink-soft)]">Debt</div>
                      <div className="num font-bold text-[var(--ink)]">
                        {formatCurrency(item.debtCents, settings.currency, false)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[var(--ink-soft)]">Monthly</div>
                      <div className="num font-bold text-[var(--primary-strong)]">
                        {formatCurrency(item.monthlyCents, settings.currency)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[var(--ink-soft)]">30d Due</div>
                      <div className="num font-bold text-[var(--warning)]">
                        {formatCurrency(item.upcoming30Cents, settings.currency)}
                      </div>
                    </div>
                  </div>

                  <div className="pp-progress-track mt-2.5 h-1.5">
                    <div
                      className="pp-progress-fill"
                      style={{
                        width: `${item.debtSharePct}%`,
                        backgroundColor: item.member.avatarColor,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* C. Upcoming Payments & G. Quick Insights */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="pp-card p-6 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                Upcoming &amp; Due Payments
              </h2>
              <p className="text-xs text-[var(--ink-soft)]">
                Next scheduled installments across your household
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('payments')}
              className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
            >
              All payments →
            </button>
          </div>

          {memberDiversification.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[12px] bg-[var(--bg)] px-3.5 py-2 text-xs">
              <span className="font-semibold text-[var(--ink-soft)]">
                30-day due by member:
              </span>
              {memberDiversification.map((m) => (
                <span
                  key={m.member.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface)] px-2.5 py-0.5 font-semibold text-[var(--ink)] border border-[var(--line)]"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: m.member.avatarColor }}
                  />
                  {m.member.name}:{' '}
                  <span className="num text-[var(--primary-strong)]">
                    {formatCurrency(m.upcoming30Cents, settings.currency)}
                  </span>
                </span>
              ))}
            </div>
          )}

          {filteredInstallments.length === 0 ? (
            <div className="rounded-[14px] bg-[var(--bg)] p-6 text-center text-sm text-[var(--ink-soft)]">
              All scheduled payments are caught up!
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredInstallments.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--bg)]/50 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {item.member && (
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                          style={{ backgroundColor: item.member.avatarColor }}
                          title={item.member.name}
                        >
                          {item.member.initials}
                        </span>
                      )}
                      <span className="font-semibold text-[var(--ink)]">
                        {item.loan.name}
                      </span>
                      <PaymentStatusChip status={item.status} />
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-soft)]">
                      {item.loan.lender} ·{' '}
                      {item.member?.name ?? 'Unassigned'} · Due{' '}
                      <strong className="text-[var(--ink)]">
                        {formatDisplayDate(item.dueDate, settings.dateFormat)}
                      </strong>{' '}
                      · Bal after:{' '}
                      {formatCurrency(
                        item.remainingBalanceAfterCents,
                        settings.currency
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right font-display text-base font-bold text-[var(--ink)]">
                      <MoneyDisplay
                        cents={item.amountDueCents}
                        currency={settings.currency}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onRecordPayment(item)}
                      className="pp-btn pp-btn-primary pp-btn-sm"
                    >
                      Record
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* G. Quick Insights */}
        <section className="pp-card flex flex-col justify-between p-6">
          <div>
            <div className="mb-3 flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-[var(--warning)]" />
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                Quick Insights
              </h2>
            </div>
            <ul className="space-y-3">
              {insights.map((text, idx) => (
                <li
                  key={idx}
                  className="rounded-[12px] bg-[var(--bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink)]"
                >
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('planner')}
            className="pp-btn pp-btn-outline mt-4 w-full"
          >
            Simulate Early Payoff
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      </div>

      {/* D. Monthly Payment Overview & E. Debt Distribution */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="pp-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                Payment Overview
              </h2>
              <p className="text-xs text-[var(--ink-soft)]">
                Recorded vs. remaining scheduled obligations
              </p>
            </div>
            <div className="flex rounded-full bg-[var(--bg)] p-1">
              {(['monthly', 'quarterly', 'yearly'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setChartView(v)}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize transition-colors ${
                    chartView === v
                      ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                      : 'text-[var(--ink-soft)]'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paymentOverviewData}>
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: unknown) =>
                    `$${Number(value).toLocaleString()}`
                  }
                />
                <Bar
                  dataKey="Recorded"
                  stackId="a"
                  fill="#1e7e68"
                  radius={[0, 0, 4, 4]}
                />
                <Bar
                  dataKey="Remaining"
                  stackId="a"
                  fill="#b3d4c6"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="pp-card p-6">
          <div className="mb-4">
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Debt Distribution
            </h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Outstanding principal balance by loan category
            </p>
          </div>
          {debtByCategory.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-sm text-[var(--ink-soft)]">
              No active debt balances.
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={debtByCategory}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {debtByCategory.map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value: unknown) =>
                        `$${Number(value).toLocaleString()}`
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {debtByCategory.map((cat, idx) => {
                  const pct =
                    totalOutstandingCents > 0
                      ? Math.round(
                          (cat.valueCents / totalOutstandingCents) * 100
                        )
                      : 0;
                  return (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        <span className="truncate font-semibold text-[var(--ink)]">
                          {cat.name}
                        </span>
                      </div>
                      <span className="num shrink-0 text-[var(--ink-soft)]">
                        {formatCurrency(cat.valueCents, settings.currency, false)}{' '}
                        ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* F. Loan Overview Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--ink)]">
              Active Loans
            </h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Click any loan to inspect its amortization schedule &amp; history
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('loans')}
            className="pp-btn pp-btn-outline pp-btn-sm"
          >
            View All Loans
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeLoans.map((loan) => {
            const sched = loanSchedules.get(loan.id);
            const member = memberMap.get(loan.primaryMemberId);
            const principalPaid = Math.max(
              0,
              loan.originalPrincipalCents - loan.currentBalanceCents
            );
            const pct =
              loan.originalPrincipalCents > 0
                ? Math.min(
                    100,
                    Math.round(
                      (principalPaid / loan.originalPrincipalCents) * 100
                    )
                  )
                : 0;
            const nextInst = scheduledInstallments.find(
              (i) => i.loan.id === loan.id
            );

            return (
              <div
                key={loan.id}
                onClick={() => onNavigate('loans', loan.id)}
                className="pp-entity-card cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-[17px] font-bold text-[var(--ink)]">
                      {loan.name}
                    </h3>
                    <p className="text-xs text-[var(--ink-soft)]">
                      {loan.lender} · {loan.category} ·{' '}
                      {member?.name ?? 'Self'}
                    </p>
                  </div>
                  <span className="pp-chip pp-chip-neutral num">
                    {loan.interestRateAnnual}%
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[var(--ink-soft)]">
                      Outstanding Balance
                    </div>
                    <div className="font-display mt-0.5 text-lg font-bold text-[var(--ink)]">
                      <MoneyDisplay
                        cents={loan.currentBalanceCents}
                        currency={settings.currency}
                      />
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[var(--ink-soft)]">
                      Monthly Payment
                    </div>
                    <div className="font-display mt-0.5 text-lg font-bold text-[var(--primary-strong)]">
                      <MoneyDisplay
                        cents={loan.totalMonthlyPaymentCents}
                        currency={settings.currency}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="mb-1 flex justify-between text-[11px] font-semibold text-[var(--ink-soft)]">
                    <span>Principal repaid: {pct}%</span>
                    <span>
                      {sched?.remainingPaymentsCount ?? 0} payments left
                    </span>
                  </div>
                  <div className="pp-progress-track">
                    <div
                      className="pp-progress-fill"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5 text-[11.5px] text-[var(--ink-soft)]">
                  <span>
                    Next due:{' '}
                    <strong className="text-[var(--ink)]">
                      {nextInst
                        ? formatDisplayDate(nextInst.dueDate, settings.dateFormat)
                        : '—'}
                    </strong>
                  </span>
                  <span>
                    Payoff:{' '}
                    <strong className="text-[var(--ink)]">
                      {sched ? formatMonthYear(sched.payoffDate) : '—'}
                    </strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
