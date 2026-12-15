import { describe, expect, it } from 'vitest';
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
    const subject = item('binary-search');
    expect(publicBriefFor(subject)).toBeUndefined();
    await loadPublicBriefShardsFor(subject);
    expect(publicBriefFor(subject)).toBe(READ_TIER_PUBLIC_BRIEFS['binary-search']);
    expect(publicBriefFor(subject)?.pattern).toBe('Iterative binary search');
  });

  it('matches the merged table for every key once loaded', async () => {
    const keys = Object.keys(READ_TIER_PUBLIC_BRIEFS);
    expect(keys.length).toBeGreaterThan(300);
    for (const key of keys) {
      await expect(loadReadTierPublicBrief(key), key).resolves.toBe(READ_TIER_PUBLIC_BRIEFS[key]);
      expect(publicBriefFor(item(key)), key).toBe(
        publicBriefIn(READ_TIER_PUBLIC_BRIEFS, item(key)),
      );
    }
  });

  it('falls back to the plugin id and ignores prototype keys', async () => {
    const subject = item('local-alias-only', 'binary-search');
    await loadPublicBriefShardsFor(subject);
    expect(publicBriefFor(subject)).toBe(READ_TIER_PUBLIC_BRIEFS['binary-search']);
    await expect(loadReadTierPublicBrief('__proto__')).resolves.toBeUndefined();
    await expect(loadReadTierPublicBrief('constructor')).resolves.toBeUndefined();
  });
});
