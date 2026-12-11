import { splitCurrencyParts } from '../../lib/format';

interface MoneyDisplayProps {
  cents: number;
  currency?: string;
  showCents?: boolean;
  className?: string;
}

export function MoneyDisplay({
  cents,
  currency = 'USD',
  showCents = true,
  className = '',
}: MoneyDisplayProps) {
  const { prefix, whole, centsPart } = splitCurrencyParts(cents, currency);
  return (
    <span className={`num ${className}`}>
      {prefix}
      {whole}
      {showCents && centsPart ? <span className="cents">{centsPart}</span> : null}
    </span>
  );
}
