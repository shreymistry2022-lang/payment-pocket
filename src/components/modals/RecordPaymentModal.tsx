import { useEffect, useState } from 'react';
import { X, Check } from 'lucide-react';
import {
  ExtraAllocationMode,
  HouseholdMember,
  Loan,
  PaymentRecord,
  PaymentStatus,
} from '../../types/finance';
import { ScheduledInstallmentItem, recordPayment } from '../../hooks/useAppData';
import { formatCurrency, fromCents, toCents, todayISO } from '../../lib/format';
import { getNextUpcomingDueDate } from '../../lib/finance/amortization';

interface RecordPaymentModalProps {
  open: boolean;
  onClose: () => void;
  loans: Loan[];
  members: HouseholdMember[];
  preselectedLoanId?: string;
  preselectedInstallment?: ScheduledInstallmentItem;
  editingPayment?: PaymentRecord;
  isSample: boolean;
  currency: string;
}

export function RecordPaymentModal({
  open,
  onClose,
  loans,
  members,
  preselectedLoanId,
  preselectedInstallment,
  editingPayment,
  isSample,
  currency,
}: RecordPaymentModalProps) {
  const activeLoans = loans.filter(
    (l) => l.status !== 'Archived' && (l.currentBalanceCents > 0 || editingPayment)
  );

  const [loanId, setLoanId] = useState('');
  const [paymentMode, setPaymentMode] = useState<
    'full' | 'partial' | 'extra_only' | 'skipped'
  >('full');
  const [scheduledDueDate, setScheduledDueDate] = useState(todayISO());
  const [actualPaymentDate, setActualPaymentDate] = useState(todayISO());
  const [amountPaid, setAmountPaid] = useState('');
  const [principalPaid, setPrincipalPaid] = useState('');
  const [interestPaid, setInterestPaid] = useState('');
  const [extraPrincipal, setExtraPrincipal] = useState('0');
  const [escrowPaid, setEscrowPaid] = useState('0');
  const [feesPaid, setFeesPaid] = useState('0');
  const [allocationMode, setAllocationMode] =
    useState<ExtraAllocationMode>('principal_only');
  const [paidByMemberId, setPaidByMemberId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingPayment) {
      setLoanId(editingPayment.loanId);
      setScheduledDueDate(editingPayment.scheduledDueDate);
      setActualPaymentDate(editingPayment.actualPaymentDate);
      setAmountPaid(String(fromCents(editingPayment.amountPaidCents)));
      setPrincipalPaid(String(fromCents(editingPayment.principalPaidCents)));
      setInterestPaid(String(fromCents(editingPayment.interestPaidCents)));
      setExtraPrincipal(String(fromCents(editingPayment.extraPrincipalCents)));
      setEscrowPaid(String(fromCents(editingPayment.escrowPaidCents)));
      setFeesPaid(String(fromCents(editingPayment.feesPaidCents)));
      setAllocationMode(editingPayment.allocationMode);
      setPaidByMemberId(editingPayment.paidByMemberId ?? '');
      setPaymentMethod(editingPayment.paymentMethod ?? '');
      setNotes(editingPayment.notes ?? '');
      setPaymentMode(
        editingPayment.status === 'Partially Paid'
          ? 'partial'
          : editingPayment.status === 'Skipped'
            ? 'skipped'
            : 'full'
      );
      return;
    }

    if (preselectedInstallment) {
      const l = preselectedInstallment.loan;
      setLoanId(l.id);
      setPaymentMode('full');
      setScheduledDueDate(preselectedInstallment.dueDate);
      setActualPaymentDate(todayISO());
      setAmountPaid(String(fromCents(preselectedInstallment.amountDueCents)));
      setPrincipalPaid(
        String(fromCents(preselectedInstallment.principalDueCents))
      );
      setInterestPaid(
        String(fromCents(preselectedInstallment.interestDueCents))
      );
      setExtraPrincipal('0');
      setEscrowPaid(String(fromCents(l.escrowCents)));
      setFeesPaid(String(fromCents(l.otherFeesCents)));
      setAllocationMode('principal_only');
      setPaidByMemberId(l.primaryMemberId);
      setPaymentMethod(l.paymentMethod ?? '');
      setNotes('');
      return;
    }

    const initialLoan =
      activeLoans.find((l) => l.id === preselectedLoanId) ?? activeLoans[0];
    if (initialLoan) {
      populateFromLoan(initialLoan);
    }
  }, [open, preselectedLoanId, preselectedInstallment, editingPayment]);

  const populateFromLoan = (loan: Loan) => {
    setLoanId(loan.id);
    const nextDue = getNextUpcomingDueDate(loan);
    setScheduledDueDate(nextDue);
    setActualPaymentDate(todayISO());
    const monthlyRate = loan.interestRateAnnual / 100 / 12;
    const estInterest = Math.round(loan.currentBalanceCents * monthlyRate);
    const estPrincipal = Math.min(
      loan.currentBalanceCents,
      Math.max(0, loan.scheduledMonthlyPICents - estInterest)
    );
    setPrincipalPaid(String(fromCents(estPrincipal)));
    setInterestPaid(String(fromCents(estInterest)));
    setEscrowPaid(String(fromCents(loan.escrowCents)));
    setFeesPaid(String(fromCents(loan.otherFeesCents)));
    setExtraPrincipal('0');
    setAmountPaid(String(fromCents(loan.totalMonthlyPaymentCents)));
    setPaidByMemberId(loan.primaryMemberId);
    setPaymentMethod(loan.paymentMethod ?? '');
    setPaymentMode('full');
  };

  if (!open) return null;

  const selectedLoan = loans.find((l) => l.id === loanId);

  const handleModeChange = (mode: typeof paymentMode) => {
    setPaymentMode(mode);
    if (!selectedLoan) return;
    if (mode === 'skipped') {
      setAmountPaid('0');
      setPrincipalPaid('0');
      setInterestPaid('0');
      setExtraPrincipal('0');
      setEscrowPaid('0');
      setFeesPaid('0');
    } else if (mode === 'extra_only') {
      setPrincipalPaid('0');
      setInterestPaid('0');
      setEscrowPaid('0');
      setFeesPaid('0');
      setExtraPrincipal('200');
      setAmountPaid('200');
    } else if (mode === 'full') {
      populateFromLoan(selectedLoan);
    }
  };

  const handleSave = async () => {
    if (!selectedLoan) {
      setError('Please select a loan.');
      return;
    }

    const amtCents = toCents(amountPaid);
    const prinCents = toCents(principalPaid);
    const intCents = toCents(interestPaid);
    const extraCents = toCents(extraPrincipal);
    const escCents = toCents(escrowPaid);
    const feeCents = toCents(feesPaid);

    if (paymentMode !== 'skipped' && amtCents <= 0 && extraCents <= 0) {
      setError('Payment amount must be greater than $0.');
      return;
    }

    let status: PaymentStatus = 'Paid';
    if (paymentMode === 'skipped') status = 'Skipped';
    else if (paymentMode === 'partial') status = 'Partially Paid';
    else if (extraCents > 0 && allocationMode === 'future_installment') {
      status = 'Paid Ahead';
    }

    try {
      await recordPayment({
        id: editingPayment?.id,
        loanId: selectedLoan.id,
        householdId: selectedLoan.householdId,
        isSample,
        schedulePeriodIndex:
          preselectedInstallment?.period ?? editingPayment?.schedulePeriodIndex,
        scheduledDueDate,
        actualPaymentDate,
        amountDueCents:
          preselectedInstallment?.amountDueCents ??
          selectedLoan.totalMonthlyPaymentCents,
        amountPaidCents: amtCents,
        principalPaidCents: prinCents,
        interestPaidCents: intCents,
        extraPrincipalCents: extraCents,
        escrowPaidCents: escCents,
        feesPaidCents: feeCents,
        remainingBalanceAfterCents: selectedLoan.currentBalanceCents,
        paidByMemberId: paidByMemberId || selectedLoan.primaryMemberId,
        allocationMode,
        paymentMethod: paymentMethod.trim() || undefined,
        notes: notes.trim() || undefined,
        status,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to record payment.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Record Payment"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[540px] flex-col overflow-hidden rounded-[24px] border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--ink)]">
              {editingPayment ? 'Edit Payment Record' : 'Record a Payment'}
            </h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Updates your actual payment log and remaining principal balance.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-[var(--ink-soft)] hover:bg-[var(--surface-alt)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {error && (
            <div className="rounded-[10px] bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger)]">
              {error}
            </div>
          )}

          {activeLoans.length === 0 ? (
            <div className="rounded-[16px] bg-[var(--bg)] p-5 text-center text-sm text-[var(--ink-soft)]">
              No active loans available. Add a loan first to record payments.
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Select Loan
                </label>
                <select
                  className="pp-select"
                  value={loanId}
                  disabled={Boolean(editingPayment)}
                  onChange={(e) => {
                    const found = loans.find((l) => l.id === e.target.value);
                    if (found) populateFromLoan(found);
                  }}
                >
                  {activeLoans.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} — {l.lender} (Bal:{' '}
                      {formatCurrency(l.currentBalanceCents, currency)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Payment Type Pills */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--ink)]">
                  Payment Type
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    { id: 'full' as const, label: 'Full Payment' },
                    { id: 'partial' as const, label: 'Partial' },
                    { id: 'extra_only' as const, label: 'Extra Principal' },
                    { id: 'skipped' as const, label: 'Missed / Skip' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleModeChange(m.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        paymentMode === m.id
                          ? 'bg-[var(--primary-strong)] text-white'
                          : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Scheduled Due Date
                  </label>
                  <input
                    type="date"
                    className="pp-input"
                    value={scheduledDueDate}
                    onChange={(e) => setScheduledDueDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Actual Payment Date
                  </label>
                  <input
                    type="date"
                    className="pp-input"
                    value={actualPaymentDate}
                    onChange={(e) => setActualPaymentDate(e.target.value)}
                  />
                </div>
              </div>

              {paymentMode !== 'skipped' && (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Total Paid ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="pp-input num font-bold"
                        value={amountPaid}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAmountPaid(val);
                          const totalCents = toCents(val);
                          if (paymentMode === 'extra_only') {
                            setExtraPrincipal(val);
                          } else {
                            const baseCents =
                              toCents(principalPaid) +
                              toCents(interestPaid) +
                              toCents(escrowPaid) +
                              toCents(feesPaid);
                            if (totalCents >= baseCents) {
                              setExtraPrincipal(
                                String(fromCents(totalCents - baseCents))
                              );
                            } else {
                              setExtraPrincipal('0');
                            }
                          }
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Principal ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="pp-input num"
                        value={principalPaid}
                        onChange={(e) => setPrincipalPaid(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Interest ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="pp-input num"
                        value={interestPaid}
                        onChange={(e) => setInterestPaid(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Extra Principal ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="pp-input num"
                        value={extraPrincipal}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExtraPrincipal(val);
                          const extraCents = toCents(val);
                          if (paymentMode === 'extra_only') {
                            setAmountPaid(val);
                          } else {
                            const newTotalCents =
                              toCents(principalPaid) +
                              toCents(interestPaid) +
                              toCents(escrowPaid) +
                              toCents(feesPaid) +
                              extraCents;
                            setAmountPaid(String(fromCents(newTotalCents)));
                          }
                        }}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Escrow ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="pp-input num"
                        value={escrowPaid}
                        onChange={(e) => setEscrowPaid(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Fees ($)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="pp-input num"
                        value={feesPaid}
                        onChange={(e) => setFeesPaid(e.target.value)}
                      />
                    </div>
                  </div>

                  {selectedLoan && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[var(--bg)] px-3.5 py-2.5 text-xs">
                      <span className="text-[var(--ink-soft)]">
                        Current Balance:{' '}
                        <strong className="num text-[var(--ink)]">
                          {formatCurrency(selectedLoan.currentBalanceCents, currency)}
                        </strong>
                      </span>
                      <span className="text-[var(--ink-soft)]">
                        Balance After Payment:{' '}
                        <strong className="num text-[var(--primary-strong)]">
                          {formatCurrency(
                            Math.max(
                              0,
                              selectedLoan.currentBalanceCents -
                                (toCents(principalPaid) + toCents(extraPrincipal))
                            ),
                            currency
                          )}
                        </strong>
                      </span>
                    </div>
                  )}

                  {toCents(extraPrincipal) > 0 && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Extra Payment Allocation
                      </label>
                      <select
                        className="pp-select"
                        value={allocationMode}
                        onChange={(e) =>
                          setAllocationMode(e.target.value as ExtraAllocationMode)
                        }
                      >
                        <option value="principal_only">
                          Apply extra directly to principal
                        </option>
                        <option value="standard_lender">
                          Apply per lender&apos;s standard allocation
                        </option>
                        <option value="future_installment">
                          Credit toward a future installment (Paid Ahead)
                        </option>
                        <option value="manual">
                          Manually entered allocation
                        </option>
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Paid By (Actual Payer)
                      </label>
                      <select
                        className="pp-select"
                        value={paidByMemberId}
                        onChange={(e) => setPaidByMemberId(e.target.value)}
                      >
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.relationship})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                        Payment Method
                      </label>
                      <input
                        type="text"
                        className="pp-input"
                        placeholder="e.g., Checking ••4821"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  className="pp-input"
                  placeholder="Confirmation # or note"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] px-6 py-4">
          <button type="button" onClick={onClose} className="pp-btn pp-btn-ghost">
            Cancel
          </button>
          {activeLoans.length > 0 && (
            <button
              type="button"
              onClick={handleSave}
              className="pp-btn pp-btn-primary"
            >
              <Check className="h-4 w-4" />
              {editingPayment ? 'Save Payment' : 'Record Payment'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
