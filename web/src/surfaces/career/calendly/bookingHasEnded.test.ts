import { describe, expect, it } from 'vitest';
import { bookingHasEnded } from './calendlyUi';

describe('bookingHasEnded', () => {
  const start = '2026-10-16T10:00:00Z';
  const end = '2026-10-16T10:30:00Z';
  const at = (iso: string) => new Date(iso).getTime();

  it('keeps a meeting in progress live until it ends', () => {
    expect(bookingHasEnded({ startsAt: start, endsAt: end }, at('2026-10-16T10:05:00Z'))).toBe(
      false,
    );
    expect(bookingHasEnded({ startsAt: start, endsAt: end }, at(end))).toBe(true);
  });

  it('falls back to the start when the end is missing', () => {
    expect(bookingHasEnded({ startsAt: start, endsAt: '' }, at('2026-10-16T10:05:00Z'))).toBe(true);
    expect(bookingHasEnded({ startsAt: start }, at('2026-10-16T09:00:00Z'))).toBe(false);
  });
});
