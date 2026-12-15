import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { AppRoute } from './types/nav';
import { Loan, PaymentRecord } from './types/finance';
import {
  ScheduledInstallmentItem,
  updateSettings,
  useAppData,
} from './hooks/useAppData';
import {
  DEMO_BUY_URL,
  DEMO_MAX_CHANGES,
  IS_DEMO_MODE,
  subscribeDemoChanges,
} from './lib/demoMode';
import { clearSampleHousehold, loadSampleHousehold } from './db/sampleData';
import { AppShell } from './components/layout/AppShell';
import { CommandPalette } from './components/ui/CommandPalette';
import { GuidedTourModal } from './components/ui/GuidedTourModal';
import { LoanFormModal } from './components/modals/LoanFormModal';
import { RecordPaymentModal } from './components/modals/RecordPaymentModal';
import { OverviewPage } from './pages/OverviewPage';
import { LoansPage } from './pages/LoansPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { CalendarPage } from './pages/CalendarPage';
import { CalculatorPage } from './pages/CalculatorPage';
import { PayoffPlannerPage } from './pages/PayoffPlannerPage';
import { HouseholdPage } from './pages/HouseholdPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const {
    settings,
    members,
    loans,
    rateHistory,
    payments,
    revolvingAccounts,
    loanSchedules,
    scheduledInstallments,
    activeReminders,
    isSample,
  } = useAppData();

  const [activeRoute, setActiveRoute] = useState<AppRoute>('overview');
  const [selectedLoanId, setSelectedLoanId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  // Modals
  const [loanModalOpen, setLoanModalOpen] = useState(false);
  const [editingLoan, setEditingLoan] = useState<Loan | undefined>(undefined);

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [preselectedInstallment, setPreselectedInstallment] = useState<
    ScheduledInstallmentItem | undefined
  >(undefined);
  const [editingPayment, setEditingPayment] = useState<
    PaymentRecord | undefined
  >(undefined);
  const [tourOpen, setTourOpen] = useState(false);
  const [demoLimitModalOpen, setDemoLimitModalOpen] = useState(false);

  useEffect(() => {
    if (!IS_DEMO_MODE) return;
    return subscribeDemoChanges((_, limitReached) => {
      if (limitReached) setDemoLimitModalOpen(true);
    });
  }, []);

  // Global Cmd/Ctrl + K
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleNavigate = (route: AppRoute, loanId?: string) => {
    setActiveRoute(route);
    if (route === 'loans') {
      setSelectedLoanId(loanId ?? null);
    } else {
      setSelectedLoanId(null);
    }
  };

  const handleOpenAddLoan = () => {
    setEditingLoan(undefined);
    setLoanModalOpen(true);
  };

  const handleOpenEditLoan = (loan: Loan) => {
    setEditingLoan(loan);
    setLoanModalOpen(true);
  };

  const handleOpenRecordPayment = (installment?: ScheduledInstallmentItem) => {
    setEditingPayment(undefined);
    setPreselectedInstallment(installment);
    setPaymentModalOpen(true);
  };

  const handleOpenEditPayment = (payment: PaymentRecord) => {
    setPreselectedInstallment(undefined);
    setEditingPayment(payment);
    setPaymentModalOpen(true);
  };

  const handleQuickAction = (
    action: 'add-loan' | 'record-payment' | 'extra-principal' | 'add-member'
  ) => {
    if (action === 'add-loan') handleOpenAddLoan();
    else if (action === 'record-payment') handleOpenRecordPayment();
    else if (action === 'extra-principal') handleNavigate('planner');
    else if (action === 'add-member') handleNavigate('household');
  };

  const handleToggleSampleMode = async (enable: boolean) => {
    if (enable) {
      await loadSampleHousehold();
    } else {
      await clearSampleHousehold();
    }
    setSelectedLoanId(null);
  };

  const handleToggleTheme = () => {
    const nextMode = settings.themeMode === 'dark' ? 'light' : 'dark';
    updateSettings({ themeMode: nextMode });
  };

  const handleAddCustomCategory = (cat: string) => {
    if (!settings.customCategories.includes(cat)) {
      updateSettings({
        customCategories: [...settings.customCategories, cat],
      });
    }
  };

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={(r) => handleNavigate(r)}
        settings={settings}
        onToggleTheme={handleToggleTheme}
        onOpenSearch={() => setSearchOpen(true)}
        onQuickAction={handleQuickAction}
        onToggleSampleMode={handleToggleSampleMode}
        onStartTour={() => setTourOpen(true)}
        onChangeCurrency={(currency) => updateSettings({ currency })}
        reminders={activeReminders}
      >
        {activeRoute === 'overview' && (
          <OverviewPage
            settings={settings}
            loans={loans}
            members={members}
            payments={payments}
            loanSchedules={loanSchedules}
            scheduledInstallments={scheduledInstallments}
            onNavigate={handleNavigate}
            onAddLoan={handleOpenAddLoan}
            onRecordPayment={handleOpenRecordPayment}
            onLoadSample={() => handleToggleSampleMode(true)}
            onStartTour={() => setTourOpen(true)}
          />
        )}

        {activeRoute === 'loans' && (
          <LoansPage
            loans={loans}
            members={members}
            payments={payments}
            rateHistory={rateHistory}
            loanSchedules={loanSchedules}
            scheduledInstallments={scheduledInstallments}
            revolvingAccounts={revolvingAccounts}
            selectedLoanId={selectedLoanId}
            onSelectLoan={setSelectedLoanId}
            onAddLoan={handleOpenAddLoan}
            onEditLoan={handleOpenEditLoan}
            onRecordPayment={handleOpenRecordPayment}
            onEditPayment={handleOpenEditPayment}
            onOpenPayoffPlanner={() => handleNavigate('planner')}
            settings={settings}
            isSample={isSample}
          />
        )}

        {activeRoute === 'payments' && (
          <PaymentsPage
            loans={loans}
            members={members}
            payments={payments}
            scheduledInstallments={scheduledInstallments}
            settings={settings}
            onRecordPayment={handleOpenRecordPayment}
            onEditPayment={handleOpenEditPayment}
          />
        )}

        {activeRoute === 'calendar' && (
          <CalendarPage
            loans={loans}
            members={members}
            payments={payments}
            loanSchedules={loanSchedules}
            settings={settings}
            onRecordPayment={handleOpenRecordPayment}
          />
        )}

        {activeRoute === 'calculator' && (
          <CalculatorPage
            settings={settings}
            onAddLoanFromCalc={handleOpenAddLoan}
          />
        )}

        {activeRoute === 'planner' && (
          <PayoffPlannerPage
            loans={loans}
            rateHistory={rateHistory}
            settings={settings}
            initialLoanId={selectedLoanId ?? undefined}
          />
        )}

        {activeRoute === 'household' && (
          <HouseholdPage
            members={members}
            loans={loans}
            scheduledInstallments={scheduledInstallments}
            settings={settings}
            isSample={isSample}
            onSelectLoan={(id) => handleNavigate('loans', id)}
          />
        )}

        {activeRoute === 'reports' && (
          <ReportsPage
            loans={loans}
            members={members}
            payments={payments}
            loanSchedules={loanSchedules}
            settings={settings}
          />
        )}

        {activeRoute === 'settings' && (
          <SettingsPage
            settings={settings}
            onToggleSampleMode={handleToggleSampleMode}
          />
        )}
      </AppShell>

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        loans={loans}
        members={members}
        payments={payments}
        currency={settings.currency}
        dateFormat={settings.dateFormat}
        onNavigate={handleNavigate}
        onQuickAction={handleQuickAction}
      />

      <GuidedTourModal
        open={tourOpen}
        onClose={() => setTourOpen(false)}
        onNavigate={(r) => handleNavigate(r)}
      />

      <LoanFormModal
        open={loanModalOpen}
        onClose={() => setLoanModalOpen(false)}
        existingLoan={editingLoan}
        members={members}
        customCategories={settings.customCategories}
        onAddCustomCategory={handleAddCustomCategory}
        isSample={isSample}
        currency={settings.currency}
      />

      <RecordPaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        loans={loans}
        members={members}
        preselectedLoanId={selectedLoanId ?? undefined}
        preselectedInstallment={preselectedInstallment}
        editingPayment={editingPayment}
        isSample={isSample}
        currency={settings.currency}
      />

      {/* Demo Limit Reached Modal */}
      {demoLimitModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={() => setDemoLimitModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Demo limit reached"
        >
          <div
            className="pp-card w-full max-w-md space-y-4 p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDemoLimitModalOpen(false)}
                aria-label="Close"
                className="rounded-full p-1 text-[var(--ink-soft)] hover:bg-[var(--surface-alt)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--success-bg)] text-[var(--primary-strong)]">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="font-display text-2xl font-bold text-[var(--ink)]">
              You&apos;ve Used All {DEMO_MAX_CHANGES} Free Demo Changes
            </h2>
            <p className="text-sm text-[var(--ink-soft)]">
              Get the full version of <strong>Payment Pocket</strong> for
              unlimited loans, payments, encrypted backups, and the offline
              desktop edition.
            </p>
            <div className="flex flex-col gap-2 pt-2">
              <a
                href={DEMO_BUY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="pp-btn pp-btn-primary w-full"
              >
                Get the Full App →
              </a>
              <button
                type="button"
                onClick={() => setDemoLimitModalOpen(false)}
                className="pp-btn pp-btn-ghost w-full"
              >
                Continue Exploring (Read-Only)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
