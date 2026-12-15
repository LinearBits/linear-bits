import { describe, expect, it } from 'vitest';
import { durationLabel } from './sessionFormat';

const START = '2026-10-16T10:00:00.000Z';
const after = (ms: number) => new Date(Date.parse(START) + ms).toISOString();

describe('durationLabel', () => {
  it('formats seconds, minutes, and hours', () => {
    expect(durationLabel(START, after(42_000))).toBe('42s');
    expect(durationLabel(START, after(25 * 60_000))).toBe('25m');
    expect(durationLabel(START, after(150 * 60_000))).toBe('2h 30m');
    expect(durationLabel('—', START)).toBe('—');
  });

  it('moves to minutes when seconds round up to 60', () => {
    expect(durationLabel(START, after(59_600))).toBe('1m');
  });

  it('handles null, undefined, empty, and dash strings safely', () => {
    expect(durationLabel(null, START)).toBe('—');
    expect(durationLabel(START, null)).toBe('—');
    expect(durationLabel(undefined, START)).toBe('—');
    expect(durationLabel(START, undefined)).toBe('—');
    expect(durationLabel('', '')).toBe('—');
    expect(durationLabel('—', '—')).toBe('—');
  });
});
