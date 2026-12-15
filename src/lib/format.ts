export function toCents(dollars: number | string): number {
  const num = typeof dollars === 'string' ? parseFloat(dollars) : dollars;
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatCurrency(
  cents: number,
  currency = 'USD',
  includeCents = true
): string {
  const safeCents = Number.isFinite(cents) ? cents : 0;
  const value = safeCents / 100;
  try {
    if (!includeCents) {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(value);
    }
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
    }).format(value);
  } catch {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  }
}

export function splitCurrencyParts(
  cents: number,
  currency = 'USD'
): { prefix: string; whole: string; centsPart: string } {
  const formatted = formatCurrency(cents, currency, true);
  const dotIdx = formatted.lastIndexOf('.');
  if (dotIdx === -1) {
    return { prefix: '', whole: formatted, centsPart: '' };
  }
  const match = formatted.match(/^(-?[^\d]*)(.*)$/);
  const prefix = match ? match[1] : '';
  const rest = match ? match[2] : formatted;
  const restDot = rest.lastIndexOf('.');
  if (restDot === -1) {
    return { prefix, whole: rest, centsPart: '' };
  }
  return {
    prefix,
    whole: rest.slice(0, restDot),
    centsPart: rest.slice(restDot),
  };
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1Based: number): number {
  if (month1Based === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  if ([4, 6, 9, 11].includes(month1Based)) {
    return 30;
  }
  return 31;
}

export function parseISODate(iso: string): { year: number; month: number; day: number } {
  const parts = iso.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    const now = new Date();
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    };
  }
  return { year: parts[0], month: parts[1], day: parts[2] };
}

export function formatISODate(year: number, month1Based: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month1Based).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Adds months while preserving an anchor due day (e.g. 29th, 30th, 31st).
 * Clamps to the last day of shorter months (e.g. Feb 28/29) without losing the anchor.
 */
export function addMonthsWithAnchorDay(
  baseIso: string,
  monthsToAdd: number,
  anchorDay?: number
): string {
  const { year, month, day } = parseISODate(baseIso);
  const targetAnchor = anchorDay ?? day;
  const zeroBasedMonth = month - 1 + monthsToAdd;
  const newYear = year + Math.floor(zeroBasedMonth / 12);
  const newMonth = ((zeroBasedMonth % 12) + 12) % 12 + 1;
  const maxDay = daysInMonth(newYear, newMonth);
  const clampedDay = Math.min(Math.max(1, targetAnchor), maxDay);
  return formatISODate(newYear, newMonth, clampedDay);
}

export function addDaysISO(iso: string, days: number): string {
  const { year, month, day } = parseISODate(iso);
  const dt = new Date(Date.UTC(year, month - 1, day + days));
  return formatISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysISO(fromIso: string, toIso: string): number {
  const a = parseISODate(fromIso);
  const b = parseISODate(toIso);
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / (1000 * 60 * 60 * 24));
}

export function todayISO(): string {
  const now = new Date();
  return formatISODate(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function formatDisplayDate(
  iso: string,
  format: 'MM/DD/YYYY' | 'DD/MM/YYYY' | 'YYYY-MM-DD' = 'MM/DD/YYYY'
): string {
  if (!iso) return '';
  const { year, month, day } = parseISODate(iso);
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const yyyy = String(year).padStart(4, '0');
  if (format === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (format === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  return `${mm}/${dd}/${yyyy}`;
}

export function formatMonthYear(iso: string): string {
  if (!iso) return '';
  const { year, month } = parseISODate(iso);
  const dt = new Date(year, month - 1, 1);
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function getGreeting(hour = new Date().getHours()): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
