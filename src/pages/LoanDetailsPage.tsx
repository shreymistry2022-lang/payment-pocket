import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  Download,
  Archive,
  CheckCircle2,
  Trash2,
  Plus,
  AlertTriangle,
  TrendingDown,
} from 'lucide-react';
import {
  AmortizationSummary,
  HouseholdMember,
  Loan,
  LoanRateHistory,
  PaymentRecord,
  UserSettings,
} from '../types/finance';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthYear,
  todayISO,
} from '../lib/format';
import { arrayToCSV, downloadTextFile } from '../lib/backup';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';
import { LoanStatusChip, PaymentStatusChip } from '../components/ui/StatusChip';
import {
  deleteLoan,
  deletePaymentRecord,
  saveLoan,
  saveRateChange,
  ScheduledInstallmentItem,
} from '../hooks/useAppData';

interface LoanDetailsPageProps {
  loan: Loan;
  member?: HouseholdMember;
  schedule: AmortizationSummary;
  payments: PaymentRecord[];
  rateHistory: LoanRateHistory[];
  nextInstallment?: ScheduledInstallmentItem;
  settings: UserSettings;
  onBack: () => void;
  onEditLoan: (loan: Loan) => void;
  onRecordPayment: (installment?: ScheduledInstallmentItem) => void;
  onEditPayment: (payment: PaymentRecord) => void;
  onOpenPayoffPlanner: () => void;
}

export function LoanDetailsPage({
  loan,
  member,
  schedule,
  payments,
  rateHistory,
  nextInstallment,
  settings,
  onBack,
  onEditLoan,
  onRecordPayment,
  onEditPayment,
  onOpenPayoffPlanner,
}: LoanDetailsPageProps) {
  const [activeTab, setActiveTab] = useState<'schedule' | 'history' | 'rates'>(
    'schedule'
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newRateDate, setNewRateDate] = useState(todayISO());
  const [newRateValue, setNewRateValue] = useState(
    String(loan.interestRateAnnual)
  );
  const [newRateNotes, setNewRateNotes] = useState('');

  const principalRepaidCents = Math.max(
    0,
    loan.originalPrincipalCents - loan.currentBalanceCents
  );
  const progressPct =
    loan.originalPrincipalCents > 0
      ? Math.min(
          100,
          Math.round(
            (principalRepaidCents / loan.originalPrincipalCents) * 100
          )
        )
      : 0;

  const actualInterestPaidCents = useMemo(
    () =>
      payments
        .filter((p) => p.status !== 'Skipped')
        .reduce((s, p) => s + p.interestPaidCents, 0),
    [payments]
  );

  const totalRemainingPaymentsCents = useMemo(
    () =>
      schedule.rows
        .filter((r) => !r.isPaid)
        .reduce(
          (s, r) => s + r.scheduledPaymentCents + r.escrowAndFeesCents,
          0
        ),
    [schedule]
  );

  const sortedPayments = useMemo(
    () =>
      [...payments].sort((a, b) =>
        b.actualPaymentDate.localeCompare(a.actualPaymentDate)
      ),
    [payments]
  );

  const handleExportCSV = () => {
    const headers = [
      'Period',
      'Due Date',
      'Rate (%)',
      'Opening Balance',
      'Scheduled P&I',
      'Principal',
      'Interest',
      'Extra Principal',
      'Escrow & Fees',
      'Closing Balance',
      'Status',
    ];
    const rows = schedule.rows.map((r) => [
      r.period,
      r.dueDate,
      r.interestRateAnnual,
      (r.openingBalanceCents / 100).toFixed(2),
      (r.scheduledPaymentCents / 100).toFixed(2),
      (r.principalCents / 100).toFixed(2),
      (r.interestCents / 100).toFixed(2),
      (r.extraPrincipalCents / 100).toFixed(2),
      (r.escrowAndFeesCents / 100).toFixed(2),
      (r.closingBalanceCents / 100).toFixed(2),
      r.isPaid ? 'Paid' : 'Projected',
    ]);
    const csv = arrayToCSV(headers, rows);
    downloadTextFile(
      `${loan.name.toLowerCase().replace(/\s+/g, '-')}-amortization.csv`,
      csv,
      'text/csv'
    );
  };

  const handleMarkPaidOff = async () => {
    await saveLoan({
      ...loan,
      currentBalanceCents: 0,
      status: 'Paid Off',
    });
  };

  const handleArchive = async () => {
    await saveLoan({
      ...loan,
      status: loan.status === 'Archived' ? 'Active' : 'Archived',
    });
  };

  const handleDeleteLoan = async () => {
    await deleteLoan(loan.id);
    onBack();
  };

  const handleAddRateChange = async () => {
    const rate = parseFloat(newRateValue);
    if (Number.isNaN(rate) || rate < 0) return;
    await saveRateChange({
      id: `rate-${Date.now()}`,
      loanId: loan.id,
      isSample: loan.isSample,
      effectiveDate: newRateDate,
      interestRateAnnual: rate,
      notes: newRateNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setNewRateNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="pp-btn pp-btn-outline pp-btn-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Loans
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onRecordPayment(nextInstallment)}
            className="pp-btn pp-btn-primary pp-btn-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Payment
          </button>
          <button
            type="button"
            onClick={onOpenPayoffPlanner}
            className="pp-btn pp-btn-outline pp-btn-sm"
          >
            <TrendingDown className="h-3.5 w-3.5" />
            Early Payoff
          </button>
          <button
            type="button"
            onClick={() => onEditLoan(loan)}
            className="pp-btn pp-btn-outline pp-btn-sm"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="pp-btn pp-btn-outline pp-btn-sm"
          >
            <Download className="h-3.5 w-3.5" />
            CSV Report
          </button>
        </div>
      </div>

      {/* Warning Banner (Negative Am / Precomputed) */}
      {schedule.warningMessage && (
        <div className="flex items-start gap-3 rounded-[16px] border border-[var(--warning)]/40 bg-[var(--warning-bg)] p-4 text-xs text-[var(--warning)]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Calculation Note:</strong> {schedule.warningMessage}
          </div>
        </div>
      )}

      {/* Loan Summary Card */}
      <section className="pp-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-bold text-[var(--ink)] md:text-3xl">
                {loan.name}
              </h1>
              <LoanStatusChip status={loan.status} />
            </div>
            <p className="mt-1 text-sm text-[var(--ink-soft)]">
              {loan.lender}
              {loan.servicer ? ` (Servicer: ${loan.servicer})` : ''} ·{' '}
              {loan.category} · Borrower:{' '}
              <strong className="text-[var(--ink)]">
                {member?.name ?? 'Self'}
              </strong>
              {loan.lastFourDigits ? ` · ••${loan.lastFourDigits}` : ''}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-xs font-semibold text-[var(--ink-soft)]">
              Current Outstanding Principal
            </div>
            <div className="font-display text-3xl font-bold text-[var(--ink)]">
              <MoneyDisplay
                cents={loan.currentBalanceCents}
                currency={settings.currency}
              />
            </div>
          </div>
        </div>

        {/* Principal Progress Bar */}
        <div className="mt-5">
          <div className="mb-1.5 flex justify-between text-xs font-semibold text-[var(--ink-soft)]">
            <span>
              Principal Repaid:{' '}
              <strong className="text-[var(--ink)]">
                {formatCurrency(principalRepaidCents, settings.currency)}
              </strong>{' '}
              ({progressPct}%)
            </span>
            <span>
              Original:{' '}
              {formatCurrency(loan.originalPrincipalCents, settings.currency)}
            </span>
          </div>
          <div className="pp-progress-track h-3">
            <div
              className="pp-progress-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-[var(--line)] pt-5 sm:grid-cols-4">
          <div>
            <div className="text-xs text-[var(--ink-soft)]">
              Note Interest Rate
            </div>
            <div className="num mt-0.5 text-base font-bold text-[var(--ink)]">
              {loan.interestRateAnnual}% ({loan.interestType})
            </div>
            {loan.aprAnnual !== undefined && (
              <div className="text-[11px] text-[var(--ink-soft)]">
                Disclosure APR: {loan.aprAnnual}%
              </div>
            )}
          </div>
          <div>
            <div className="text-xs text-[var(--ink-soft)]">
              Scheduled Payment
            </div>
            <div className="num mt-0.5 text-base font-bold text-[var(--primary-strong)]">
              {formatCurrency(loan.totalMonthlyPaymentCents, settings.currency)}
            </div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              P&amp;I:{' '}
              {formatCurrency(loan.scheduledMonthlyPICents, settings.currency)}
              {loan.escrowCents > 0
                ? ` + Esc: ${formatCurrency(loan.escrowCents, settings.currency)}`
                : ''}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--ink-soft)]">
              Next Payment Due
            </div>
            <div className="mt-0.5 text-base font-bold text-[var(--ink)]">
              {nextInstallment
                ? formatDisplayDate(nextInstallment.dueDate, settings.dateFormat)
                : '—'}
            </div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              {schedule.remainingPaymentsCount} payments remaining
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--ink-soft)]">
              Expected Payoff Date
            </div>
            <div className="mt-0.5 text-base font-bold text-[var(--ink)]">
              {loan.status === 'Paid Off'
                ? 'Paid Off'
                : formatMonthYear(schedule.payoffDate)}
            </div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              {loan.autopayEnabled ? 'Autopay On' : 'Manual Payment'}
            </div>
          </div>
        </div>

        {/* P&I Breakdown */}
        <div className="mt-5 grid grid-cols-1 gap-3 rounded-[16px] bg-[var(--bg)] p-4 sm:grid-cols-4">
          <div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              Principal Repaid
            </div>
            <div className="num text-sm font-bold text-[var(--success)]">
              {formatCurrency(principalRepaidCents, settings.currency)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              Actual Interest Paid
            </div>
            <div className="num text-sm font-bold text-[var(--ink)]">
              {formatCurrency(actualInterestPaidCents, settings.currency)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              Est. Interest Remaining
            </div>
            <div className="num text-sm font-bold text-[var(--warning)]">
              {formatCurrency(schedule.remainingInterestCents, settings.currency)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[var(--ink-soft)]">
              Est. Total Remaining
            </div>
            <div className="num text-sm font-bold text-[var(--ink)]">
              {formatCurrency(totalRemainingPaymentsCents, settings.currency)}
            </div>
          </div>
        </div>

        {/* Secondary Actions */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
          <div className="flex flex-wrap gap-2">
            {loan.status !== 'Paid Off' && (
              <button
                type="button"
                onClick={handleMarkPaidOff}
                className="pp-btn pp-btn-outline pp-btn-sm"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                Mark Paid Off
              </button>
            )}
            <button
              type="button"
              onClick={handleArchive}
              className="pp-btn pp-btn-outline pp-btn-sm"
            >
              <Archive className="h-3.5 w-3.5" />
              {loan.status === 'Archived' ? 'Unarchive' : 'Archive Loan'}
            </button>
          </div>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="pp-btn pp-btn-danger pp-btn-sm"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Loan
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--danger)]">
                Delete permanently?
              </span>
              <button
                type="button"
                onClick={handleDeleteLoan}
                className="pp-btn pp-btn-danger pp-btn-sm"
              >
                Yes, Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="pp-btn pp-btn-ghost pp-btn-sm"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('schedule')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
            activeTab === 'schedule'
              ? 'bg-[var(--primary-strong)] text-white'
              : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
          }`}
        >
          Amortization Schedule ({schedule.rows.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
            activeTab === 'history'
              ? 'bg-[var(--primary-strong)] text-white'
              : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
          }`}
        >
          Payment History ({payments.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rates')}
          className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
            activeTab === 'rates'
              ? 'bg-[var(--primary-strong)] text-white'
              : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
          }`}
        >
          Rate History ({rateHistory.length})
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'schedule' && (
        <section className="pp-card overflow-hidden">
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--line)] bg-[var(--bg)] text-[11px] uppercase text-[var(--ink-soft)]">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Due Date</th>
                  <th className="px-4 py-3 text-right">Opening</th>
                  <th className="px-4 py-3 text-right">Payment</th>
                  <th className="px-4 py-3 text-right">Principal</th>
                  <th className="px-4 py-3 text-right">Interest</th>
                  <th className="px-4 py-3 text-right">Extra</th>
                  <th className="px-4 py-3 text-right">Closing</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {schedule.rows.slice(0, 120).map((row) => (
                  <tr
                    key={row.period}
                    className={
                      row.isPaid ? 'bg-[var(--success-bg)]/30' : ''
                    }
                  >
                    <td className="num px-4 py-2.5 font-semibold">
                      {row.period}
                    </td>
                    <td className="px-4 py-2.5">
                      {formatDisplayDate(row.dueDate, settings.dateFormat)}
                    </td>
                    <td className="num px-4 py-2.5 text-right">
                      {formatCurrency(row.openingBalanceCents, settings.currency)}
                    </td>
                    <td className="num px-4 py-2.5 text-right font-semibold">
                      {formatCurrency(
                        row.scheduledPaymentCents + row.escrowAndFeesCents,
                        settings.currency
                      )}
                    </td>
                    <td className="num px-4 py-2.5 text-right text-[var(--success)]">
                      {formatCurrency(row.principalCents, settings.currency)}
                    </td>
                    <td className="num px-4 py-2.5 text-right text-[var(--ink-soft)]">
                      {formatCurrency(row.interestCents, settings.currency)}
                    </td>
                    <td className="num px-4 py-2.5 text-right">
                      {row.extraPrincipalCents > 0
                        ? formatCurrency(
                            row.extraPrincipalCents,
                            settings.currency
                          )
                        : '—'}
                    </td>
                    <td className="num px-4 py-2.5 text-right font-bold">
                      {formatCurrency(row.closingBalanceCents, settings.currency)}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.isPaid ? (
                        <span className="pp-chip pp-chip-success">Paid</span>
                      ) : (
                        <span className="pp-chip pp-chip-neutral">
                          Projected
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mobile Cards */}
          <div className="divide-y divide-[var(--line)] md:hidden">
            {schedule.rows.slice(0, 60).map((row) => (
              <div key={row.period} className="space-y-1 p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--ink)]">
                    #{row.period} ·{' '}
                    {formatDisplayDate(row.dueDate, settings.dateFormat)}
                  </span>
                  <span
                    className={`pp-chip ${
                      row.isPaid ? 'pp-chip-success' : 'pp-chip-neutral'
                    }`}
                  >
                    {row.isPaid ? 'Paid' : 'Projected'}
                  </span>
                </div>
                <div className="flex justify-between text-[var(--ink-soft)]">
                  <span>
                    Prin:{' '}
                    {formatCurrency(row.principalCents, settings.currency)} ·
                    Int: {formatCurrency(row.interestCents, settings.currency)}
                  </span>
                  <span className="num font-bold text-[var(--ink)]">
                    Bal:{' '}
                    {formatCurrency(row.closingBalanceCents, settings.currency)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'history' && (
        <section className="pp-card p-5">
          {sortedPayments.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--ink-soft)]">
              No payments recorded for this loan yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {sortedPayments.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[var(--line)] bg-[var(--bg)]/50 p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--ink)]">
                        {formatDisplayDate(
                          p.actualPaymentDate,
                          settings.dateFormat
                        )}
                      </span>
                      <PaymentStatusChip status={p.status} />
                    </div>
                    <div className="mt-1 text-[var(--ink-soft)]">
                      Principal:{' '}
                      {formatCurrency(p.principalPaidCents, settings.currency)}{' '}
                      · Interest:{' '}
                      {formatCurrency(p.interestPaidCents, settings.currency)}
                      {p.extraPrincipalCents > 0
                        ? ` · Extra: ${formatCurrency(p.extraPrincipalCents, settings.currency)}`
                        : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-display num text-base font-bold text-[var(--ink)]">
                      {formatCurrency(p.amountPaidCents, settings.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditPayment(p)}
                      className="pp-btn pp-btn-outline pp-btn-sm"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePaymentRecord(p.id)}
                      className="pp-btn pp-btn-ghost pp-btn-sm text-[var(--danger)]"
                      aria-label="Undo payment"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'rates' && (
        <section className="pp-card space-y-4 p-5">
          <div>
            <h3 className="font-display text-base font-bold text-[var(--ink)]">
              Interest Rate History (Variable Rate Adjustments)
            </h3>
            <p className="text-xs text-[var(--ink-soft)]">
              Add rate changes with effective dates to automatically recalculate
              future amortization projections.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <input
              type="date"
              className="pp-input"
              value={newRateDate}
              onChange={(e) => setNewRateDate(e.target.value)}
            />
            <input
              type="number"
              step="0.01"
              className="pp-input num"
              placeholder="New Rate %"
              value={newRateValue}
              onChange={(e) => setNewRateValue(e.target.value)}
            />
            <input
              type="text"
              className="pp-input"
              placeholder="Notes (optional)"
              value={newRateNotes}
              onChange={(e) => setNewRateNotes(e.target.value)}
            />
            <button
              type="button"
              onClick={handleAddRateChange}
              className="pp-btn pp-btn-primary"
            >
              Add Rate Change
            </button>
          </div>
          {rateHistory.length === 0 ? (
            <p className="text-xs text-[var(--ink-soft)]">
              No rate adjustments recorded. Using base note rate of{' '}
              {loan.interestRateAnnual}%.
            </p>
          ) : (
            <div className="space-y-2">
              {rateHistory.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-[10px] bg-[var(--bg)] px-3.5 py-2 text-xs"
                >
                  <span>
                    Effective{' '}
                    <strong>
                      {formatDisplayDate(r.effectiveDate, settings.dateFormat)}
                    </strong>
                    {r.notes ? ` · ${r.notes}` : ''}
                  </span>
                  <span className="num font-bold text-[var(--primary-strong)]">
                    {r.interestRateAnnual}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
