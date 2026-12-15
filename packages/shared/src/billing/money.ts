/**
 * Minor-unit digits Stripe uses per currency, mirroring `currencyExponent` in
 * backend/internal/domains/commerce/billing/support_ops.go. Amounts arrive in minor units, so
 * dividing a JPY or KWD amount by 100 showed it 100× too small or 10× too large.
 * Anything not listed is two-decimal.
 */
const CURRENCY_EXPONENT: Readonly<Record<string, number>> = {
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  MGA: 0,
  PYG: 0,
  RWF: 0,
  UGX: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
  BHD: 3,
  JOD: 3,
  KWD: 3,
  OMR: 3,
  TND: 3,
};

export function currencyExponent(currency: string | null | undefined): number {
  return CURRENCY_EXPONENT[(currency ?? '').trim().toUpperCase()] ?? 2;
}

/** A Stripe minor-unit amount in major units (cents → dollars, yen → yen). */
export function minorToMajor(minor: number, currency: string | null | undefined): number {
  return minor / 10 ** currencyExponent(currency);
}

const formatters = new Map<string, Intl.NumberFormat>();

/**
 * A minor-unit amount as a localized currency string. `trimWhole` drops the
 * fraction digits of a whole amount ($29, not $29.00), as price cards show it.
 */
export function formatMinorAmount(
  minor: number,
  currency: string | null | undefined = 'usd',
  { trimWhole = false }: { trimWhole?: boolean } = {},
): string {
  const code = (currency || 'usd').trim().toUpperCase();
  const digits = currencyExponent(code);
  const amount = Number.isFinite(minor) ? minor / 10 ** digits : 0;
  const fraction = trimWhole && Number.isInteger(amount) ? 0 : digits;
  const key = `${code}:${fraction}`;
  let fmt = formatters.get(key);
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: fraction,
        maximumFractionDigits: fraction,
      });
    } catch {
      // A malformed currency code throws RangeError; one odd row must not take
      // a billing page down.
      return `${amount.toFixed(fraction)} ${code}`;
    }
    formatters.set(key, fmt);
  }
  return fmt.format(amount);
}
