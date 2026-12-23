import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { Item } from './types';
import { READ_TIER_PUBLIC_BRIEFS } from './_generated/readTierPublicBriefs';
import {
  loadPublicBriefShardsFor,
  loadReadTierPublicBrief,
  publicBriefFor,
  publicBriefIn,
} from './readTierPublicBriefLookup';

function item(id: string, pluginId?: string): Item {
  return { id, ...(pluginId ? { pluginId } : {}), kind: 'problem' } as Item;
}

describe('read-tier public brief shards', () => {
  it('resolves nothing synchronously until the item shards load', async () => {
    const runtime = createTestRuntime();
    const subject = item('binary-search');
    expect(publicBriefFor(subject, runtime)).toBeUndefined();
    await loadPublicBriefShardsFor(subject, runtime);
    expect(publicBriefFor(subject, runtime)).toBe(READ_TIER_PUBLIC_BRIEFS['binary-search']);
    expect(publicBriefFor(subject, runtime)?.pattern).toBe('Iterative binary search');
  });

  it('matches the merged table for every key once loaded', async () => {
    const runtime = createTestRuntime();
    const keys = Object.keys(READ_TIER_PUBLIC_BRIEFS);
    expect(keys.length).toBeGreaterThan(300);
    for (const key of keys) {
      await expect(loadReadTierPublicBrief(key, runtime), key).resolves.toBe(
        READ_TIER_PUBLIC_BRIEFS[key],
      );
      expect(publicBriefFor(item(key), runtime), key).toBe(
        publicBriefIn(READ_TIER_PUBLIC_BRIEFS, item(key)),
      );
    }
  });

  it('falls back to the plugin id and ignores prototype keys', async () => {
    const runtime = createTestRuntime();
    const subject = item('local-alias-only', 'binary-search');
    await loadPublicBriefShardsFor(subject, runtime);
    expect(publicBriefFor(subject, runtime)).toBe(READ_TIER_PUBLIC_BRIEFS['binary-search']);
    await expect(loadReadTierPublicBrief('__proto__', runtime)).resolves.toBeUndefined();
    await expect(loadReadTierPublicBrief('constructor', runtime)).resolves.toBeUndefined();
  });
});
