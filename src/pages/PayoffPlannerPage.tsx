import { useMemo, useState } from 'react';
import { Bookmark, Trash2, Info } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ExtraAllocationMode,
  Loan,
  LoanRateHistory,
  UserSettings,
} from '../types/finance';
import { compareExtraPaymentScenarios } from '../lib/finance/amortization';
import { simulateDebtPayoffStrategy } from '../lib/finance/payoffStrategies';
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthYear,
  fromCents,
  toCents,
} from '../lib/format';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';
import { db } from '../db/db';

interface PayoffPlannerPageProps {
  loans: Loan[];
  rateHistory: LoanRateHistory[];
  settings: UserSettings;
  initialLoanId?: string;
}

interface SavedExtraScenario {
  id: string;
  loanId: string;
  name: string;
  repaymentMode: 'reduce_term' | 'reduce_payment';
  monthlyExtraCents: number;
  yearlyExtraCents: number;
  lumpSumCents: number;
  lumpSumMonth: number;
  allocationMode: ExtraAllocationMode;
  createdAt: string;
}

const SCENARIO_STORAGE_KEY = 'pp_saved_extra_scenarios_v1';

function loadSavedScenarios(): SavedExtraScenario[] {
  try {
    const raw = localStorage.getItem(SCENARIO_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function PayoffPlannerPage({
  loans,
  rateHistory,
  settings,
  initialLoanId,
}: PayoffPlannerPageProps) {
  const activeLoans = useMemo(
    () =>
      loans.filter(
        (l) =>
          (l.status === 'Active' || l.status === 'Upcoming') &&
          l.currentBalanceCents > 0
      ),
    [loans]
  );

  const [mode, setMode] = useState<'single' | 'multi'>('single');
  const [selectedLoanId, setSelectedLoanId] = useState(
    initialLoanId || activeLoans[0]?.id || ''
  );

  // Extra Payment Planner state (matching reference screenshot)
  const [repaymentMode, setRepaymentMode] = useState<
    'reduce_term' | 'reduce_payment'
  >('reduce_term');
  const [recurringExtra, setRecurringExtra] = useState('200');
  const [yearlyExtra, setYearlyExtra] = useState('0');
  const [oneTimeExtra, setOneTimeExtra] = useState('0');
  const [oneTimeMonth, setOneTimeMonth] = useState('1');
  const [allocationMode, setAllocationMode] =
    useState<ExtraAllocationMode>('principal_only');
  const [scenarioName, setScenarioName] = useState('');
  const [savedScenarios, setSavedScenarios] = useState<SavedExtraScenario[]>(
    () => loadSavedScenarios()
  );

  // Also keep Dexie live query in sync if needed
  useLiveQuery(() => db.payoffScenarios.toArray(), []);

  // Multi-loan Snowball vs Avalanche state
  const [extraMonthlyBudget, setExtraMonthlyBudget] = useState('300');
  const [selectedStrategy, setSelectedStrategy] = useState<
    'avalanche' | 'snowball'
  >('avalanche');

  const selectedLoan =
    activeLoans.find((l) => l.id === selectedLoanId) ?? activeLoans[0];

  const recastAfterExtra = repaymentMode === 'reduce_payment';

  const singleComparison = useMemo(() => {
    if (!selectedLoan) return null;
    return compareExtraPaymentScenarios(selectedLoan, {
      oneTimeExtraCents: toCents(oneTimeExtra),
      oneTimeMonthIndex: Math.max(1, parseInt(oneTimeMonth, 10) || 1),
      recurringExtraCents: toCents(recurringExtra),
      yearlyExtraCents: toCents(yearlyExtra),
      allocationMode,
      recastAfterExtra,
      rateHistory: rateHistory.filter((r) => r.loanId === selectedLoan.id),
    });
  }, [
    selectedLoan,
    oneTimeExtra,
    oneTimeMonth,
    recurringExtra,
    yearlyExtra,
    allocationMode,
    recastAfterExtra,
    rateHistory,
  ]);

  const singleChartData = useMemo(() => {
    if (!singleComparison) return [];
    const orig = singleComparison.originalSchedule;
    const accel = singleComparison.acceleratedSchedule;
    const maxLen = Math.max(orig.length, accel.length);
    const step = maxLen > 60 ? Math.ceil(maxLen / 40) : 1;
    const points: Array<{
      label: string;
      Normal: number;
      Extra: number;
    }> = [];
    for (let i = 0; i < maxLen; i += step) {
      points.push({
        label: `Mo ${i + 1}`,
        Normal: orig[i] ? Math.round(orig[i].closingBalanceCents / 100) : 0,
        Extra: accel[i] ? Math.round(accel[i].closingBalanceCents / 100) : 0,
      });
    }
    return points;
  }, [singleComparison]);

  const formatTimeSaved = (monthsSaved: number) => {
    if (monthsSaved <= 0) return '0 mos';
    const yrs = Math.floor(monthsSaved / 12);
    const mos = monthsSaved % 12;
    if (yrs === 0) return `${mos} mo${mos === 1 ? '' : 's'}`;
    if (mos === 0) return `${yrs} yr${yrs === 1 ? '' : 's'}`;
    return `${yrs} yr${yrs === 1 ? '' : 's'} ${mos} mo${mos === 1 ? '' : 's'}`;
  };

  const handleSaveScenario = () => {
    if (!selectedLoan || !scenarioName.trim()) return;
    const next: SavedExtraScenario = {
      id: `scen-${Date.now()}`,
      loanId: selectedLoan.id,
      name: scenarioName.trim(),
      repaymentMode,
      monthlyExtraCents: toCents(recurringExtra),
      yearlyExtraCents: toCents(yearlyExtra),
      lumpSumCents: toCents(oneTimeExtra),
      lumpSumMonth: Math.max(1, parseInt(oneTimeMonth, 10) || 1),
      allocationMode,
      createdAt: new Date().toISOString(),
    };
    const updated = [next, ...savedScenarios];
    setSavedScenarios(updated);
    localStorage.setItem(SCENARIO_STORAGE_KEY, JSON.stringify(updated));
    setScenarioName('');
  };

  const handleLoadScenario = (s: SavedExtraScenario) => {
    if (activeLoans.some((l) => l.id === s.loanId)) {
      setSelectedLoanId(s.loanId);
    }
    setRepaymentMode(s.repaymentMode);
    setRecurringExtra(String(fromCents(s.monthlyExtraCents)));
    setYearlyExtra(String(fromCents(s.yearlyExtraCents)));
    setOneTimeExtra(String(fromCents(s.lumpSumCents)));
    setOneTimeMonth(String(s.lumpSumMonth));
    setAllocationMode(s.allocationMode);
  };

  const handleDeleteScenario = (id: string) => {
    const updated = savedScenarios.filter((s) => s.id !== id);
    setSavedScenarios(updated);
    localStorage.setItem(SCENARIO_STORAGE_KEY, JSON.stringify(updated));
  };

  const snowballResult = useMemo(
    () =>
      simulateDebtPayoffStrategy(
        activeLoans,
        'snowball',
        toCents(extraMonthlyBudget)
      ),
    [activeLoans, extraMonthlyBudget]
  );

  const avalancheResult = useMemo(
    () =>
      simulateDebtPayoffStrategy(
        activeLoans,
        'avalanche',
        toCents(extraMonthlyBudget)
      ),
    [activeLoans, extraMonthlyBudget]
  );

  const activeStrategyResult =
    selectedStrategy === 'avalanche' ? avalancheResult : snowballResult;

  if (activeLoans.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
          Extra Payment Planner
        </h1>
        <div className="pp-card p-10 text-center text-sm text-[var(--ink-soft)]">
          Add at least one active loan to simulate extra monthly, yearly, or
          lump-sum payments and Snowball/Avalanche payoff strategies.
        </div>
      </div>
    );
  }

  const maxMonthlySlider = selectedLoan
    ? Math.max(1000, Math.round(selectedLoan.scheduledMonthlyPICents / 100) * 3)
    : 5000;
  const maxYearlySlider = selectedLoan
    ? Math.max(5000, Math.round(selectedLoan.currentBalanceCents / 100 / 2))
    : 25000;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
              Extra Payment Planner
            </h1>
            <span className="pp-chip pp-chip-info">Most Impactful</span>
          </div>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            See how extra monthly, yearly, or lump-sum payments shrink your
            interest and debt-free date.
          </p>
        </div>

        <div className="flex rounded-full border border-[var(--line)] bg-[var(--surface)] p-1">
          <button
            type="button"
            onClick={() => setMode('single')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
              mode === 'single'
                ? 'bg-[var(--primary-strong)] text-white'
                : 'text-[var(--ink-soft)]'
            }`}
          >
            Extra Payment Planner
          </button>
          <button
            type="button"
            onClick={() => setMode('multi')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold ${
              mode === 'multi'
                ? 'bg-[var(--primary-strong)] text-white'
                : 'text-[var(--ink-soft)]'
            }`}
          >
            Snowball vs. Avalanche
          </button>
        </div>
      </div>

      {mode === 'single' && selectedLoan && singleComparison && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Simulation Controls */}
          <section className="pp-card space-y-5 p-6 lg:col-span-5">
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                Simulation Controls
              </h2>
              <p className="text-xs text-[var(--ink-soft)]">
                Choose a loan, repayment mode, and extra payment amounts
              </p>
            </div>

            {/* Select Loan */}
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                Select Loan
              </label>
              <select
                className="pp-select"
                value={selectedLoan.id}
                onChange={(e) => setSelectedLoanId(e.target.value)}
              >
                {activeLoans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} (
                    {formatCurrency(
                      l.currentBalanceCents,
                      settings.currency,
                      false
                    )}{' '}
                    @ {l.interestRateAnnual}%)
                  </option>
                ))}
              </select>
            </div>

            {/* Repayment Mode A / B */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink)]">
                Repayment Mode
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setRepaymentMode('reduce_term')}
                  className={`rounded-[14px] border p-3 text-left transition-all ${
                    repaymentMode === 'reduce_term'
                      ? 'border-[var(--primary-strong)] bg-[var(--success-bg)]/60'
                      : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--primary)]'
                  }`}
                >
                  <div className="text-xs font-bold text-[var(--ink)]">
                    A. Shorten Term
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[var(--ink-soft)]">
                    Keep payment constant, finish earlier
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setRepaymentMode('reduce_payment')}
                  className={`rounded-[14px] border p-3 text-left transition-all ${
                    repaymentMode === 'reduce_payment'
                      ? 'border-[var(--primary-strong)] bg-[var(--success-bg)]/60'
                      : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--primary)]'
                  }`}
                >
                  <div className="text-xs font-bold text-[var(--ink)]">
                    B. Reduce Payment
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-[var(--ink-soft)]">
                    Keep term ~same, lower monthly payment
                  </div>
                </button>
              </div>
            </div>

            {/* Additional Monthly Payment + Presets + Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--ink)]">
                  Additional Monthly Payment ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="25"
                  className="pp-input num w-28 text-right font-bold"
                  value={recurringExtra}
                  onChange={(e) => setRecurringExtra(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[100, 200, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setRecurringExtra(String(amt))}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                      Number(recurringExtra) === amt
                        ? 'border-[var(--primary-strong)] bg-[var(--success-bg)] text-[var(--ink)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    +{formatCurrency(amt * 100, settings.currency, false)}
                  </button>
                ))}
              </div>
              <input
                type="range"
                min="0"
                max={maxMonthlySlider}
                step="25"
                value={Math.min(maxMonthlySlider, Number(recurringExtra) || 0)}
                onChange={(e) => setRecurringExtra(e.target.value)}
                className="w-full accent-[var(--primary-strong)]"
              />
            </div>

            {/* Additional Yearly Payment + Slider */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--ink)]">
                  Additional Yearly Payment ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  className="pp-input num w-28 text-right font-bold"
                  value={yearlyExtra}
                  onChange={(e) => setYearlyExtra(e.target.value)}
                />
              </div>
              <input
                type="range"
                min="0"
                max={maxYearlySlider}
                step="100"
                value={Math.min(maxYearlySlider, Number(yearlyExtra) || 0)}
                onChange={(e) => setYearlyExtra(e.target.value)}
                className="w-full accent-[var(--primary-strong)]"
              />
            </div>

            {/* One-Time Lump Sum + In Month # */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  One-Time Lump Sum ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="50"
                  className="pp-input num"
                  value={oneTimeExtra}
                  onChange={(e) => setOneTimeExtra(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  In Month #
                </label>
                <input
                  type="number"
                  min="1"
                  max={Math.max(1, singleComparison.originalSchedule.length)}
                  className="pp-input num"
                  value={oneTimeMonth}
                  onChange={(e) => setOneTimeMonth(e.target.value)}
                />
              </div>
            </div>

            {/* Extra Payment Allocation */}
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
                  Credit toward future installment
                </option>
                <option value="manual">Manual allocation</option>
              </select>
            </div>

            {/* Save This Scenario */}
            <div className="border-t border-[var(--line)] pt-4">
              <label className="mb-1.5 block text-xs font-semibold text-[var(--ink)]">
                Save This Scenario
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  className="pp-input"
                  placeholder="e.g., Bonus + $200/mo plan"
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleSaveScenario}
                  disabled={!scenarioName.trim()}
                  className="pp-btn pp-btn-outline pp-btn-sm shrink-0"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Save
                </button>
              </div>
              {savedScenarios.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {savedScenarios.slice(0, 4).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--bg)] px-3 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadScenario(s)}
                        className="truncate text-left font-semibold text-[var(--ink)] hover:text-[var(--primary-strong)]"
                      >
                        {s.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteScenario(s.id)}
                        aria-label="Delete saved scenario"
                        className="text-[var(--ink-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Right Column: KPIs, Comparison Table & Trajectory Chart */}
          <div className="space-y-5 lg:col-span-7">
            {/* 3 KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="pp-stat-card" style={{ background: 'var(--info-bg)' }}>
                <div className="text-xs font-semibold text-[var(--ink-soft)]">
                  Est. Interest Saved
                </div>
                <div className="font-display mt-1 text-2xl font-bold text-[var(--info)]">
                  <MoneyDisplay
                    cents={singleComparison.interestSavedCents}
                    currency={settings.currency}
                  />
                </div>
                <div className="mt-1 text-[11px] text-[var(--ink-soft)]">
                  Est. vs normal repayment
                </div>
              </div>

              <div className="pp-stat-card calm">
                <div className="text-xs font-semibold text-[var(--ink-soft)]">
                  Time Saved
                </div>
                <div className="font-display mt-1 text-2xl font-bold text-[var(--success)]">
                  {formatTimeSaved(singleComparison.paymentsSaved)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--ink-soft)]">
                  {singleComparison.paymentsSaved} fewer payments
                </div>
              </div>

              <div className="pp-stat-card">
                <div className="text-xs font-semibold text-[var(--ink-soft)]">
                  New Payoff Date
                </div>
                <div className="font-display mt-1 text-2xl font-bold text-[var(--ink)]">
                  {formatDisplayDate(
                    singleComparison.newPayoffDate,
                    settings.dateFormat
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[var(--ink-soft)]">
                  Original:{' '}
                  {formatDisplayDate(
                    singleComparison.originalPayoffDate,
                    settings.dateFormat
                  )}
                </div>
              </div>
            </div>

            {/* Normal vs Extra Repayment Comparison Table */}
            <section className="pp-card overflow-hidden">
              <div className="border-b border-[var(--line)] px-6 py-4">
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  Normal vs Extra Repayment Comparison
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--line)] bg-[var(--bg)]/60 text-[11px] uppercase text-[var(--ink-soft)]">
                    <tr>
                      <th className="px-6 py-3">Metric</th>
                      <th className="px-6 py-3 text-right">Normal Plan</th>
                      <th className="px-6 py-3 text-right">
                        With Extra Payments
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    <tr>
                      <td className="px-6 py-3 text-[var(--ink-soft)]">
                        Completion Date
                      </td>
                      <td className="num px-6 py-3 text-right">
                        {formatDisplayDate(
                          singleComparison.originalPayoffDate,
                          settings.dateFormat
                        )}
                      </td>
                      <td className="num px-6 py-3 text-right font-bold text-[var(--ink)]">
                        {formatDisplayDate(
                          singleComparison.newPayoffDate,
                          settings.dateFormat
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3 text-[var(--ink-soft)]">
                        Remaining Term
                      </td>
                      <td className="num px-6 py-3 text-right">
                        {singleComparison.originalSchedule.length} mos
                      </td>
                      <td className="num px-6 py-3 text-right font-bold text-[var(--ink)]">
                        {singleComparison.acceleratedSchedule.length} mos
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3 text-[var(--ink-soft)]">
                        Est. Future Interest
                      </td>
                      <td className="num px-6 py-3 text-right">
                        {formatCurrency(
                          singleComparison.originalRemainingInterestCents,
                          settings.currency
                        )}
                      </td>
                      <td className="num px-6 py-3 text-right font-bold text-[var(--ink)]">
                        {formatCurrency(
                          singleComparison.newRemainingInterestCents,
                          settings.currency
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-6 py-3 text-[var(--ink-soft)]">
                        Monthly Payment (P&amp;I)
                      </td>
                      <td className="num px-6 py-3 text-right">
                        {formatCurrency(
                          selectedLoan.scheduledMonthlyPICents,
                          settings.currency
                        )}
                      </td>
                      <td className="num px-6 py-3 text-right font-bold text-[var(--primary-strong)]">
                        {formatCurrency(
                          singleComparison.recastMonthlyPICents ??
                            selectedLoan.scheduledMonthlyPICents,
                          settings.currency
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* Loan Balance Trajectory Chart */}
            <section className="pp-card p-6">
              <div className="mb-3">
                <h2 className="font-display text-lg font-bold text-[var(--ink)]">
                  Loan Balance Trajectory
                </h2>
                <p className="text-xs text-[var(--ink-soft)]">
                  Normal repayment vs your extra payment strategy
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={singleChartData}>
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={(val: unknown) =>
                        `${Number(val).toLocaleString()}`
                      }
                    />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="Normal"
                      name="Normal Plan"
                      stroke="#8f5fa8"
                      fill="#e2d7ea"
                      fillOpacity={0.45}
                    />
                    <Area
                      type="monotone"
                      dataKey="Extra"
                      name="With Extra Payments"
                      stroke="#1e7e68"
                      fill="#3aa88e"
                      fillOpacity={0.35}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-3 flex items-start gap-1.5 text-[11px] text-[var(--ink-soft)]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  All projections are estimates assuming constant interest rates
                  and zero prepayment penalties. Verify lender-specific terms.
                </span>
              </p>
            </section>
          </div>
        </div>
      )}

      {mode === 'multi' && (
        <div className="space-y-6">
          <section className="pp-card flex flex-wrap items-end justify-between gap-4 p-6">
            <div className="max-w-md">
              <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                Additional Monthly Debt-Payoff Budget ({settings.currency})
              </label>
              <input
                type="number"
                min="0"
                step="25"
                className="pp-input num w-52"
                value={extraMonthlyBudget}
                onChange={(e) => setExtraMonthlyBudget(e.target.value)}
              />
              <p className="mt-1 text-[11px] text-[var(--ink-soft)]">
                Planning simulation only — does not alter your actual lender
                agreements.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelectedStrategy('avalanche')}
                className={`rounded-full px-4 py-2 text-xs font-semibold ${
                  selectedStrategy === 'avalanche'
                    ? 'bg-[var(--primary-strong)] text-white'
                    : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)]'
                }`}
              >
                Avalanche (Highest Rate First)
              </button>
              <button
                type="button"
                onClick={() => setSelectedStrategy('snowball')}
                className={`rounded-full px-4 py-2 text-xs font-semibold ${
                  selectedStrategy === 'snowball'
                    ? 'bg-[var(--primary-strong)] text-white'
                    : 'border border-[var(--line)] bg-[var(--bg)] text-[var(--ink-soft)]'
                }`}
              >
                Snowball (Smallest Balance First)
              </button>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              {
                id: 'avalanche' as const,
                title: 'Avalanche Method (Highest Interest Rate)',
                res: avalancheResult,
              },
              {
                id: 'snowball' as const,
                title: 'Snowball Method (Smallest Balance)',
                res: snowballResult,
              },
            ].map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedStrategy(item.id)}
                className={`pp-entity-card cursor-pointer ${
                  selectedStrategy === item.id
                    ? 'border-[var(--primary-strong)] ring-2 ring-[var(--primary)]/20'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                    {item.title}
                  </h3>
                  {selectedStrategy === item.id && (
                    <span className="pp-chip pp-chip-success">Selected</span>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-[var(--ink-soft)]">Debt-Free Date</div>
                    <div className="font-display mt-0.5 text-base font-bold text-[var(--ink)]">
                      {formatMonthYear(item.res.debtFreeDate)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-soft)]">Months</div>
                    <div className="font-display num mt-0.5 text-base font-bold text-[var(--ink)]">
                      {item.res.monthsRequired}
                    </div>
                  </div>
                  <div>
                    <div className="text-[var(--ink-soft)]">Interest Saved</div>
                    <div className="font-display num mt-0.5 text-base font-bold text-[var(--success)]">
                      {formatCurrency(
                        item.res.interestSavedCents,
                        settings.currency
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <section className="pp-card p-6">
            <h2 className="font-display mb-4 text-lg font-bold text-[var(--ink)]">
              Total Outstanding Debt Over Time ({selectedStrategy.toUpperCase()})
            </h2>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={activeStrategyResult.timeline.map((t) => ({
                    date: t.dateLabel,
                    Baseline: Math.round(t.baselineRemainingBalanceCents / 100),
                    Strategy: Math.round(t.totalRemainingBalanceCents / 100),
                  }))}
                >
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val: unknown) =>
                      `${Number(val).toLocaleString()}`
                    }
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="Baseline"
                    stroke="#b3d4c6"
                    fill="#d5eae1"
                    fillOpacity={0.45}
                  />
                  <Area
                    type="monotone"
                    dataKey="Strategy"
                    stroke="#1e7e68"
                    fill="#3aa88e"
                    fillOpacity={0.35}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="pp-card p-6">
            <h2 className="font-display mb-3 text-lg font-bold text-[var(--ink)]">
              Suggested Repayment Order ({selectedStrategy})
            </h2>
            <div className="space-y-2">
              {activeStrategyResult.payoffOrder.map((p, idx) => (
                <div
                  key={p.loanId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-[var(--bg)] px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--primary-strong)] text-[11px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="font-bold text-[var(--ink)]">
                        {p.loanName}
                      </div>
                      <div className="text-[var(--ink-soft)]">
                        Balance:{' '}
                        {formatCurrency(
                          p.startingBalanceCents,
                          settings.currency
                        )}{' '}
                        · Rate: {p.interestRateAnnual}%
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-[var(--ink)]">
                      Month {p.payoffMonth}
                    </div>
                    <div className="text-[var(--ink-soft)]">
                      {formatMonthYear(p.payoffDate)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
