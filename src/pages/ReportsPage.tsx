import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';
import {
  AmortizationSummary,
  HouseholdMember,
  Loan,
  PaymentRecord,
  UserSettings,
} from '../types/finance';
import { formatCurrency, formatMonthYear } from '../lib/format';
import { arrayToCSV, downloadTextFile } from '../lib/backup';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';

interface ReportsPageProps {
  loans: Loan[];
  members: HouseholdMember[];
  payments: PaymentRecord[];
  loanSchedules: Map<string, AmortizationSummary>;
  settings: UserSettings;
}

export function ReportsPage({
  loans,
  members,
  payments,
  loanSchedules,
  settings,
}: ReportsPageProps) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (startDate && p.actualPaymentDate < startDate) return false;
      if (endDate && p.actualPaymentDate > endDate) return false;
      return true;
    });
  }, [payments, startDate, endDate]);

  const totalOrigPrincipalCents = useMemo(
    () => loans.reduce((s, l) => s + l.originalPrincipalCents, 0),
    [loans]
  );
  const totalCurrentBalanceCents = useMemo(
    () => loans.reduce((s, l) => s + l.currentBalanceCents, 0),
    [loans]
  );
  const totalPrincipalRepaidCents = Math.max(
    0,
    totalOrigPrincipalCents - totalCurrentBalanceCents
  );

  const totalInterestPaidCents = useMemo(
    () =>
      filteredPayments
        .filter((p) => p.status !== 'Skipped')
        .reduce((s, p) => s + p.interestPaidCents, 0),
    [filteredPayments]
  );

  const totalExtraPrincipalPaidCents = useMemo(
    () =>
      filteredPayments
        .filter((p) => p.status !== 'Skipped')
        .reduce((s, p) => s + p.extraPrincipalCents, 0),
    [filteredPayments]
  );

  const estFutureInterestCents = useMemo(() => {
    let sum = 0;
    for (const l of loans) {
      if (l.status === 'Paid Off' || l.status === 'Archived') continue;
      sum += loanSchedules.get(l.id)?.remainingInterestCents ?? 0;
    }
    return sum;
  }, [loans, loanSchedules]);

  // Principal vs Interest by Month
  const monthlyTrendData = useMemo(() => {
    const byMonth = new Map<
      string,
      { month: string; Principal: number; Interest: number; Extra: number }
    >();
    for (const p of filteredPayments) {
      if (p.status === 'Skipped') continue;
      const m = p.actualPaymentDate.slice(0, 7);
      const curr = byMonth.get(m) ?? {
        month: m,
        Principal: 0,
        Interest: 0,
        Extra: 0,
      };
      curr.Principal += Math.round(p.principalPaidCents / 100);
      curr.Interest += Math.round(p.interestPaidCents / 100);
      curr.Extra += Math.round(p.extraPrincipalCents / 100);
      byMonth.set(m, curr);
    }
    return Array.from(byMonth.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );
  }, [filteredPayments]);

  // Member Comparison
  const memberChartData = useMemo(() => {
    return members.map((m) => {
      const mLoans = loans.filter(
        (l) => l.primaryMemberId === m.id && l.status !== 'Archived'
      );
      const balance = mLoans.reduce((s, l) => s + l.currentBalanceCents, 0);
      const monthly = mLoans.reduce(
        (s, l) => s + l.totalMonthlyPaymentCents,
        0
      );
      return {
        name: m.name,
        Balance: Math.round(balance / 100),
        Monthly: Math.round(monthly / 100),
      };
    });
  }, [members, loans]);

  const handleExportLoansCSV = () => {
    const headers = [
      'Loan Name',
      'Category',
      'Lender',
      'Status',
      'Original Principal',
      'Current Balance',
      'Interest Rate (%)',
      'Monthly Payment',
      'Projected Payoff',
    ];
    const rows = loans.map((l) => {
      const sched = loanSchedules.get(l.id);
      return [
        l.name,
        l.category,
        l.lender,
        l.status,
        (l.originalPrincipalCents / 100).toFixed(2),
        (l.currentBalanceCents / 100).toFixed(2),
        l.interestRateAnnual,
        (l.totalMonthlyPaymentCents / 100).toFixed(2),
        sched ? sched.payoffDate : '',
      ];
    });
    downloadTextFile(
      'payment-pocket-debt-report.csv',
      arrayToCSV(headers, rows),
      'text/csv'
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
            Reports &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Real-time debt, interest, and household repayment progress.
          </p>
        </div>

        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportLoansCSV}
            className="pp-btn pp-btn-outline pp-btn-sm"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="pp-btn pp-btn-primary pp-btn-sm"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Date Filter */}
      <div className="no-print pp-card flex flex-wrap items-center gap-3 p-4">
        <span className="text-xs font-semibold text-[var(--ink-soft)]">
          Filter Payment History:
        </span>
        <input
          type="date"
          className="pp-input w-40"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
        />
        <span className="text-xs text-[var(--ink-soft)]">to</span>
        <input
          type="date"
          className="pp-input w-40"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
        />
        {(startDate || endDate) && (
          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setEndDate('');
            }}
            className="pp-btn pp-btn-ghost pp-btn-sm"
          >
            Reset
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="pp-stat-card">
          <div className="text-xs font-semibold text-[var(--ink-soft)]">
            Total Principal Repaid
          </div>
          <div className="font-display mt-1 text-2xl font-bold text-[var(--success)]">
            <MoneyDisplay
              cents={totalPrincipalRepaidCents}
              currency={settings.currency}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-soft)]">
            Of {formatCurrency(totalOrigPrincipalCents, settings.currency, false)}{' '}
            original
          </div>
        </div>

        <div className="pp-stat-card">
          <div className="text-xs font-semibold text-[var(--ink-soft)]">
            Actual Interest Paid
          </div>
          <div className="font-display mt-1 text-2xl font-bold text-[var(--ink)]">
            <MoneyDisplay
              cents={totalInterestPaidCents}
              currency={settings.currency}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-soft)]">
            In selected date range
          </div>
        </div>

        <div className="pp-stat-card">
          <div className="text-xs font-semibold text-[var(--ink-soft)]">
            Est. Future Interest
          </div>
          <div className="font-display mt-1 text-2xl font-bold text-[var(--warning)]">
            <MoneyDisplay
              cents={estFutureInterestCents}
              currency={settings.currency}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-soft)]">
            Under current schedule
          </div>
        </div>

        <div className="pp-stat-card calm">
          <div className="text-xs font-semibold text-[var(--ink-soft)]">
            Extra Principal Paid
          </div>
          <div className="font-display mt-1 text-2xl font-bold text-[var(--primary-strong)]">
            <MoneyDisplay
              cents={totalExtraPrincipalPaidCents}
              currency={settings.currency}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--ink-soft)]">
            {loans.filter((l) => l.status === 'Paid Off').length} loan(s) paid
            off
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="pp-card p-6">
          <h2 className="font-display mb-4 text-lg font-bold text-[var(--ink)]">
            Monthly Principal vs. Interest Paid
          </h2>
          {monthlyTrendData.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-sm text-[var(--ink-soft)]">
              No recorded payments in the selected date range.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyTrendData}>
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      `$${Number(val).toLocaleString()}`
                    }
                  />
                  <Legend />
                  <Bar dataKey="Principal" stackId="a" fill="#1e7e68" />
                  <Bar dataKey="Extra" stackId="a" fill="#3aa88e" />
                  <Bar dataKey="Interest" stackId="a" fill="#b87314" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="pp-card p-6">
          <h2 className="font-display mb-4 text-lg font-bold text-[var(--ink)]">
            Household Member Debt Comparison
          </h2>
          {memberChartData.length === 0 ? (
            <div className="flex h-60 items-center justify-center text-sm text-[var(--ink-soft)]">
              No household members configured.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={memberChartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      `$${Number(val).toLocaleString()}`
                    }
                  />
                  <Legend />
                  <Bar dataKey="Balance" fill="#3d6fa6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Loan Breakdown Table */}
      <section className="pp-card overflow-hidden">
        <div className="border-b border-[var(--line)] px-6 py-4">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            Loan-by-Loan Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--line)] bg-[var(--bg)] text-[11px] uppercase text-[var(--ink-soft)]">
              <tr>
                <th className="px-5 py-3">Loan</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3 text-right">Original</th>
                <th className="px-5 py-3 text-right">Current Bal</th>
                <th className="px-5 py-3 text-right">Rate</th>
                <th className="px-5 py-3 text-right">Est. Rem. Interest</th>
                <th className="px-5 py-3">Projected Payoff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {loans.map((l) => {
                const sched = loanSchedules.get(l.id);
                return (
                  <tr key={l.id}>
                    <td className="px-5 py-3 font-semibold text-[var(--ink)]">
                      {l.name}
                    </td>
                    <td className="px-5 py-3 text-[var(--ink-soft)]">
                      {l.category}
                    </td>
                    <td className="num px-5 py-3 text-right">
                      {formatCurrency(l.originalPrincipalCents, settings.currency)}
                    </td>
                    <td className="num px-5 py-3 text-right font-bold">
                      {formatCurrency(l.currentBalanceCents, settings.currency)}
                    </td>
                    <td className="num px-5 py-3 text-right">
                      {l.interestRateAnnual}%
                    </td>
                    <td className="num px-5 py-3 text-right text-[var(--warning)]">
                      {sched
                        ? formatCurrency(
                            sched.remainingInterestCents,
                            settings.currency
                          )
                        : '—'}
                    </td>
                    <td className="px-5 py-3">
                      {l.status === 'Paid Off'
                        ? 'Paid Off'
                        : sched
                          ? formatMonthYear(sched.payoffDate)
                          : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
