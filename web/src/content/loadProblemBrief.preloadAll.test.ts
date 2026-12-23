import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { Item } from './types';
import { READ_TIER_PUBLIC_BRIEFS } from './_generated/readTierPublicBriefs';
import { preloadAllPublicProblemBriefs, preloadPublicProblemBrief } from './loadProblemBrief';
import { publicBriefFor } from './runtimeProblemBriefs';

function item(id: string): Item {
  return { id, kind: 'problem' } as Item;
}

describe('public-brief preloads for runtime briefFor', () => {
  it('installs the lookup for a single item, then for every item', async () => {
    const runtime = createTestRuntime();
    const keys = Object.keys(READ_TIER_PUBLIC_BRIEFS);
    expect(publicBriefFor(item('binary-search'), runtime)).toBeUndefined();

    await preloadPublicProblemBrief(item('binary-search'), runtime);
    expect(publicBriefFor(item('binary-search'), runtime)).toBe(
      READ_TIER_PUBLIC_BRIEFS['binary-search'],
    );

    await preloadAllPublicProblemBriefs(runtime);
    for (const key of keys)
      expect(publicBriefFor(item(key), runtime), key).toBe(READ_TIER_PUBLIC_BRIEFS[key]);
  });
});
