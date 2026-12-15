export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
}

const POPULAR_CODES = [
  'USD',
  'EUR',
  'GBP',
  'CAD',
  'AUD',
  'INR',
  'JPY',
  'CNY',
  'CHF',
  'SGD',
  'NZD',
  'AED',
];

const FALLBACK_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$' },
  { code: 'EUR', name: 'Euro', symbol: '€' },
  { code: 'GBP', name: 'British Pound', symbol: '£' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥' },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF' },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$' },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$' },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED' },
];

function getCurrencySymbol(code: string): string {
  try {
    const parts = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value || code;
  } catch {
    return code;
  }
}

function buildAllCurrencies(): CurrencyOption[] {
  try {
    const intlAny = Intl as unknown as {
      supportedValuesOf?: (key: string) => string[];
      DisplayNames?: new (
        locales: string[],
        options: { type: string }
      ) => { of: (code: string) => string | undefined };
    };

    if (typeof intlAny.supportedValuesOf !== 'function') {
      return FALLBACK_CURRENCIES;
    }

    const codes = intlAny.supportedValuesOf('currency');
    const displayNames =
      typeof intlAny.DisplayNames === 'function'
        ? new intlAny.DisplayNames(['en'], { type: 'currency' })
        : null;

    const all: CurrencyOption[] = codes.map((code) => ({
      code,
      name: displayNames?.of(code) || code,
      symbol: getCurrencySymbol(code),
    }));

    const popularSet = new Set(POPULAR_CODES);
    const popular = POPULAR_CODES.map((c) =>
      all.find((item) => item.code === c)
    ).filter((x): x is CurrencyOption => Boolean(x));

    const rest = all
      .filter((item) => !popularSet.has(item.code))
      .sort((a, b) => a.code.localeCompare(b.code));

    return [...popular, ...rest];
  } catch {
    return FALLBACK_CURRENCIES;
  }
}

export const SUPPORTED_CURRENCIES: CurrencyOption[] = buildAllCurrencies();
