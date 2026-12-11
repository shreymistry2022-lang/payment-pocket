import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Landmark,
  Users,
  Receipt,
  Zap,
  Tag,
  X,
  ArrowRight,
} from 'lucide-react';
import { HouseholdMember, Loan, PaymentRecord } from '../../types/finance';
import { AppRoute } from '../../types/nav';
import { formatCurrency, formatDisplayDate } from '../../lib/format';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  loans: Loan[];
  members: HouseholdMember[];
  payments: PaymentRecord[];
  currency: string;
  dateFormat: 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD';
  onNavigate: (route: AppRoute, loanId?: string) => void;
  onQuickAction: (
    action: 'add-loan' | 'record-payment' | 'extra-principal' | 'add-member'
  ) => void;
}

interface SearchItem {
  id: string;
  label: string;
  subtitle?: string;
  badge: string;
  icon: 'loan' | 'member' | 'payment' | 'action' | 'category' | 'view';
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  loans,
  members,
  payments,
  currency,
  dateFormat,
  onNavigate,
  onQuickAction,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const items = useMemo<SearchItem[]>(() => {
    const list: SearchItem[] = [
      {
        id: 'act-add-loan',
        label: 'Add a Loan',
        subtitle: 'Create a new installment loan or mortgage',
        badge: 'Action',
        icon: 'action',
        onSelect: () => {
          onClose();
          onQuickAction('add-loan');
        },
      },
      {
        id: 'act-record-pay',
        label: 'Record a Payment',
        subtitle: 'Log a scheduled, partial, or full payment',
        badge: 'Action',
        icon: 'action',
        onSelect: () => {
          onClose();
          onQuickAction('record-payment');
        },
      },
      {
        id: 'act-extra-principal',
        label: 'Add Extra Principal Payment',
        subtitle: 'Simulate or record an extra principal contribution',
        badge: 'Action',
        icon: 'action',
        onSelect: () => {
          onClose();
          onQuickAction('extra-principal');
        },
      },
      {
        id: 'act-add-member',
        label: 'Add Household Member',
        subtitle: 'Add a family member or co-borrower',
        badge: 'Action',
        icon: 'action',
        onSelect: () => {
          onClose();
          onQuickAction('add-member');
        },
      },
      {
        id: 'act-calendar',
        label: 'Open Payment Calendar',
        subtitle: 'View monthly due dates and obligations',
        badge: 'View',
        icon: 'view',
        onSelect: () => {
          onClose();
          onNavigate('calendar');
        },
      },
      {
        id: 'view-calculator',
        label: 'Monthly Installment Calculator',
        subtitle: 'Estimate monthly payments, interest & amortization',
        badge: 'View',
        icon: 'view',
        onSelect: () => {
          onClose();
          onNavigate('calculator');
        },
      },
      {
        id: 'view-planner',
        label: 'Open Payoff Planner',
        subtitle: 'Compare Snowball & Avalanche strategies',
        badge: 'View',
        icon: 'view',
        onSelect: () => {
          onClose();
          onNavigate('planner');
        },
      },
      {
        id: 'view-reports',
        label: 'Reports & Analytics',
        subtitle: 'Debt, interest, and CSV exports',
        badge: 'View',
        icon: 'view',
        onSelect: () => {
          onClose();
          onNavigate('reports');
        },
      },
    ];

    for (const loan of loans) {
      list.push({
        id: `loan-${loan.id}`,
        label: loan.name,
        subtitle: `${loan.lender} · ${loan.category} · ${formatCurrency(loan.currentBalanceCents, currency)}`,
        badge: 'Loan',
        icon: 'loan',
        onSelect: () => {
          onClose();
          onNavigate('loans', loan.id);
        },
      });
    }

    const categories = Array.from(new Set(loans.map((l) => l.category)));
    for (const cat of categories) {
      list.push({
        id: `cat-${cat}`,
        label: cat,
        subtitle: `${loans.filter((l) => l.category === cat).length} loan(s)`,
        badge: 'Category',
        icon: 'category',
        onSelect: () => {
          onClose();
          onNavigate('loans');
        },
      });
    }

    for (const member of members) {
      list.push({
        id: `mem-${member.id}`,
        label: member.name,
        subtitle: `${member.relationship}`,
        badge: 'Household',
        icon: 'member',
        onSelect: () => {
          onClose();
          onNavigate('household');
        },
      });
    }

    const loanById = new Map(loans.map((l) => [l.id, l]));
    for (const pay of payments.slice(0, 30)) {
      const loan = loanById.get(pay.loanId);
      list.push({
        id: `pay-${pay.id}`,
        label: `${loan?.name ?? 'Loan'} — ${formatCurrency(pay.amountPaidCents, currency)}`,
        subtitle: `${formatDisplayDate(pay.actualPaymentDate, dateFormat)} · ${pay.status}`,
        badge: 'Payment',
        icon: 'payment',
        onSelect: () => {
          onClose();
          onNavigate('payments');
        },
      });
    }

    return list;
  }, [loans, members, payments, currency, dateFormat, onClose, onNavigate, onQuickAction]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 10);
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
          item.badge.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [items, query]);

  if (!open) return null;

  const renderIcon = (type: SearchItem['icon']) => {
    switch (type) {
      case 'loan':
        return <Landmark className="h-4 w-4 text-[var(--primary-strong)]" />;
      case 'member':
        return <Users className="h-4 w-4 text-[var(--info)]" />;
      case 'payment':
        return <Receipt className="h-4 w-4 text-[var(--success)]" />;
      case 'category':
        return <Tag className="h-4 w-4 text-[var(--warning)]" />;
      case 'action':
        return <Zap className="h-4 w-4 text-[var(--primary-strong)]" />;
      default:
        return <ArrowRight className="h-4 w-4 text-[var(--ink-soft)]" />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 px-4 pt-20 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
    >
      <div
        className="w-full max-w-[540px] overflow-hidden rounded-[24px] border border-[var(--line)] bg-[var(--surface)] shadow-[0_20px_50px_rgba(0,0,0,0.18)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--line)] px-5 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--ink-soft)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search loans, lenders, members, payments, or actions..."
            className="w-full border-0 bg-transparent text-[14.5px] text-[var(--ink)] placeholder:text-[var(--ink-soft)] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--line)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-soft)] hover:bg-[var(--surface-alt)]"
          >
            Esc
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-full p-1 text-[var(--ink-soft)] hover:bg-[var(--surface-alt)] md:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[380px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--ink-soft)]">
              No matching loans, payments, members, or actions found.
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className="flex w-full items-center justify-between gap-3 rounded-[10px] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--surface-alt)]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg)]">
                    {renderIcon(item.icon)}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[13.5px] font-semibold text-[var(--ink)]">
                      {item.label}
                    </div>
                    {item.subtitle && (
                      <div className="truncate text-[12px] text-[var(--ink-soft)]">
                        {item.subtitle}
                      </div>
                    )}
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-[var(--bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-soft)]">
                  {item.badge}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
