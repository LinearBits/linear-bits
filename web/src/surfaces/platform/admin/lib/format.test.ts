import { describe, expect, it } from 'vitest';
import { READABLE_DATE_TIME, dateTimeFormat, formatDateTime, formatMoney, pct } from './format';

const iso = '2026-08-16T13:05:09Z';

describe('formatDateTime', () => {
  it('matches Date#toLocaleString byte for byte, invalid input included', () => {
    expect(formatDateTime(iso)).toBe(new Date(iso).toLocaleString());
    expect(formatDateTime('2026-01-01')).toBe(new Date('2026-01-01').toLocaleString());
    expect(formatDateTime('garbage')).toBe(new Date('garbage').toLocaleString());
  });

  it('formats with options through one cached formatter', () => {
    expect(formatDateTime(iso, READABLE_DATE_TIME)).toBe(
      new Intl.DateTimeFormat(undefined, READABLE_DATE_TIME).format(new Date(iso)),
    );
    const short = { day: 'numeric', month: 'short', year: 'numeric' } as const;
    expect(formatDateTime(iso, short)).toBe(new Date(iso).toLocaleDateString(undefined, short));
    expect(dateTimeFormat(READABLE_DATE_TIME)).toBe(dateTimeFormat({ ...READABLE_DATE_TIME }));
    expect(() => dateTimeFormat({ timeZone: 'Nowhere/Bogus' })).toThrow(RangeError);
  });
});

describe('formatMoney', () => {
  it('renders whole dollars with a plain sign by default', () => {
    expect(formatMoney(123456)).toBe(
      `$${(1234.56).toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
    );
    // The sign leads the symbol — a negative margin read "$-5" — and an amount
    // that rounds to nothing is not signed.
    expect(formatMoney(-500)).toBe('-$5');
    expect(formatMoney(-123456)).toBe(
      `-$${(1234.56).toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
    );
    expect(formatMoney(-40)).toBe('$0');
  });

  it('renders a currency in the locale style and falls back on a code Intl rejects', () => {
    expect(formatMoney(1234, { currency: 'usd' })).toBe(
      new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(12.34),
    );
    expect(formatMoney(1234, { currency: 'nope' })).toBe('12.34 NOPE');
    expect(formatMoney(1234, { currency: 'usd', style: 'code' })).toBe('12.34 usd');
    expect(formatMoney(0, { currency: 'USD', style: 'code' })).toBe('0.00 USD');
  });
});

describe('pct', () => {
  it('rounds a ratio to a whole percentage', () => {
    expect(pct(0.256)).toBe('26%');
    expect(pct(1)).toBe('100%');
  });
});
