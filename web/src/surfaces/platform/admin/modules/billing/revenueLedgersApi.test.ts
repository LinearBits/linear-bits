import { describe, expect, it } from 'vitest';
import { ledgerSinceParam } from './revenueLedgersApi';

describe('ledgerSinceParam', () => {
  it('sends a picked day as the instant it starts in local time', () => {
    expect(ledgerSinceParam('2026-12-01')).toBe(new Date(2026, 11, 1).toISOString());
  });

  it('passes empty, impossible and full timestamps through', () => {
    expect(ledgerSinceParam(undefined)).toBeUndefined();
    expect(ledgerSinceParam('')).toBe('');
    expect(ledgerSinceParam('2026-02-31')).toBe('2026-02-31');
    expect(ledgerSinceParam('2026-12-01T08:00:00Z')).toBe('2026-12-01T08:00:00Z');
  });
});
