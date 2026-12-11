import { useMemo, useState } from 'react';
import { Calculator, Plus, RotateCcw } from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import {
  CalculationMethod,
  Loan,
  PaymentFrequency,
  UserSettings,
} from '../types/finance';
import {
  calculatePeriodicPaymentCents,
  compareExtraPaymentScenarios,
  generateAmortizationSchedule,
  getPeriodsPerYear,
  getTotalTermMonths,
} from '../lib/finance/amortization';
import { formatCurrency, formatMonthYear, toCents, todayISO } from '../lib/format';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';

interface CalculatorPageProps {
  settings: UserSettings;
  onAddLoanFromCalc: () => void;
}

export function CalculatorPage({
  settings,
  onAddLoanFromCalc,
}: CalculatorPageProps) {
  const [principalStr, setPrincipalStr] = useState('25000');
  const [rateStr, setRateStr] = useState('6.5');
  const [termStr, setTermStr] = useState('60');
  const [termUnit, setTermUnit] = useState<'months' | 'years'>('months');
  const [frequency, setFrequency] = useState<PaymentFrequency>('monthly');
  const [method, setMethod] = useState<CalculationMethod>('standard_monthly');
  const [extraMonthlyStr, setExtraMonthlyStr] = useState('0');
  const [showFullSchedule, setShowFullSchedule] = useState(false);

  const principalCents = Math.max(0, toCents(principalStr));
  const annualRate = Math.max(0, parseFloat(rateStr) || 0);
  const termCount = Math.max(1, parseInt(termStr, 10) || 1);
  const extraCents = Math.max(0, toCents(extraMonthlyStr));

  const syntheticLoan = useMemo<Loan>(() => {
    const today = todayISO();
    const totalMonths = getTotalTermMonths(termCount, termUnit);
    const periodsPerYear = getPeriodsPerYear(frequency);
    const totalPeriods =
      frequency === 'monthly'
        ? totalMonths
        : Math.max(1, Math.round((totalMonths / 12) * periodsPerYear));
    const periodicPI = calculatePeriodicPaymentCents(
      principalCents,
      annualRate,
      totalPeriods,
      frequency
    );

    return {
      id: 'calc-preview',
      householdId: 'calc',
      isSample: false,
      name: 'Calculated Loan',
      category: 'Other Installment Loan',
      lender: 'Estimator',
      primaryMemberId: 'self',
      originalPrincipalCents: principalCents,
      currentBalanceCents: principalCents,
      interestRateAnnual: annualRate,
      interestType: 'Fixed',
      calculationMethod: method,
      dayCountConvention: 365,
      termCount,
      termUnit,
      originationDate: today,
      startDate: today,
      firstPaymentDueDate: today,
      calculatedMonthlyPICents: periodicPI,
      scheduledMonthlyPICents: periodicPI,
      isPaymentOverridden: false,
      propertyTaxCents: 0,
      homeownersInsuranceCents: 0,
      mortgageInsuranceCents: 0,
      otherFeesCents: 0,
      escrowCents: 0,
      totalMonthlyPaymentCents: periodicPI,
      paymentFrequency: frequency,
      paymentDueDay: parseInt(today.split('-')[2], 10) || 1,
      autopayEnabled: false,
      status: 'Active',
      createdAt: today,
      updatedAt: today,
    };
  }, [principalCents, annualRate, termCount, termUnit, frequency, method]);

  const baseSchedule = useMemo(
    () => generateAmortizationSchedule(syntheticLoan),
    [syntheticLoan]
  );

  const extraComparison = useMemo(
    () =>
      compareExtraPaymentScenarios(syntheticLoan, {
        recurringExtraCents: extraCents,
        allocationMode: 'principal_only',
      }),
    [syntheticLoan, extraCents]
  );

  const activeSchedule =
    extraCents > 0 ? extraComparison.acceleratedSchedule : baseSchedule.rows;

  const totalInterestCents =
    extraCents > 0
      ? extraComparison.newRemainingInterestCents
      : baseSchedule.totalInterestCents;
  const totalCostCents = principalCents + totalInterestCents;

  const pieData = [
    { name: 'Principal', value: Math.round(principalCents / 100) },
    { name: 'Total Interest', value: Math.round(totalInterestCents / 100) },
  ];

  const handleReset = () => {
    setPrincipalStr('25000');
    setRateStr('6.5');
    setTermStr('60');
    setTermUnit('months');
    setFrequency('monthly');
    setMethod('standard_monthly');
    setExtraMonthlyStr('0');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
            Monthly Installment Calculator
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Estimate periodic payments, total interest, payoff dates, and
            full amortization schedules.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="pp-btn pp-btn-outline pp-btn-sm"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={onAddLoanFromCalc}
            className="pp-btn pp-btn-primary pp-btn-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Add as Tracked Loan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Inputs */}
        <section className="pp-card space-y-4 p-6 lg:col-span-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[var(--primary-strong)]" />
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              Loan Parameters
            </h2>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Loan Amount ({settings.currency})
            </label>
            <input
              type="number"
              min="0"
              step="100"
              className="pp-input num"
              value={principalStr}
              onChange={(e) => setPrincipalStr(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Annual Interest Rate (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.05"
              className="pp-input num"
              value={rateStr}
              onChange={(e) => setRateStr(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Loan Term
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                min="1"
                className="pp-input num"
                value={termStr}
                onChange={(e) => setTermStr(e.target.value)}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                Payment Frequency
              </label>
              <select
                className="pp-select"
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as PaymentFrequency)
                }
              >
                <option value="monthly">Monthly</option>
                <option value="biweekly">Biweekly</option>
                <option value="weekly">Weekly</option>
                <option value="quarterly">Quarterly</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                Interest Method
              </label>
              <select
                className="pp-select"
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as CalculationMethod)
                }
              >
                <option value="standard_monthly">Standard Amortization</option>
                <option value="daily_simple">Daily Simple Interest</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
              Optional Extra Principal / Payment ({settings.currency})
            </label>
            <input
              type="number"
              min="0"
              step="25"
              className="pp-input num"
              value={extraMonthlyStr}
              onChange={(e) => setExtraMonthlyStr(e.target.value)}
            />
          </div>
        </section>

        {/* Results */}
        <section className="space-y-4 lg:col-span-3">
          <div className="pp-hero-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--ink-soft)]">
                  Estimated {frequency} Payment (P&amp;I)
                </div>
                <div className="font-display mt-1 text-4xl font-bold text-[var(--ink)]">
                  <MoneyDisplay
                    cents={baseSchedule.monthlyPICents}
                    currency={settings.currency}
                  />
                </div>
                {extraCents > 0 && (
                  <p className="mt-1 text-xs font-semibold text-[var(--success)]">
                    With +{formatCurrency(extraCents, settings.currency)} extra:
                    saves {formatCurrency(extraComparison.interestSavedCents, settings.currency)} &amp;{' '}
                    {extraComparison.paymentsSaved} payments!
                  </p>
                )}
              </div>
              <div className="text-left sm:text-right">
                <div className="text-xs text-[var(--ink-soft)]">
                  Projected Payoff
                </div>
                <div className="font-display text-xl font-bold text-[var(--primary-strong)]">
                  {formatMonthYear(
                    extraCents > 0
                      ? extraComparison.newPayoffDate
                      : baseSchedule.payoffDate
                  )}
                </div>
                <div className="text-[11px] text-[var(--ink-soft)]">
                  {activeSchedule.length} total installments
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="pp-stat-card">
              <div className="text-xs font-semibold text-[var(--ink-soft)]">
                Principal
              </div>
              <div className="font-display mt-1 text-xl font-bold text-[var(--ink)]">
                <MoneyDisplay
                  cents={principalCents}
                  currency={settings.currency}
                />
              </div>
            </div>

            <div className="pp-stat-card amber">
              <div className="text-xs font-semibold text-[var(--ink-soft)]">
                Total Interest
              </div>
              <div className="font-display mt-1 text-xl font-bold text-[var(--ink)]">
                <MoneyDisplay
                  cents={totalInterestCents}
                  currency={settings.currency}
                />
              </div>
            </div>

            <div className="pp-stat-card calm">
              <div className="text-xs font-semibold text-[var(--ink-soft)]">
                Total Cost
              </div>
              <div className="font-display mt-1 text-xl font-bold text-[var(--ink)]">
                <MoneyDisplay
                  cents={totalCostCents}
                  currency={settings.currency}
                />
              </div>
            </div>
          </div>

          <div className="pp-card p-5">
            <h3 className="font-display mb-2 text-base font-bold text-[var(--ink)]">
              Principal vs. Interest Breakdown
            </h3>
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={68}
                      paddingAngle={3}
                    >
                      <Cell fill="#1e7e68" />
                      <Cell fill="#b87314" />
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) =>
                        `${Number(val).toLocaleString()}`
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#1e7e68]" />
                    Principal
                  </span>
                  <span className="num font-bold">
                    {totalCostCents > 0
                      ? Math.round((principalCents / totalCostCents) * 100)
                      : 0}
                    %
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 font-semibold">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#b87314]" />
                    Interest
                  </span>
                  <span className="num font-bold">
                    {totalCostCents > 0
                      ? Math.round((totalInterestCents / totalCostCents) * 100)
                      : 0}
                    %
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Amortization Schedule Preview */}
      <section className="pp-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-6 py-4">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            Amortization Schedule ({activeSchedule.length} payments)
          </h2>
          {activeSchedule.length > 12 && (
            <button
              type="button"
              onClick={() => setShowFullSchedule((v) => !v)}
              className="pp-btn pp-btn-outline pp-btn-sm"
            >
              {showFullSchedule
                ? 'Show First 12'
                : `Show All ${activeSchedule.length}`}
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--line)] bg-[var(--bg)] text-[11px] uppercase text-[var(--ink-soft)]">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Opening</th>
                <th className="px-4 py-3 text-right">Payment</th>
                <th className="px-4 py-3 text-right">Principal</th>
                <th className="px-4 py-3 text-right">Interest</th>
                {extraCents > 0 && (
                  <th className="px-4 py-3 text-right">Extra</th>
                )}
                <th className="px-4 py-3 text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {(showFullSchedule
                ? activeSchedule
                : activeSchedule.slice(0, 12)
              ).map((r) => (
                <tr key={r.period}>
                  <td className="num px-4 py-2.5 font-semibold">{r.period}</td>
                  <td className="px-4 py-2.5">{r.dueDate}</td>
                  <td className="num px-4 py-2.5 text-right">
                    {formatCurrency(r.openingBalanceCents, settings.currency)}
                  </td>
                  <td className="num px-4 py-2.5 text-right font-semibold">
                    {formatCurrency(r.scheduledPaymentCents, settings.currency)}
                  </td>
                  <td className="num px-4 py-2.5 text-right text-[var(--success)]">
                    {formatCurrency(r.principalCents, settings.currency)}
                  </td>
                  <td className="num px-4 py-2.5 text-right text-[var(--ink-soft)]">
                    {formatCurrency(r.interestCents, settings.currency)}
                  </td>
                  {extraCents > 0 && (
                    <td className="num px-4 py-2.5 text-right text-[var(--primary-strong)]">
                      {formatCurrency(r.extraPrincipalCents, settings.currency)}
                    </td>
                  )}
                  <td className="num px-4 py-2.5 text-right font-bold">
                    {formatCurrency(r.closingBalanceCents, settings.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
