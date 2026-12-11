import { useMemo, useState } from 'react';
import { Plus, Trash2, UserCheck, Users } from 'lucide-react';
import {
  HOUSEHOLD_RELATIONSHIPS,
  HouseholdMember,
  Loan,
  UserSettings,
} from '../types/finance';
import {
  ScheduledInstallmentItem,
  deleteMember,
  ensureActiveHousehold,
  saveMember,
} from '../hooks/useAppData';
import { formatCurrency } from '../lib/format';
import { MoneyDisplay } from '../components/ui/MoneyDisplay';

interface HouseholdPageProps {
  members: HouseholdMember[];
  loans: Loan[];
  scheduledInstallments: ScheduledInstallmentItem[];
  settings: UserSettings;
  isSample: boolean;
  onSelectLoan: (loanId: string) => void;
}

const AVATAR_COLORS = [
  '#1e7e68',
  '#3d6fa6',
  '#b87314',
  '#8f5fa8',
  '#c24258',
  '#2e7d4b',
];

export function HouseholdPage({
  members,
  loans,
  scheduledInstallments,
  settings,
  isSample,
  onSelectLoan,
}: HouseholdPageProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string>('Everyone');
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState<string>('Self');
  const [customRel, setCustomRel] = useState('');
  const [notes, setNotes] = useState('');

  const activeLoans = useMemo(
    () => loans.filter((l) => l.status === 'Active' || l.status === 'Upcoming'),
    [loans]
  );

  const memberStats = useMemo(() => {
    return members.map((m) => {
      const memberLoans = activeLoans.filter((l) => l.primaryMemberId === m.id);
      const totalDebtCents = memberLoans.reduce(
        (s, l) => s + l.currentBalanceCents,
        0
      );
      const monthlyCents = memberLoans.reduce(
        (s, l) => s + l.totalMonthlyPaymentCents,
        0
      );
      const origCents = memberLoans.reduce(
        (s, l) => s + l.originalPrincipalCents,
        0
      );
      const progressPct =
        origCents > 0
          ? Math.min(
              100,
              Math.round(((origCents - totalDebtCents) / origCents) * 100)
            )
          : 0;
      const upcomingCount = scheduledInstallments.filter(
        (i) => i.loan.primaryMemberId === m.id
      ).length;

      return {
        member: m,
        loans: memberLoans,
        totalDebtCents,
        monthlyCents,
        progressPct,
        upcomingCount,
      };
    });
  }, [members, activeLoans, scheduledInstallments]);

  const totalHouseholdDebtCents = useMemo(
    () => activeLoans.reduce((s, l) => s + l.currentBalanceCents, 0),
    [activeLoans]
  );

  const totalHouseholdMonthlyCents = useMemo(
    () => activeLoans.reduce((s, l) => s + l.totalMonthlyPaymentCents, 0),
    [activeLoans]
  );

  const handleAddMember = async () => {
    if (!name.trim()) return;
    const householdId = await ensureActiveHousehold(isSample);
    const rel =
      relationship === '__custom__' && customRel.trim()
        ? customRel.trim()
        : relationship;
    const initials = name
      .trim()
      .split(/\s+/)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('')
      .slice(0, 2);

    await saveMember({
      id: `member-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      householdId,
      name: name.trim(),
      relationship: rel,
      initials: initials || 'HM',
      avatarColor: AVATAR_COLORS[members.length % AVATAR_COLORS.length],
      notes: notes.trim() || undefined,
      isActive: true,
      isSample,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setNotes('');
    setCustomRel('');
    setShowAddForm(false);
  };

  const displayedStats =
    selectedMemberId === 'Everyone'
      ? memberStats
      : memberStats.filter((s) => s.member.id === selectedMemberId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-[var(--ink)]">
            Household &amp; Family Members
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">
            Organize loans and monthly payment responsibilities across your
            household.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="pp-btn pp-btn-primary"
        >
          <Plus className="h-4 w-4" />
          Add Member
        </button>
      </div>

      {/* Add Member Form */}
      {showAddForm && (
        <section className="pp-card space-y-4 p-6">
          <h2 className="font-display text-lg font-bold text-[var(--ink)]">
            Add Household Member
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                Name *
              </label>
              <input
                type="text"
                className="pp-input"
                placeholder="e.g., Sarah, Dad"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                Relationship
              </label>
              <select
                className="pp-select"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
              >
                {HOUSEHOLD_RELATIONSHIPS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
                <option value="__custom__">Custom Relationship...</option>
              </select>
            </div>
            {relationship === '__custom__' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Custom Relationship
                </label>
                <input
                  type="text"
                  className="pp-input"
                  placeholder="e.g., Partner, Aunt"
                  value={customRel}
                  onChange={(e) => setCustomRel(e.target.value)}
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink)]">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  className="pp-input"
                  placeholder="Optional note"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="pp-btn pp-btn-ghost"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleAddMember}
              className="pp-btn pp-btn-primary"
            >
              Save Member
            </button>
          </div>
        </section>
      )}

      {/* Household Summary + View Filter */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="pp-stat-card">
          <div className="text-xs font-semibold text-[var(--ink-soft)]">
            Total Household Debt
          </div>
          <div className="font-display mt-1 text-2xl font-bold text-[var(--ink)]">
            <MoneyDisplay
              cents={totalHouseholdDebtCents}
              currency={settings.currency}
            />
          </div>
        </div>
        <div className="pp-stat-card">
          <div className="text-xs font-semibold text-[var(--ink-soft)]">
            Combined Monthly Payments
          </div>
          <div className="font-display mt-1 text-2xl font-bold text-[var(--primary-strong)]">
            <MoneyDisplay
              cents={totalHouseholdMonthlyCents}
              currency={settings.currency}
            />
          </div>
        </div>
        <div className="pp-stat-card flex flex-col justify-center">
          <label className="mb-1 text-xs font-semibold text-[var(--ink-soft)]">
            Filter View (Personal / Household)
          </label>
          <select
            className="pp-select"
            value={selectedMemberId}
            onChange={(e) => setSelectedMemberId(e.target.value)}
          >
            <option value="Everyone">Everyone (Household View)</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.relationship})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Member Cards */}
      {displayedStats.length === 0 ? (
        <div className="pp-card p-10 text-center text-sm text-[var(--ink-soft)]">
          <Users className="mx-auto mb-3 h-8 w-8 text-[var(--ink-soft)]" />
          No household members added yet. Click &ldquo;Add Member&rdquo; to
          organize family loans.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {displayedStats.map(({ member, loans: mLoans, totalDebtCents, monthlyCents, progressPct }) => (
            <div key={member.id} className="pp-entity-card space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                    style={{ backgroundColor: member.avatarColor }}
                  >
                    {member.initials}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                        {member.name}
                      </h3>
                      <span className="pp-chip pp-chip-neutral">
                        {member.relationship}
                      </span>
                    </div>
                    {member.notes && (
                      <p className="text-xs text-[var(--ink-soft)]">
                        {member.notes}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      saveMember({ ...member, isActive: !member.isActive })
                    }
                    className="pp-btn pp-btn-ghost pp-btn-sm"
                    title="Toggle active status"
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    {member.isActive ? 'Active' : 'Inactive'}
                  </button>
                  {mLoans.length === 0 && (
                    <button
                      type="button"
                      onClick={() => deleteMember(member.id)}
                      className="rounded-full p-1.5 text-[var(--ink-soft)] hover:text-[var(--danger)]"
                      aria-label="Delete member"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-[12px] bg-[var(--bg)] p-3 text-xs">
                <div>
                  <div className="text-[var(--ink-soft)]">
                    Outstanding Debt
                  </div>
                  <div className="font-display num mt-0.5 text-base font-bold text-[var(--ink)]">
                    {formatCurrency(totalDebtCents, settings.currency)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[var(--ink-soft)]">
                    Monthly Obligation
                  </div>
                  <div className="font-display num mt-0.5 text-base font-bold text-[var(--primary-strong)]">
                    {formatCurrency(monthlyCents, settings.currency)}/mo
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px] font-semibold text-[var(--ink-soft)]">
                  <span>Payoff Progress</span>
                  <span>{progressPct}%</span>
                </div>
                <div className="pp-progress-track">
                  <div
                    className="pp-progress-fill"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[var(--line)] pt-3">
                <div className="text-[11px] font-bold uppercase text-[var(--ink-soft)]">
                  Assigned Loans ({mLoans.length})
                </div>
                {mLoans.length === 0 ? (
                  <p className="text-xs text-[var(--ink-soft)]">
                    No active loans assigned.
                  </p>
                ) : (
                  mLoans.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => onSelectLoan(l.id)}
                      className="flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg)]"
                    >
                      <span className="font-semibold text-[var(--ink)]">
                        {l.name}
                      </span>
                      <span className="num text-[var(--ink-soft)]">
                        {formatCurrency(l.totalMonthlyPaymentCents, settings.currency)}
                        /mo · Bal{' '}
                        {formatCurrency(l.currentBalanceCents, settings.currency, false)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
