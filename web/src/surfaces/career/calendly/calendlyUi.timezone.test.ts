import { describe, expect, it } from 'vitest';
import {
  formatTimeInZone,
  groupSlotsByDay,
  isValidIanaTimezone,
  minutesToHHMM,
} from './calendlyUi';

describe('isValidIanaTimezone', () => {
  it('accepts common IANA zones', () => {
    expect(isValidIanaTimezone('UTC')).toBe(true);
    expect(isValidIanaTimezone('America/New_York')).toBe(true);
  });

  it('rejects empty and garbage values', () => {
    expect(isValidIanaTimezone('')).toBe(false);
    expect(isValidIanaTimezone('Not/AZone')).toBe(false);
    expect(isValidIanaTimezone('definitely-not-a-timezone')).toBe(false);
  });
});

describe('minutesToHHMM', () => {
  it('never emits invalid 24:00 for a native time input', () => {
    expect(minutesToHHMM(1440)).toBe('23:59');
    expect(minutesToHHMM(540)).toBe('09:00');
  });
});

describe('zoned formatting', () => {
  // A year-long booking window is thousands of slots; building a zoned
  // formatter per slot blocked the main thread for ~100 ms on load.
  it('groups slots with one formatter per zone, not one per slot', () => {
    const zone = 'Pacific/Chatham';
    const start = Date.UTC(2026, 0, 5, 20);
    const slots = Array.from({ length: 96 }, (_, i) => {
      const at = start + i * 30 * 60_000;
      return {
        startUtc: new Date(at).toISOString(),
        endUtc: new Date(at + 30 * 60_000).toISOString(),
      };
    });
    const dayKey = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: zone,
    });
    const expectedKeys = [...new Set(slots.map((s) => dayKey.format(new Date(s.startUtc))))];

    // A counting proxy rather than `vi.spyOn`: the spy constructs through its
    // own new.target, and the resulting formatter silently drops `timeZone`.
    const descriptor = Object.getOwnPropertyDescriptor(Intl, 'DateTimeFormat')!;
    let constructed = 0;
    const counting = new Proxy(Intl.DateTimeFormat, {
      construct(target, args: ConstructorParameters<typeof Intl.DateTimeFormat>) {
        constructed += 1;
        return new target(...args);
      },
    });
    Object.defineProperty(Intl, 'DateTimeFormat', { ...descriptor, value: counting });
    let groups: ReturnType<typeof groupSlotsByDay>;
    try {
      groups = groupSlotsByDay(slots, zone);
    } finally {
      Object.defineProperty(Intl, 'DateTimeFormat', descriptor);
    }

    expect(groups.map((group) => group.key)).toEqual(expectedKeys);
    expect(groups.reduce((total, group) => total + group.slots.length, 0)).toBe(slots.length);
    // One for the day key, one for the day label.
    expect(constructed).toBeLessThanOrEqual(2);
  });

  it('keeps falling back for an invalid zone rather than caching the failure', () => {
    const iso = '2026-01-05T15:30:00.000Z';
    const local = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(
      new Date(iso),
    );
    expect(formatTimeInZone(iso, 'Not/AZone')).toBe(local);
    expect(formatTimeInZone(iso, 'Not/AZone')).toBe(local);
  });

  it('reuses recent formatters while releasing older zones', () => {
    const zones = Intl.supportedValuesOf('timeZone').slice(0, 65);
    expect(zones).toHaveLength(65);
    const iso = '2026-01-05T15:30:00.000Z';
    const descriptor = Object.getOwnPropertyDescriptor(Intl, 'DateTimeFormat')!;
    let constructed = 0;
    const counting = new Proxy(Intl.DateTimeFormat, {
      construct(target, args: ConstructorParameters<typeof Intl.DateTimeFormat>) {
        constructed += 1;
        return new target(...args);
      },
    });
    Object.defineProperty(Intl, 'DateTimeFormat', { ...descriptor, value: counting });
    try {
      for (const zone of zones) formatTimeInZone(iso, zone);
      const afterDistinctZones = constructed;
      formatTimeInZone(iso, zones[64]!);
      expect(constructed).toBe(afterDistinctZones);
      formatTimeInZone(iso, zones[0]!);
      expect(constructed).toBe(afterDistinctZones + 1);
    } finally {
      Object.defineProperty(Intl, 'DateTimeFormat', descriptor);
    }
  });
});
