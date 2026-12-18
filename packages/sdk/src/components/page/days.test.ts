import { describe, expect, it } from 'vitest';
import { dayAxisLabel, dayLongLabel } from './days';

describe('days label guards', () => {
  it('returns empty strings instead of throwing RangeError for invalid or non-day inputs', () => {
    for (const invalid of ['', '2026-12-01 00:00', '2026-02-31', 'not-a-date']) {
      expect(dayLongLabel(invalid)).toBe('');
      expect(dayAxisLabel(invalid, 7)).toBe('');
      expect(dayAxisLabel(invalid, 30)).toBe('');
    }
    expect(dayLongLabel('2026-12-01')).not.toBe('');
    expect(dayAxisLabel('2026-12-01', 7)).not.toBe('');
  });
});
