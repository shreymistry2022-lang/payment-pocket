import { useEffect, useState } from 'react';
import { AppRoute } from './types/nav';
import { Loan, PaymentRecord } from './types/finance';
import {
  ScheduledInstallmentItem,
  updateSettings,
  useAppData,
} from './hooks/useAppData';
import { clearSampleHousehold, loadSampleHousehold } from './db/sampleData';
import { AppShell } from './components/layout/AppShell';
import { CommandPalette } from './components/ui/CommandPalette';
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
    </>
  );
}

export default App;
