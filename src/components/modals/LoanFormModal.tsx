import { useEffect, useState } from 'react';
import { X, Calculator, ChevronRight, ChevronLeft, Check } from 'lucide-react';
import {
  CalculationMethod,
  HouseholdMember,
  InterestType,
  Loan,
  LoanStatus,
  PREDEFINED_LOAN_CATEGORIES,
  PaymentFrequency,
} from '../../types/finance';
import {
  calculatePeriodicPaymentCents,
  getPeriodsPerYear,
  getTotalTermMonths,
} from '../../lib/finance/amortization';
import { formatCurrency, fromCents, toCents, todayISO } from '../../lib/format';
import { ensureActiveHousehold, saveLoan, saveMember } from '../../hooks/useAppData';

interface LoanFormModalProps {
  open: boolean;
  onClose: () => void;
  existingLoan?: Loan;
  members: HouseholdMember[];
  customCategories: string[];
  onAddCustomCategory?: (cat: string) => void;
  isSample: boolean;
  currency: string;
}

const DUE_DAY_PRESETS = [1, 5, 10, 15, 20, 25, 28, 30, 31];

export function LoanFormModal({
  open,
  onClose,
  existingLoan,
  members,
  customCategories,
  onAddCustomCategory,
  isSample,
  currency,
}: LoanFormModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState('');

  // Step 1
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('Auto Loan');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [lender, setLender] = useState('');
  const [servicer, setServicer] = useState('');
  const [primaryMemberId, setPrimaryMemberId] = useState('');
  const [accountRef, setAccountRef] = useState('');
  const [lastFourDigits, setLastFourDigits] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<LoanStatus>('Active');

  // Step 2
  const [originalPrincipal, setOriginalPrincipal] = useState('25000');
  const [currentBalance, setCurrentBalance] = useState('25000');
  const [interestRate, setInterestRate] = useState('6.5');
  const [aprAnnual, setAprAnnual] = useState('');
  const [interestType, setInterestType] = useState<InterestType>('Fixed');
  const [calculationMethod, setCalculationMethod] =
    useState<CalculationMethod>('standard_monthly');
  const [dayCountConvention, setDayCountConvention] = useState<365 | 360>(365);
  const [termCount, setTermCount] = useState('60');
  const [termUnit, setTermUnit] = useState<'months' | 'years'>('months');
  const [originationDate, setOriginationDate] = useState(todayISO());
  const [firstPaymentDueDate, setFirstPaymentDueDate] = useState(todayISO());
  const [isPaymentOverridden, setIsPaymentOverridden] = useState(false);
  const [scheduledPIOverride, setScheduledPIOverride] = useState('');

  // Step 3
  const [propertyTax, setPropertyTax] = useState('0');
  const [homeownersInsurance, setHomeownersInsurance] = useState('0');
  const [mortgageInsurance, setMortgageInsurance] = useState('0');
  const [otherFees, setOtherFees] = useState('0');
  const [escrowExtra, setEscrowExtra] = useState('0');
  const [paymentFrequency, setPaymentFrequency] =
    useState<PaymentFrequency>('monthly');
  const [paymentDueDay, setPaymentDueDay] = useState<number>(1);
  const [autopayEnabled, setAutopayEnabled] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('');

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setError('');
    if (existingLoan) {
      setName(existingLoan.name);
      setCategory(existingLoan.category);
      setLender(existingLoan.lender);
      setServicer(existingLoan.servicer ?? '');
      setPrimaryMemberId(existingLoan.primaryMemberId);
      setAccountRef(existingLoan.accountRef ?? '');
      setLastFourDigits(existingLoan.lastFourDigits ?? '');
      setDescription(existingLoan.description ?? '');
      setNotes(existingLoan.notes ?? '');
      setStatus(existingLoan.status);

      setOriginalPrincipal(String(fromCents(existingLoan.originalPrincipalCents)));
      setCurrentBalance(String(fromCents(existingLoan.currentBalanceCents)));
      setInterestRate(String(existingLoan.interestRateAnnual));
      setAprAnnual(
        existingLoan.aprAnnual !== undefined ? String(existingLoan.aprAnnual) : ''
      );
      setInterestType(existingLoan.interestType);
      setCalculationMethod(existingLoan.calculationMethod);
      setDayCountConvention(existingLoan.dayCountConvention ?? 365);
      setTermCount(String(existingLoan.termCount));
      setTermUnit(existingLoan.termUnit);
      setOriginationDate(existingLoan.originationDate);
      setFirstPaymentDueDate(existingLoan.firstPaymentDueDate);
      setIsPaymentOverridden(existingLoan.isPaymentOverridden);
      setScheduledPIOverride(
        String(fromCents(existingLoan.scheduledMonthlyPICents))
      );

      setPropertyTax(String(fromCents(existingLoan.propertyTaxCents)));
      setHomeownersInsurance(
        String(fromCents(existingLoan.homeownersInsuranceCents))
      );
      setMortgageInsurance(String(fromCents(existingLoan.mortgageInsuranceCents)));
      setOtherFees(String(fromCents(existingLoan.otherFeesCents)));
      setEscrowExtra(
        String(
          fromCents(
            Math.max(
              0,
              existingLoan.escrowCents -
                existingLoan.propertyTaxCents -
                existingLoan.homeownersInsuranceCents -
                existingLoan.mortgageInsuranceCents
            )
          )
        )
      );
      setPaymentFrequency(existingLoan.paymentFrequency);
      setPaymentDueDay(existingLoan.paymentDueDay);
      setAutopayEnabled(existingLoan.autopayEnabled);
      setPaymentMethod(existingLoan.paymentMethod ?? '');
    } else {
      setName('');
      setCategory('Auto Loan');
      setLender('');
      setServicer('');
      setPrimaryMemberId(members[0]?.id ?? '');
      setAccountRef('');
      setLastFourDigits('');
      setDescription('');
      setNotes('');
      setStatus('Active');

      setOriginalPrincipal('25000');
      setCurrentBalance('25000');
      setInterestRate('6.5');
      setAprAnnual('');
      setInterestType('Fixed');
      setCalculationMethod('standard_monthly');
      setDayCountConvention(365);
      setTermCount('60');
      setTermUnit('months');
      const today = todayISO();
      setOriginationDate(today);
      setFirstPaymentDueDate(today);
      setIsPaymentOverridden(false);
      setScheduledPIOverride('');

      setPropertyTax('0');
      setHomeownersInsurance('0');
      setMortgageInsurance('0');
      setOtherFees('0');
      setEscrowExtra('0');
      setPaymentFrequency('monthly');
      setPaymentDueDay(parseInt(today.split('-')[2], 10) || 1);
      setAutopayEnabled(false);
      setPaymentMethod('');
    }
  }, [open, existingLoan, members]);

  if (!open) return null;

  const origCents = toCents(originalPrincipal);
  const currBalCents = toCents(currentBalance);
  const rateNum = parseFloat(interestRate) || 0;
  const termNum = parseInt(termCount, 10) || 1;
  const totalMonths = getTotalTermMonths(termNum, termUnit);
  const periodsPerYear = getPeriodsPerYear(paymentFrequency);
  const totalPeriods =
    paymentFrequency === 'monthly'
      ? totalMonths
      : Math.max(1, Math.round((totalMonths / 12) * periodsPerYear));

  const calculatedPICents = calculatePeriodicPaymentCents(
    origCents,
    rateNum,
    totalPeriods,
    paymentFrequency
  );

  const scheduledPICents = isPaymentOverridden
    ? toCents(scheduledPIOverride || '0')
    : calculatedPICents;

  const taxCents = toCents(propertyTax);
  const hoiCents = toCents(homeownersInsurance);
  const pmiCents = toCents(mortgageInsurance);
  const feesCents = toCents(otherFees);
  const extraEscrowCents = toCents(escrowExtra);
  const escrowCents = taxCents + hoiCents + pmiCents + extraEscrowCents;
  const totalPaymentCents = scheduledPICents + escrowCents + feesCents;

  const allCategories = Array.from(
    new Set([...PREDEFINED_LOAN_CATEGORIES, ...customCategories])
  );

  const handleSave = async () => {
    if (!name.trim()) {
      setError('Please enter a loan name.');
      setStep(1);
      return;
    }
    if (!lender.trim()) {
      setError('Please enter a lender or bank name.');
      setStep(1);
      return;
    }
    if (origCents <= 0) {
      setError('Original loan amount must be greater than $0.');
      setStep(2);
      return;
    }

    const householdId = await ensureActiveHousehold(isSample);
    let memberId = primaryMemberId;
    if (!memberId) {
      const selfId = `member-${Date.now()}`;
      await saveMember({
        id: selfId,
        householdId,
        name: 'Self',
        relationship: 'Self',
        initials: 'ME',
        avatarColor: '#1e7e68',
        isActive: true,
        isSample,
        createdAt: new Date().toISOString(),
      });
      memberId = selfId;
    }

    const finalCategory =
      category === '__custom__' && customCategoryInput.trim()
        ? customCategoryInput.trim()
        : category;

    if (
      category === '__custom__' &&
      customCategoryInput.trim() &&
      onAddCustomCategory
    ) {
      onAddCustomCategory(customCategoryInput.trim());
    }

    const loanData: Loan = {
      id: existingLoan?.id ?? `loan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      householdId,
      isSample,
      name: name.trim(),
      category: finalCategory,
      lender: lender.trim(),
      servicer: servicer.trim() || undefined,
      primaryMemberId: memberId,
      responsibilityShares: existingLoan?.responsibilityShares,
      description: description.trim() || undefined,
      accountRef: accountRef.trim() || undefined,
      lastFourDigits: lastFourDigits.trim().slice(0, 4) || undefined,
      notes: notes.trim() || undefined,
      originalPrincipalCents: origCents,
      currentBalanceCents: Math.max(0, currBalCents),
      interestRateAnnual: Math.max(0, rateNum),
      aprAnnual: aprAnnual.trim() ? parseFloat(aprAnnual) : undefined,
      interestType,
      calculationMethod,
      dayCountConvention:
        calculationMethod === 'daily_simple' ? dayCountConvention : undefined,
      termCount: termNum,
      termUnit,
      originationDate,
      startDate: originationDate,
      firstPaymentDueDate,
      calculatedMonthlyPICents: calculatedPICents,
      scheduledMonthlyPICents: scheduledPICents,
      isPaymentOverridden,
      propertyTaxCents: taxCents,
      homeownersInsuranceCents: hoiCents,
      mortgageInsuranceCents: pmiCents,
      otherFeesCents: feesCents,
      escrowCents,
      totalMonthlyPaymentCents: totalPaymentCents,
      paymentFrequency,
      paymentDueDay: Math.min(31, Math.max(1, paymentDueDay)),
      autopayEnabled,
      paymentMethod: paymentMethod.trim() || undefined,
      status,
      createdAt: existingLoan?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await saveLoan(loanData);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={existingLoan ? 'Edit Loan' : 'Add a Loan'}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[24px] border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-[var(--ink)]">
              {existingLoan ? 'Edit Loan' : 'Add a New Loan'}
            </h2>
            <p className="text-xs text-[var(--ink-soft)]">
              Step {step} of 3 —{' '}
              {step === 1
                ? 'Basic Information'
                : step === 2
                  ? 'Loan Terms & Rate'
                  : 'Payment & Escrow'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-full p-2 text-[var(--ink-soft)] hover:bg-[var(--surface-alt)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stepper Pills */}
        <div className="flex gap-2 border-b border-[var(--line)] bg-[var(--bg)]/50 px-6 py-2.5">
          {[
            { n: 1 as const, label: '1. Basics' },
            { n: 2 as const, label: '2. Financial Terms' },
            { n: 3 as const, label: '3. Schedule & Escrow' },
          ].map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => setStep(s.n)}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                step === s.n
                  ? 'bg-[var(--primary-strong)] text-white'
                  : 'bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 rounded-[10px] bg-[var(--danger-bg)] px-3.5 py-2.5 text-xs font-semibold text-[var(--danger)]">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Loan Name / Nickname *
                </label>
                <input
                  type="text"
                  className="pp-input"
                  placeholder="e.g., Home Mortgage, Honda Civic Auto Loan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Loan Type *
                </label>
                <select
                  className="pp-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {allCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__custom__">+ Custom Category...</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Borrower / Household Member
                </label>
                <select
                  className="pp-select"
                  value={primaryMemberId}
                  onChange={(e) => setPrimaryMemberId(e.target.value)}
                >
                  {members.length === 0 && (
                    <option value="">Self (Auto-create)</option>
                  )}
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.relationship})
                    </option>
                  ))}
                </select>
              </div>

              {category === '__custom__' && (
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Custom Category Name *
                  </label>
                  <input
                    type="text"
                    className="pp-input"
                    placeholder="e.g., Solar Panel Loan"
                    value={customCategoryInput}
                    onChange={(e) => setCustomCategoryInput(e.target.value)}
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Lender / Bank Name *
                </label>
                <input
                  type="text"
                  className="pp-input"
                  placeholder="e.g., Chase, Ally Auto, SoFi"
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Loan Servicer (optional)
                </label>
                <input
                  type="text"
                  className="pp-input"
                  placeholder="If different from lender"
                  value={servicer}
                  onChange={(e) => setServicer(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Loan Status
                </label>
                <select
                  className="pp-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LoanStatus)}
                >
                  <option value="Active">Active</option>
                  <option value="Upcoming">Upcoming</option>
                  <option value="Deferred">Deferred</option>
                  <option value="Paused">Paused</option>
                  <option value="Paid Off">Paid Off</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Account Last 4 Digits (optional)
                </label>
                <input
                  type="text"
                  maxLength={4}
                  className="pp-input"
                  placeholder="e.g., 4821"
                  value={lastFourDigits}
                  onChange={(e) => setLastFourDigits(e.target.value.replace(/\D/g, ''))}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Notes (optional)
                </label>
                <textarea
                  rows={2}
                  className="pp-textarea"
                  placeholder="Any helpful reminders or terms (never enter SSNs or passwords)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Original Loan Amount ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    value={originalPrincipal}
                    onChange={(e) => {
                      setOriginalPrincipal(e.target.value);
                      if (!existingLoan) setCurrentBalance(e.target.value);
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Current Outstanding Principal ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    value={currentBalance}
                    onChange={(e) => setCurrentBalance(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Note Interest Rate (% per year) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    APR % (optional disclosure)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    placeholder="Kept separate from note rate"
                    value={aprAnnual}
                    onChange={(e) => setAprAnnual(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Loan Term *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="1"
                      className="pp-input num"
                      value={termCount}
                      onChange={(e) => setTermCount(e.target.value)}
                    />
                    <select
                      className="pp-select w-32"
                      value={termUnit}
                      onChange={(e) =>
                        setTermUnit(e.target.value as 'months' | 'years')
                      }
                    >
                      <option value="months">Months</option>
                      <option value="years">Years</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Interest Type & Method
                  </label>
                  <div className="flex gap-2">
                    <select
                      className="pp-select"
                      value={interestType}
                      onChange={(e) =>
                        setInterestType(e.target.value as InterestType)
                      }
                    >
                      <option value="Fixed">Fixed Rate</option>
                      <option value="Variable">Variable Rate</option>
                    </select>
                    <select
                      className="pp-select"
                      value={calculationMethod}
                      onChange={(e) =>
                        setCalculationMethod(e.target.value as CalculationMethod)
                      }
                    >
                      <option value="standard_monthly">Standard Monthly</option>
                      <option value="daily_simple">Daily Simple Interest</option>
                      <option value="precomputed">Precomputed Interest</option>
                      <option value="manual">Manual Schedule</option>
                    </select>
                  </div>
                </div>

                {calculationMethod === 'daily_simple' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                      Day-Count Convention
                    </label>
                    <select
                      className="pp-select"
                      value={dayCountConvention}
                      onChange={(e) =>
                        setDayCountConvention(Number(e.target.value) as 365 | 360)
                      }
                    >
                      <option value={365}>Actual / 365</option>
                      <option value={360}>Actual / 360</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Loan Origination Date
                  </label>
                  <input
                    type="date"
                    className="pp-input"
                    value={originationDate}
                    onChange={(e) => setOriginationDate(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    First Payment Due Date
                  </label>
                  <input
                    type="date"
                    className="pp-input"
                    value={firstPaymentDueDate}
                    onChange={(e) => setFirstPaymentDueDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Live Calculated P&I Banner */}
              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--bg)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calculator className="h-4 w-4 text-[var(--primary-strong)]" />
                    <span className="text-xs font-bold text-[var(--ink)]">
                      Estimated Principal &amp; Interest ({paymentFrequency}):
                    </span>
                  </div>
                  <span className="font-display text-lg font-bold text-[var(--primary-strong)] num">
                    {formatCurrency(calculatedPICents, currency)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={isPaymentOverridden}
                      onChange={(e) => {
                        setIsPaymentOverridden(e.target.checked);
                        if (e.target.checked && !scheduledPIOverride) {
                          setScheduledPIOverride(
                            String(fromCents(calculatedPICents))
                          );
                        }
                      }}
                    />
                    Override with lender&apos;s exact quoted P&amp;I payment
                  </label>
                  {isPaymentOverridden && (
                    <input
                      type="number"
                      step="0.01"
                      className="pp-input num w-36"
                      value={scheduledPIOverride}
                      onChange={(e) => setScheduledPIOverride(e.target.value)}
                    />
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Payment Frequency
                  </label>
                  <select
                    className="pp-select"
                    value={paymentFrequency}
                    onChange={(e) =>
                      setPaymentFrequency(e.target.value as PaymentFrequency)
                    }
                  >
                    <option value="monthly">Monthly (Default)</option>
                    <option value="biweekly">Biweekly</option>
                    <option value="weekly">Weekly</option>
                    <option value="quarterly">Quarterly</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Payment Due Day of Month
                  </label>
                  <div className="flex gap-2">
                    <select
                      className="pp-select"
                      value={
                        DUE_DAY_PRESETS.includes(paymentDueDay)
                          ? paymentDueDay
                          : 'custom'
                      }
                      onChange={(e) => {
                        if (e.target.value !== 'custom') {
                          setPaymentDueDay(Number(e.target.value));
                        }
                      }}
                    >
                      {DUE_DAY_PRESETS.map((d) => (
                        <option key={d} value={d}>
                          {d === 1
                            ? '1st of every month'
                            : d === 28
                              ? '28th'
                              : d === 30
                                ? '30th (short months clamped)'
                                : d === 31
                                  ? '31st (end of month)'
                                  : `${d}th`}
                        </option>
                      ))}
                      <option value="custom">Custom day (1–31)</option>
                    </select>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      className="pp-input num w-20"
                      value={paymentDueDay}
                      onChange={(e) =>
                        setPaymentDueDay(
                          Math.min(31, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Property Tax ($/mo, optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    value={propertyTax}
                    onChange={(e) => setPropertyTax(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Homeowners Insurance ($/mo, optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    value={homeownersInsurance}
                    onChange={(e) => setHomeownersInsurance(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Mortgage Insurance / PMI ($/mo, optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    value={mortgageInsurance}
                    onChange={(e) => setMortgageInsurance(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Other Fees ($/mo, optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="pp-input num"
                    value={otherFees}
                    onChange={(e) => setOtherFees(e.target.value)}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                    Payment Method (informational)
                  </label>
                  <input
                    type="text"
                    className="pp-input"
                    placeholder="e.g., Checking ••4821"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink)]">
                    <input
                      type="checkbox"
                      checked={autopayEnabled}
                      onChange={(e) => setAutopayEnabled(e.target.checked)}
                    />
                    Autopay Enabled
                  </label>
                </div>
              </div>

              <div className="rounded-[16px] border border-[var(--line)] bg-[var(--bg)] p-4">
                <div className="flex items-center justify-between text-xs text-[var(--ink-soft)]">
                  <span>Scheduled Principal &amp; Interest</span>
                  <span className="num font-semibold text-[var(--ink)]">
                    {formatCurrency(scheduledPICents, currency)}
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-[var(--ink-soft)]">
                  <span>Escrow &amp; Fees (not applied to principal)</span>
                  <span className="num font-semibold text-[var(--ink)]">
                    {formatCurrency(escrowCents + feesCents, currency)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-[var(--line)] pt-2">
                  <span className="text-sm font-bold text-[var(--ink)]">
                    Total Scheduled Payment
                  </span>
                  <span className="font-display text-xl font-bold text-[var(--primary-strong)] num">
                    {formatCurrency(totalPaymentCents, currency)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--line)] px-6 py-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="pp-btn pp-btn-outline"
            >
              <ChevronLeft className="h-4 w-4" />
              Back
            </button>
          ) : (
            <button type="button" onClick={onClose} className="pp-btn pp-btn-ghost">
              Cancel
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="pp-btn pp-btn-primary"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              className="pp-btn pp-btn-primary"
            >
              <Check className="h-4 w-4" />
              {existingLoan ? 'Save Changes' : 'Create Loan'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
