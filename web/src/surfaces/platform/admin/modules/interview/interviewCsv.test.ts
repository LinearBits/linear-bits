import { describe, expect, it, vi } from 'vitest';
import { toCsv } from '@admin/lib/csv';
import { BOOKING_CSV_COLUMNS, SESSION_CSV_COLUMNS, walkPages } from './interviewCsv';
import type { AdminBooking } from './schedulingApi';

const source = (total: number) =>
  vi.fn(async (start: number, end: number) => ({
    rows: Array.from({ length: Math.max(0, Math.min(end, total) - start) }, (_, i) => start + i),
    total,
  }));

describe('interview CSV walk', () => {
  it('reads every page of the filter at the route width', async () => {
    const fetchPage = source(450);
    const walk = await walkPages(fetchPage);
    expect(walk).toMatchObject({ total: 450, truncated: false });
    expect(walk.rows).toHaveLength(450);
    expect(fetchPage.mock.calls).toEqual([
      [0, 200],
      [200, 400],
      [400, 600],
    ]);
  });

  it('stops at the cap and says it was cut short', async () => {
    const fetchPage = source(12_000);
    const walk = await walkPages(fetchPage, 5_000, 100);
    expect(walk.rows).toHaveLength(5_000);
    expect(walk.truncated).toBe(true);
    expect(fetchPage).toHaveBeenCalledTimes(50);
    expect(fetchPage.mock.calls.at(-1)).toEqual([4_900, 5_000]);
  });

  it('stops on a short page even when the total moved', async () => {
    const fetchPage = vi.fn(async () => ({ rows: [1, 2], total: 900 }));
    expect((await walkPages(fetchPage)).rows).toEqual([1, 2]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it('writes formula-safe cells through the shared CSV writer', () => {
    const csv = toCsv(SESSION_CSV_COLUMNS, [
      { id: 's1', title: '=HYPERLINK("x")', status: 'active' },
    ]);
    expect(csv.split('\n')[1]).toContain(`"'=HYPERLINK(""x"")"`);
    const booking = { id: 'b1', inviteeName: '@ada', status: 'confirmed' } as AdminBooking;
    expect(toCsv(BOOKING_CSV_COLUMNS, [booking]).split('\n')[1]).toContain("'@ada");
  });
});
