import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Landmark,
  Receipt,
  CalendarDays,
  TrendingDown,
  Users,
  BarChart3,
  Settings,
  Calculator,
  Search,
  Plus,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  Zap,
  ChevronDown,
  ShieldCheck,
  Sparkles,
  Compass,
} from 'lucide-react';
import { AppRoute } from '../../types/nav';
import { UserSettings } from '../../types/finance';
import { ScheduledInstallmentItem } from '../../hooks/useAppData';
import { formatCurrency, formatDisplayDate } from '../../lib/format';
import { PaymentStatusChip } from '../ui/StatusChip';
import { SUPPORTED_CURRENCIES } from '../../lib/currencies';
import {
  DEMO_BUY_URL,
  DEMO_MAX_CHANGES,
  getDemoChangesRemaining,
  IS_DEMO_MODE,
  subscribeDemoChanges,
} from '../../lib/demoMode';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  settings: UserSettings;
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  onQuickAction: (
    action: 'add-loan' | 'record-payment' | 'extra-principal' | 'add-member'
  ) => void;
  onToggleSampleMode: (enable: boolean) => void;
  onStartTour: () => void;
  onChangeCurrency: (currency: string) => void;
  reminders: ScheduledInstallmentItem[];
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: AppRoute; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'loans', label: 'My Loans', icon: Landmark },
  { id: 'payments', label: 'Payments', icon: Receipt },
  { id: 'calendar', label: 'Payment Calendar', icon: CalendarDays },
  { id: 'calculator', label: 'Installment Calculator', icon: Calculator },
  { id: 'planner', label: 'Payoff Planner', icon: TrendingDown },
  { id: 'household', label: 'Household', icon: Users },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function AppShell({
  activeRoute,
  onNavigate,
  settings,
  onToggleTheme,
  onOpenSearch,
  onQuickAction,
  onToggleSampleMode,
  onStartTour,
  onChangeCurrency,
  reminders,
  children,
}: AppShellProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [demoRemaining, setDemoRemaining] = useState(() =>
    getDemoChangesRemaining()
  );

  useEffect(() => {
    if (!IS_DEMO_MODE) return;
    return subscribeDemoChanges((used) => {
      setDemoRemaining(Math.max(0, DEMO_MAX_CHANGES - used));
    });
  }, []);

  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPod|iPhone|iPad/i.test(navigator.platform);
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl+K';

  const handleNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileDrawerOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-4">
        {/* Brand */}
        <div className="flex items-center gap-3 px-1">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] text-white shadow-sm"
            style={{
              background:
                'linear-gradient(135deg, var(--primary) 0%, var(--primary-strong) 100%)',
            }}
          >
            <span className="font-display text-lg font-bold">P</span>
          </div>
          <div className="min-w-0">
            <div className="font-display truncate text-[17px] font-bold leading-tight text-[var(--ink)]">
              Payment Pocket
            </div>
            <div className="truncate text-[11.5px] font-medium text-[var(--ink-soft)]">
              {settings.displayName
                ? `${settings.displayName}'s debt space`
                : 'Take Control of Every Payment'}
            </div>
          </div>
        </div>

        {/* Primary Actions */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              onQuickAction('record-payment');
            }}
            className="pp-btn pp-btn-primary w-full"
          >
            <Plus className="h-4 w-4" />
            Record Payment
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              onQuickAction('add-loan');
            }}
            className="pp-btn pp-btn-outline w-full"
          >
            <Landmark className="h-4 w-4" />
            Add a Loan
          </button>
        </div>

        {/* Quick Search Trigger */}
        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            onOpenSearch();
          }}
          className="flex w-full items-center justify-between rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[13px] text-[var(--ink-soft)] transition-colors hover:border-[var(--primary)] hover:text-[var(--ink)]"
        >
          <span className="flex items-center gap-2">
            <Search className="h-3.5 w-3.5" />
            Quick search
          </span>
          <span className="rounded-md bg-[var(--bg)] px-1.5 py-0.5 text-[10.5px] font-semibold">
            {shortcutLabel}
          </span>
        </button>

        {/* Navigation Links */}
        <nav aria-label="Main navigation" className="space-y-1 pt-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center gap-3 rounded-[10px] px-3 py-2.5 text-[13.5px] font-semibold transition-all ${
                  active
                    ? 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                    : 'border border-transparent text-[var(--ink-soft)] hover:bg-[var(--surface-alt)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-[var(--primary-strong)]' : ''
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tour + Privacy Footer */}
      <div className="mt-6 space-y-3 border-t border-[var(--line)] pt-3 text-[11.5px] leading-snug text-[var(--ink-soft)]">
        <button
          type="button"
          onClick={() => {
            setMobileDrawerOpen(false);
            onStartTour();
          }}
          className="flex w-full items-center gap-2 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-left text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--surface-alt)]"
        >
          <Compass className="h-3.5 w-3.5 shrink-0 text-[var(--primary-strong)]" />
          <span>Take a 2-min tour</span>
        </button>
        <div>
          <div className="flex items-center gap-1.5 font-semibold text-[var(--ink)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--primary-strong)]" />
            Private &amp; Local-First
          </div>
          <p className="mt-1 opacity-85">
            Stored privately on this device. Zero bank links.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen">
      <div className="ambient-glow" />

      {/* Live Demo Banner (when built with VITE_DEMO_MODE=true) */}
      {IS_DEMO_MODE && (
        <div
          className="no-print sticky top-0 z-50 flex flex-wrap items-center justify-center gap-4 text-white"
          style={{
            background: '#162b24',
            padding: '12px 20px',
            fontSize: '16px',
            justifyContent: 'center',
          }}
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 shrink-0 text-[#3aa88e]" />
            <span>
              <strong className="font-bold">Live Demo</strong> —{' '}
              <strong className="num">{demoRemaining}</strong> of{' '}
              {DEMO_MAX_CHANGES} free changes left
            </span>
          </div>
          <a
            href={DEMO_BUY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-[#1e7e68] font-bold text-white shadow-sm transition-all hover:brightness-110"
            style={{ padding: '7px 20px', fontSize: '14.5px' }}
          >
            Get the Full App →
          </a>
        </div>
      )}

      {/* Sample Mode Banner (Full App only) */}
      {!IS_DEMO_MODE && settings.sampleModeActive && (
        <div className="no-print sticky top-0 z-50 flex flex-wrap items-center justify-between gap-2 bg-[var(--ink)] px-4 py-2 text-xs font-medium text-[var(--surface)]">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
            <span>
              <strong>Sample Household Mode:</strong> Viewing Alex&apos;s Family
              (isolated from your personal records).
            </span>
          </div>
          <button
            type="button"
            onClick={() => onToggleSampleMode(false)}
            className="rounded-full bg-[var(--primary-strong)] px-3 py-1 text-[11px] font-semibold text-white hover:brightness-110"
          >
            Exit Sample Mode
          </button>
        </div>
      )}

      <div className="relative z-10 flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside
          className="no-print sticky top-0 hidden h-screen w-[245px] shrink-0 overflow-y-auto border-r border-[var(--line)] md:block"
          style={{
            background: 'color-mix(in srgb, var(--bg) 90%, var(--surface))',
          }}
        >
          {sidebarContent}
        </aside>

        {/* Mobile Drawer Overlay */}
        {mobileDrawerOpen && (
          <div
            className="no-print fixed inset-0 z-40 bg-black/35 md:hidden"
            onClick={() => setMobileDrawerOpen(false)}
          >
            <aside
              className="h-full w-[260px] overflow-y-auto border-r border-[var(--line)] bg-[var(--bg)] shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-end px-3 pt-3">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-full p-2 text-[var(--ink-soft)] hover:bg-[var(--surface-alt)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--line)] bg-[var(--bg)]/85 px-4 backdrop-blur-md md:px-8">
            <div className="flex items-center gap-2.5 md:hidden">
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(true)}
                aria-label="Open menu"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)]"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="font-display text-[17px] font-bold text-[var(--ink)]">
                Payment Pocket
              </span>
            </div>

            <div className="hidden items-center gap-2 text-xs font-medium text-[var(--ink-soft)] md:flex">
              <span>Take Control of Every Payment.</span>
            </div>

            <div className="flex items-center gap-2">
              {/* Quick Currency Switcher */}
              <select
                aria-label="Change currency"
                value={settings.currency}
                onChange={(e) => onChangeCurrency(e.target.value)}
                className="h-9 max-w-[115px] cursor-pointer rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--ink)] focus:border-[var(--primary-strong)] focus:outline-none"
                title="Change currency"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>

              {/* Mobile search button */}
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Search"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)] md:hidden"
              >
                <Search className="h-4 w-4" />
              </button>

              {/* Quick Actions Dropdown */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setQuickMenuOpen((v) => !v);
                    setRemindersOpen(false);
                  }}
                  className="pp-btn pp-btn-outline pp-btn-sm"
                >
                  <Zap className="h-3.5 w-3.5 text-[var(--primary-strong)]" />
                  <span className="hidden sm:inline">Quick Actions</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
                {quickMenuOpen && (
                  <div
                    className="absolute right-0 mt-2 w-60 rounded-[16px] border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-xl"
                    onMouseLeave={() => setQuickMenuOpen(false)}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMenuOpen(false);
                        onQuickAction('add-loan');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)]"
                    >
                      <Landmark className="h-4 w-4 text-[var(--primary-strong)]" />
                      Add a Loan
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMenuOpen(false);
                        onQuickAction('record-payment');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)]"
                    >
                      <Receipt className="h-4 w-4 text-[var(--success)]" />
                      Record a Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMenuOpen(false);
                        onQuickAction('extra-principal');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)]"
                    >
                      <TrendingDown className="h-4 w-4 text-[var(--info)]" />
                      Add Extra Principal Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMenuOpen(false);
                        onQuickAction('add-member');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)]"
                    >
                      <Users className="h-4 w-4 text-[var(--warning)]" />
                      Add Household Member
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickMenuOpen(false);
                        handleNav('calendar');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)]"
                    >
                      <CalendarDays className="h-4 w-4 text-[var(--ink-soft)]" />
                      Open Payment Calendar
                    </button>
                  </div>
                )}
              </div>

              {/* Reminders Bell */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setRemindersOpen((v) => !v);
                    setQuickMenuOpen(false);
                  }}
                  aria-label="Payment reminders"
                  className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <Bell className="h-4 w-4" />
                  {reminders.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[10px] font-bold text-white">
                      {reminders.length}
                    </span>
                  )}
                </button>
                {remindersOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-[18px] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-xl">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="font-display text-sm font-bold text-[var(--ink)]">
                        Payment Reminders
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setRemindersOpen(false);
                          handleNav('settings');
                        }}
                        className="text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                      >
                        Preferences
                      </button>
                    </div>
                    {reminders.length === 0 ? (
                      <p className="px-1 py-4 text-center text-xs text-[var(--ink-soft)]">
                        No payments due in your reminder window.
                      </p>
                    ) : (
                      <div className="max-h-72 space-y-2 overflow-y-auto">
                        {reminders.slice(0, 8).map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--bg)] p-2.5"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-[var(--ink)]">
                                {r.loan.name}
                              </div>
                              <div className="text-[11px] text-[var(--ink-soft)]">
                                {formatDisplayDate(r.dueDate, settings.dateFormat)} ·{' '}
                                {formatCurrency(r.amountDueCents, settings.currency)}
                              </div>
                            </div>
                            <PaymentStatusChip status={r.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Theme Toggle */}
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label="Toggle light or dark mode"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
              >
                {settings.themeMode === 'dark' ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            </div>
          </header>

          {/* Page Content */}
          <main className="mx-auto w-full max-w-[1060px] flex-1 px-4 pt-6 pb-24 md:px-10 md:pt-8 md:pb-16">
            <div className="pp-panel-enter">{children}</div>

            {/* Financial Disclaimer */}
            <footer className="mt-12 border-t border-[var(--line)] pt-5 text-[11.5px] leading-relaxed text-[var(--ink-soft)]">
              <p>
                <strong>Disclaimer:</strong> Payment Pocket is a personal financial
                organization and planning tool. Calculations are estimates and may
                differ from lender statements, actual accrued interest, fees and
                payoff quotes. Always verify payment allocation and payoff amounts
                with your lender or loan servicer.
              </p>
            </footer>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="no-print fixed right-0 bottom-0 left-0 z-30 flex items-center justify-around border-t border-[var(--line)] bg-[var(--surface)]/95 px-2 py-1.5 backdrop-blur-md md:hidden"
      >
        <button
          type="button"
          onClick={() => handleNav('overview')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10.5px] font-semibold ${
            activeRoute === 'overview'
              ? 'text-[var(--primary-strong)]'
              : 'text-[var(--ink-soft)]'
          }`}
        >
          <LayoutDashboard className="h-4 w-4" />
          Overview
        </button>
        <button
          type="button"
          onClick={() => handleNav('loans')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10.5px] font-semibold ${
            activeRoute === 'loans'
              ? 'text-[var(--primary-strong)]'
              : 'text-[var(--ink-soft)]'
          }`}
        >
          <Landmark className="h-4 w-4" />
          Loans
        </button>
        <button
          type="button"
          onClick={() => onQuickAction('record-payment')}
          className="-mt-4 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--primary-strong)] text-white shadow-lg"
          aria-label="Record Payment"
        >
          <Plus className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => handleNav('calendar')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10.5px] font-semibold ${
            activeRoute === 'calendar'
              ? 'text-[var(--primary-strong)]'
              : 'text-[var(--ink-soft)]'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          Calendar
        </button>
        <button
          type="button"
          onClick={() => handleNav('planner')}
          className={`flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[10.5px] font-semibold ${
            activeRoute === 'planner'
              ? 'text-[var(--primary-strong)]'
              : 'text-[var(--ink-soft)]'
          }`}
        >
          <TrendingDown className="h-4 w-4" />
          Payoff
        </button>
      </nav>
    </div>
  );
}
