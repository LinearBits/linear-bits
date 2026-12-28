import { describe, expect, it } from 'vitest';
import { formatMoney } from '@admin/lib/format';
import { formatAmount } from '@/surfaces/commerce/billing/catalog/pricingCatalog';
import { currencyExponent, minorToMajor } from '@linearbits/shared/billing/money';

describe('currency minor units', () => {
  it('matches the backend exponent table', () => {
    expect(currencyExponent('usd')).toBe(2);
    expect(currencyExponent('JPY')).toBe(0);
    expect(currencyExponent('kwd')).toBe(3);
    expect(currencyExponent(undefined)).toBe(2);
    expect(minorToMajor(1500, 'jpy')).toBe(1500);
    expect(minorToMajor(1500, 'usd')).toBe(15);
    expect(minorToMajor(1500, 'kwd')).toBe(1.5);
  });

  it('shows a ¥1,500 charge as ¥1,500, not ¥15', () => {
    expect(formatMoney(1500, { currency: 'jpy' })).toMatch(/1,500/);
    expect(formatMoney(1500, { currency: 'usd' })).toMatch(/15\.00/);
    expect(formatMoney(1500, { currency: 'jpy', style: 'code' })).toBe('1500 jpy');
    expect(formatAmount(1500, 'jpy')).toMatch(/1,500/);
    expect(formatAmount(1700, 'usd')).toBe('$17');
  });
});
