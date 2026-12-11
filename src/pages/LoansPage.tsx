import { useMemo, useState } from 'react';
import { Plus, CreditCard, Landmark, Trash2 } from 'lucide-react';
import {
  AmortizationSummary,
  HouseholdMember,
  Loan,
  LoanRateHistory,
  PaymentRecord,
  RevolvingAccount,
  UserSettings,
} from '../types/finance';
import {
  ScheduledInstallmentItem,
  deleteRevolvingAccount,
  ensureActiveHousehold,
  recordRevolvingPayment,
  saveRevolvingAccount,
} from '../hooks/useAppData';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthYear,
  toCents,
  todayISO,
} from '../lib/format';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';
import { LoanStatusChip } from '../components/ui/StatusChip';
import { LoanDetailsPage } from './LoanDetailsPage';

interface LoansPageProps {
  loans: Loan[];
  members: HouseholdMember[];
  payments: PaymentRecord[];
  rateHistory: LoanRateHistory[];
  loanSchedules: Map<string, AmortizationSummary>;
  scheduledInstallments: ScheduledInstallmentItem[];
  revolvingAccounts: RevolvingAccount[];
  selectedLoanId: string | null;
  onSelectLoan: (loanId: string | null) => void;
  onAddLoan: () => void;
  onEditLoan: (loan: Loan) => void;
  onRecordPayment: (installment?: ScheduledInstallmentItem) => void;
  onEditPayment: (payment: PaymentRecord) => void;
  onOpenPayoffPlanner: () => void;
  settings: UserSettings;
  isSample: boolean;
}

export function LoansPage({
  loans,
  members,
  payments,
  rateHistory,
  loanSchedules,
  scheduledInstallments,
  revolvingAccounts,
  selectedLoanId,
  onSelectLoan,
  onAddLoan,
  onEditLoan,
  onRecordPayment,
  onEditPayment,
  onOpenPayoffPlanner,
  settings,
  isSample,
}: LoansPageProps) {
  const [tab, setTab] = useState<'installment' | 'revolving'>('installment');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [memberFilter, setMemberFilter] = useState<string>('All');

  // Revolving Account Form State
  const [showAddRevolving, setShowAddRevolving] = useState(false);
  const [revNickname, setRevNickname] = useState('');
  const [revIssuer, setRevIssuer] = useState('');
  const [revType, setRevType] = useState<'Credit Card' | 'Line of Credit'>(
    'Credit Card'
  );
  const [revLimit, setRevLimit] = useState('5000');
  const [revBalance, setRevBalance] = useState('1200');
  const [revApr, setRevApr] = useState('19.99');
  const [revMinPay, setRevMinPay] = useState('45');
  const [revMemberId, setRevMemberId] = useState('');

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const selectedLoan = loans.find((l) => l.id === selectedLoanId);
  if (selectedLoan) {
    const sched = loanSchedules.get(selectedLoan.id);
    if (sched) {
      return (
        <LoanDetailsPage
          loan={selectedLoan}
          member={memberMap.get(selectedLoan.primaryMemberId)}
          schedule={sched}
          payments={payments.filter((p) => p.loanId === selectedLoan.id)}
          rateHistory={rateHistory.filter((r) => r.loanId === selectedLoan.id)}
          nextInstallment={scheduledInstallments.find(
            (i) => i.loan.id === selectedLoan.id
          )}
          settings={settings}
          onBack={() => onSelectLoan(null)}
          onEditLoan={onEditLoan}
          onRecordPayment={onRecordPayment}
          onEditPayment={onEditPayment}
          onOpenPayoffPlanner={onOpenPayoffPlanner}
        />
      );
    }
  }

  const filteredLoans = loans.filter((l) => {
    if (statusFilter !== 'All' && l.status !== statusFilter) return false;
    if (memberFilter !== 'All' && l.primaryMemberId !== memberFilter)
      return false;
    return true;
  });

  const handleSaveRevolving = async () => {
    if (!revNickname.trim() || !revIssuer.trim()) return;
    const householdId = await ensureActiveHousehold(isSample);
    await saveRevolvingAccount({
      id: `rev-${Date.now()}`,
      householdId,
      memberId: revMemberId || members[0]?.id || '',
      isSample,
      nickname: revNickname.trim(),
      issuer: revIssuer.trim(),
      accountType: revType,
      creditLimitCents: toCents(revLimit),
      currentBalanceCents: toCents(revBalance),
      aprAnnual: parseFloat(revApr) || 0,
      minimumPaymentCents: toCents(revMinPay),
      statementClosingDay: 18,
      paymentDueDay: 12,
      autopayEnabled: false,
      status: 'Active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    setRevNickname('');
    setRevIssuer('');
    setShowAddRevolving(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
            My Loans &amp; Credit Accounts
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Manage installment loans separately from revolving credit lines.
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'installment' ? (
            <button
              type="button"
              onClick={onAddLoan}
              className="pp-btn pp-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Add Loan
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddRevolving((v) => !v)}
              className="pp-btn pp-btn-primary"
            >
              <Plus className="h-4 w-4" />
              Add Card / Line
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('installment')}
          className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'installment'
              ? 'bg-[var(--primary-strong)] text-white'
              : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
          }`}
        >
          <Landmark className="h-3.5 w-3.5" />
          Installment Loans ({loans.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('revolving')}
          className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ${
            tab === 'revolving'
              ? 'bg-[var(--primary-strong)] text-white'
              : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)]'
          }`}
        >
          <CreditCard className="h-3.5 w-3.5" />
          Credit Cards &amp; Revolving ({revolvingAccounts.length})
        </button>
      </div>

      {tab === 'installment' ? (
        <>
          {/* Filters */}
          <div className="flex flex-wrap items-center gap-3">
            <select
              className="pp-select w-44"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Paid Off">Paid Off</option>
              <option value="Deferred">Deferred</option>
              <option value="Paused">Paused</option>
              <option value="Archived">Archived</option>
            </select>
            <select
              className="pp-select w-48"
              value={memberFilter}
              onChange={(e) => setMemberFilter(e.target.value)}
            >
              <option value="All">All Household Members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.relationship})
                </option>
              ))}
            </select>
          </div>

          {filteredLoans.length === 0 ? (
            <div className="pp-card p-10 text-center text-sm text-[var(--ink-soft)]">
              No loans match the selected filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredLoans.map((loan) => {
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
                    onClick={() => onSelectLoan(loan.id)}
                    className="pp-entity-card cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                            {loan.name}
                          </h3>
                          <LoanStatusChip status={loan.status} />
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-soft)]">
                          {loan.lender} · {loan.category} ·{' '}
                          {member?.name ?? 'Self'}
                        </p>
                      </div>
                      <span className="pp-chip pp-chip-neutral num">
                        {loan.interestRateAnnual}%
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div>
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Current Balance
                        </div>
                        <div className="font-display text-lg font-bold text-[var(--ink)]">
                          <MoneyDisplay
                            cents={loan.currentBalanceCents}
                            currency={settings.currency}
                          />
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-[var(--ink-soft)]">
                          Monthly Payment
                        </div>
                        <div className="font-display text-lg font-bold text-[var(--primary-strong)]">
                          <MoneyDisplay
                            cents={loan.totalMonthlyPaymentCents}
                            currency={settings.currency}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-[11px] font-semibold text-[var(--ink-soft)]">
                        <span>Principal paid: {pct}%</span>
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

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-[11.5px] text-[var(--ink-soft)]">
                      <span>
                        Next due:{' '}
                        {nextInst
                          ? formatDisplayDate(
                              nextInst.dueDate,
                              settings.dateFormat
                            )
                          : '—'}
                      </span>
                      <span>
                        Payoff:{' '}
                        {loan.status === 'Paid Off'
                          ? 'Paid Off'
                          : sched
                            ? formatMonthYear(sched.payoffDate)
                            : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-4">
          {showAddRevolving && (
            <div className="pp-card space-y-4 p-5">
              <h3 className="font-display text-base font-bold text-[var(--ink)]">
                Add Credit Card or Line of Credit
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  className="pp-input"
                  placeholder="Account Nickname"
                  value={revNickname}
                  onChange={(e) => setRevNickname(e.target.value)}
                />
                <input
                  type="text"
                  className="pp-input"
                  placeholder="Issuer / Bank"
                  value={revIssuer}
                  onChange={(e) => setRevIssuer(e.target.value)}
                />
                <select
                  className="pp-select"
                  value={revType}
                  onChange={(e) =>
                    setRevType(
                      e.target.value as 'Credit Card' | 'Line of Credit'
                    )
                  }
                >
                  <option value="Credit Card">Credit Card</option>
                  <option value="Line of Credit">Line of Credit</option>
                </select>
                <input
                  type="number"
                  className="pp-input num"
                  placeholder="Credit Limit ($)"
                  value={revLimit}
                  onChange={(e) => setRevLimit(e.target.value)}
                />
                <input
                  type="number"
                  className="pp-input num"
                  placeholder="Current Balance ($)"
                  value={revBalance}
                  onChange={(e) => setRevBalance(e.target.value)}
                />
                <input
                  type="number"
                  step="0.01"
                  className="pp-input num"
                  placeholder="APR (%)"
                  value={revApr}
                  onChange={(e) => setRevApr(e.target.value)}
                />
                <input
                  type="number"
                  className="pp-input num"
                  placeholder="Min Payment ($)"
                  value={revMinPay}
                  onChange={(e) => setRevMinPay(e.target.value)}
                />
                <select
                  className="pp-select"
                  value={revMemberId}
                  onChange={(e) => setRevMemberId(e.target.value)}
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSaveRevolving}
                  className="pp-btn pp-btn-primary"
                >
                  Save Account
                </button>
              </div>
            </div>
          )}

          {revolvingAccounts.length === 0 ? (
            <div className="pp-card p-10 text-center text-sm text-[var(--ink-soft)]">
              No credit cards or lines of credit tracked yet. Revolving debt is
              kept separate from installment loan amortization.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {revolvingAccounts.map((acc) => {
                const available = Math.max(
                  0,
                  acc.creditLimitCents - acc.currentBalanceCents
                );
                const util =
                  acc.creditLimitCents > 0
                    ? Math.round(
                        (acc.currentBalanceCents / acc.creditLimitCents) * 100
                      )
                    : 0;
                return (
                  <div key={acc.id} className="pp-entity-card space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                          {acc.nickname}
                        </h3>
                        <p className="text-xs text-[var(--ink-soft)]">
                          {acc.issuer} · {acc.accountType} · {acc.aprAnnual}%
                          APR
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteRevolvingAccount(acc.id)}
                        className="rounded-full p-1.5 text-[var(--ink-soft)] hover:text-[var(--danger)]"
                        aria-label="Delete revolving account"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <div className="text-[var(--ink-soft)]">Balance</div>
                        <div className="font-display text-base font-bold text-[var(--ink)]">
                          {formatCurrency(
                            acc.currentBalanceCents,
                            settings.currency
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-[var(--ink-soft)]">Available</div>
                        <div className="font-display text-base font-bold text-[var(--success)]">
                          {formatCurrency(available, settings.currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[var(--ink-soft)]">
                          Min Payment
                        </div>
                        <div className="font-display text-base font-bold text-[var(--primary-strong)]">
                          {formatCurrency(
                            acc.minimumPaymentCents,
                            settings.currency
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[11px] font-semibold text-[var(--ink-soft)]">
                        <span>Credit Utilization: {util}%</span>
                        <span>
                          Limit:{' '}
                          {formatCurrency(
                            acc.creditLimitCents,
                            settings.currency,
                            false
                          )}
                        </span>
                      </div>
                      <div className="pp-progress-track">
                        <div
                          className="pp-progress-fill"
                          style={{
                            width: `${Math.min(100, util)}%`,
                            backgroundColor:
                              util > 30 ? 'var(--warning)' : 'var(--primary-strong)',
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5">
                      <span className="text-[11px] text-[var(--ink-soft)]">
                        Due on day {acc.paymentDueDay} · Closes day{' '}
                        {acc.statementClosingDay}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          recordRevolvingPayment({
                            accountId: acc.id,
                            householdId: acc.householdId,
                            isSample,
                            paymentDate: todayISO(),
                            amountPaidCents: Math.min(
                              acc.currentBalanceCents,
                              acc.minimumPaymentCents
                            ),
                            notes: 'Minimum payment logged',
                          })
                        }
                        className="pp-btn pp-btn-outline pp-btn-sm"
                      >
                        Pay Min (
                        {formatCurrency(
                          Math.min(
                            acc.currentBalanceCents,
                            acc.minimumPaymentCents
                          ),
                          settings.currency
                        )}
                        )
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
