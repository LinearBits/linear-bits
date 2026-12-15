import { describe, expect, it, vi } from 'vitest';
import type { Profile } from '@linearbits/shared/api/types';
import { collectUsersForExport } from './usersExport';

const profile = (i: number) => ({ id: `p${i}`, email: `u${i}@x.test` }) as Profile;

function lister(total: number) {
  const all = Array.from({ length: total }, (_, i) => profile(i));
  return vi.fn(async (params?: { start?: number; end?: number }) => ({
    rows: all.slice(params?.start ?? 0, params?.end ?? 50),
    total,
  }));
}

describe('collectUsersForExport', () => {
  it('walks every page of a small filter with the filter params', async () => {
    const list = lister(450);
    const result = await collectUsersForExport({ plan_id: 'pro' }, 5000, list);
    expect(result).toMatchObject({ total: 450, capped: false });
    expect(result.rows).toHaveLength(450);
    expect(list).toHaveBeenCalledTimes(3);
    expect(list).toHaveBeenLastCalledWith({ plan_id: 'pro', start: 400, end: 600 });
  });

  it('stops at the cap and reports it', async () => {
    const list = lister(1000);
    const result = await collectUsersForExport({}, 300, list);
    expect(result.rows).toHaveLength(300);
    expect(result).toMatchObject({ total: 1000, capped: true });
    expect(list).toHaveBeenLastCalledWith({ start: 200, end: 300 });
  });

  it('stops on a short page even if the total moved', async () => {
    const list = vi.fn(async () => ({ rows: [profile(1)], total: 900 }));
    const result = await collectUsersForExport({}, 5000, list);
    expect(list).toHaveBeenCalledTimes(1);
    expect(result.capped).toBe(true);
  });
});
