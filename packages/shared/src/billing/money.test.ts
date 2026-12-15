import { describe, expect, it } from 'vitest';
import { formatMinorAmount, minorToMajor } from './money';

describe('formatMinorAmount', () => {
  it('uses the currency minor-unit exponent, not a flat /100', () => {
    expect(formatMinorAmount(980, 'jpy')).toMatch(/980/);
    expect(formatMinorAmount(980, 'jpy')).not.toMatch(/9\.8/);
    expect(formatMinorAmount(1500, 'usd')).toMatch(/15\.00/);
    expect(formatMinorAmount(1500, 'kwd')).toMatch(/1\.500/);
    expect(minorToMajor(980, 'JPY')).toBe(980);
  });

  it('trims the fraction of a whole amount only when asked', () => {
    expect(formatMinorAmount(600, 'usd', { trimWhole: true })).toMatch(/^\$6$/);
    expect(formatMinorAmount(650, 'usd', { trimWhole: true })).toMatch(/6\.50/);
  });

  it('survives a malformed currency code', () => {
    expect(formatMinorAmount(1500, 'not-a-code')).toBe('15.00 NOT-A-CODE');
  });
});
