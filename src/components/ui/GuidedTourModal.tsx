import { useState } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Compass,
  Check,
  LayoutDashboard,
  Landmark,
  CalendarDays,
  Calculator,
  TrendingDown,
  ShieldCheck,
} from 'lucide-react';
import { AppRoute } from '../../types/nav';

interface GuidedTourModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (route: AppRoute) => void;
}

interface TourStop {
  step: number;
  title: string;
  route: AppRoute;
  routeLabel: string;
  icon: typeof LayoutDashboard;
  summary: string;
  tip: string;
}

const TOUR_STOPS: TourStop[] = [
  {
    step: 1,
    title: 'Overview & Family Diversification',
    route: 'overview',
    routeLabel: 'Overview',
    icon: LayoutDashboard,
    summary:
      'Your home base. See your Total Outstanding Debt, Monthly Payments, Upcoming 30-day bills, and Quick Insights at a glance.',
    tip: 'Click any family member pill at the top to view just their loans and upcoming bills.',
  },
  {
    step: 2,
    title: 'My Loans & Credit Cards',
    route: 'loans',
    routeLabel: 'My Loans',
    icon: Landmark,
    summary:
      'Add mortgages, car loans, student loans, or custom loan types in 3 simple steps. Click any loan card to inspect its full month-by-month amortization schedule.',
    tip: 'Use the Credit Cards & Revolving tab to track credit limits and utilization separately.',
  },
  {
    step: 3,
    title: 'Payments & Calendar',
    route: 'calendar',
    routeLabel: 'Payment Calendar',
    icon: CalendarDays,
    summary:
      'Log full, partial, or extra principal payments with a live "Balance After Payment" preview. View every due date with color-coded status dots on the Payment Calendar.',
    tip: 'Paying extra principal immediately lowers your outstanding balance and future interest.',
  },
  {
    step: 4,
    title: 'Monthly Installment Calculator',
    route: 'calculator',
    routeLabel: 'Installment Calculator',
    icon: Calculator,
    summary:
      'Thinking about a new loan? Test any amount, interest rate, and term to see the exact monthly payment, total interest, and payoff schedule before you borrow.',
    tip: 'Click "Add as Tracked Loan" anytime to start tracking what you calculated.',
  },
  {
    step: 5,
    title: 'Extra Payment & Payoff Planner',
    route: 'planner',
    routeLabel: 'Payoff Planner',
    icon: TrendingDown,
    summary:
      'See how extra monthly, yearly, or lump-sum payments shrink your interest and debt-free date. Switch to Snowball vs. Avalanche to plan paying off multiple loans together.',
    tip: 'Save different scenarios (like "Bonus + $200/mo") to compare your options.',
  },
  {
    step: 6,
    title: 'Household, Reports & Backups',
    route: 'settings',
    routeLabel: 'Settings',
    icon: ShieldCheck,
    summary:
      'Organize family members in Household, export CSV/PDF summaries in Reports, and customize 50+ currencies, themes, and Dark Mode in Settings.',
    tip: 'All data stays privately on your device. Press Ctrl+K (or ⌘K) anytime for Quick Search, and export a JSON or encrypted backup monthly!',
  },
];

export function GuidedTourModal({
  open,
  onClose,
  onNavigate,
}: GuidedTourModalProps) {
  const [index, setIndex] = useState(0);

  if (!open) return null;

  const stop = TOUR_STOPS[index];
  const Icon = stop.icon;

  const goToStop = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(TOUR_STOPS.length - 1, nextIdx));
    setIndex(clamped);
    onNavigate(TOUR_STOPS[clamped].route);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Two-minute guided tour"
    >
      <div
        className="w-full max-w-[540px] overflow-hidden rounded-[24px] border border-[var(--line)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--bg)]/70 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--primary-strong)] text-white">
              <Compass className="h-4 w-4" />
            </span>
            <div>
              <div className="font-display text-base font-bold text-[var(--ink)]">
                Take a two-minute tour
              </div>
              <div className="text-xs text-[var(--ink-soft)]">
                Six short stops that show where everything lives
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tour"
            className="rounded-full p-1.5 text-[var(--ink-soft)] hover:bg-[var(--surface-alt)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Stop Pills */}
        <div className="flex items-center justify-center gap-2 border-b border-[var(--line)] px-6 py-3">
          {TOUR_STOPS.map((s, idx) => (
            <button
              key={s.step}
              type="button"
              onClick={() => goToStop(idx)}
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold transition-all ${
                idx === index
                  ? 'bg-[var(--primary-strong)] text-white scale-110'
                  : idx < index
                    ? 'bg-[var(--success-bg)] text-[var(--success)]'
                    : 'bg-[var(--bg)] text-[var(--ink-soft)] hover:bg-[var(--surface-alt)]'
              }`}
              title={s.title}
            >
              {s.step}
            </button>
          ))}
        </div>

        {/* Stop Content */}
        <div className="space-y-4 p-6">
          <div className="flex items-center justify-between">
            <span className="pp-chip pp-chip-info">
              Stop {stop.step} of {TOUR_STOPS.length} · {stop.routeLabel}
            </span>
            <Icon className="h-5 w-5 text-[var(--primary-strong)]" />
          </div>

          <h2 className="font-display text-2xl font-bold text-[var(--ink)]">
            {stop.title}
          </h2>

          <p className="text-sm leading-relaxed text-[var(--ink)]">
            {stop.summary}
          </p>

          <div className="rounded-[14px] border border-[var(--line)] bg-[var(--success-bg)]/60 px-4 py-3 text-xs leading-relaxed text-[var(--ink)]">
            <strong>Helpful Tip:</strong> {stop.tip}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[var(--line)] px-6 py-4">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => goToStop(index - 1)}
              className="pp-btn pp-btn-outline pp-btn-sm"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="pp-btn pp-btn-ghost pp-btn-sm"
            >
              Skip Tour
            </button>
          )}

          {index < TOUR_STOPS.length - 1 ? (
            <button
              type="button"
              onClick={() => goToStop(index + 1)}
              className="pp-btn pp-btn-primary pp-btn-sm"
            >
              Next Stop
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onNavigate('overview');
                onClose();
              }}
              className="pp-btn pp-btn-primary pp-btn-sm"
            >
              <Check className="h-4 w-4" />
              Finish Tour
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
