import { LoanStatus, PaymentStatus } from '../../types/finance';

export function PaymentStatusChip({ status }: { status: PaymentStatus }) {
  const cls =
    status === 'Paid' || status === 'Paid Ahead'
      ? 'pp-chip-success'
      : status === 'Overdue'
        ? 'pp-chip-danger'
        : status === 'Due Today' || status === 'Partially Paid'
          ? 'pp-chip-warning'
          : status === 'Upcoming'
            ? 'pp-chip-info'
            : 'pp-chip-neutral';

  return <span className={`pp-chip ${cls}`}>{status}</span>;
}

export function LoanStatusChip({ status }: { status: LoanStatus }) {
  const cls =
    status === 'Active'
      ? 'pp-chip-success'
      : status === 'Paid Off'
        ? 'pp-chip-info'
        : status === 'Deferred' || status === 'Paused'
          ? 'pp-chip-warning'
          : 'pp-chip-neutral';

  return <span className={`pp-chip ${cls}`}>{status}</span>;
}
