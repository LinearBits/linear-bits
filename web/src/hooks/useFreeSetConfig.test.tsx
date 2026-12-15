// @vitest-environment happy-dom

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { SiteConfig } from '@linearbits/shared';

/**
 * useFreeSetConfig independently reimplements the same normalization
 * src/content/catalogLock.ts's setCatalogFreeSet performs — hasPolicy
 * gating, guestTasteCount rounding/clamping, keepStarterProblems defaulting
 * — but reads from useSiteConfig() instead of a module-level publish.
 * catalogLock.ts's twin logic is exercised thoroughly by catalogLock.test.ts;
 * this file is THIS hook's own coverage, direct rather than through a mock —
 * every consumer test (CatalogItemGate.test.tsx, freeTierMemo.test.tsx)
 * mocks this whole module away, so a regression only here, that left the
 * catalogLock.ts mirror correct, would ship with every one of those green.
 */
const siteConfig = vi.hoisted(() => ({ value: {} as SiteConfig }));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: siteConfig.value }),
}));

import { useFreeSetConfig } from './useFreeSetConfig';

function readConfig() {
  let result: ReturnType<typeof useFreeSetConfig> | undefined;
  function Probe() {
    result = useFreeSetConfig();
    return null;
  }
  render(<Probe />);
  return result!;
}

describe('useFreeSetConfig', () => {
  it('reports off with no freeAccess block at all', () => {
    siteConfig.value = {};
    expect(readConfig()).toEqual({ enabled: false, itemIds: [], guestTasteCount: 0 });
  });

  it('reports off when enabled but nothing is curated and no rule is published', () => {
    siteConfig.value = { freeAccess: { enabled: true, itemIds: [], guestTasteCount: 1 } };
    expect(readConfig().enabled).toBe(false);
  });

  it('reports on from curated ids alone, with no rules block at all', () => {
    siteConfig.value = {
      freeAccess: { enabled: true, itemIds: ['two-sum-sorted'], guestTasteCount: 1 },
    };
    const got = readConfig();
    expect(got.enabled).toBe(true);
    expect(got.itemIds).toEqual(['two-sum-sorted']);
    expect(got.rules).toBeUndefined();
  });

  it('reports on from rules alone, with an empty curated list', () => {
    siteConfig.value = {
      freeAccess: {
        enabled: true,
        itemIds: [],
        guestTasteCount: 1,
        rules: { difficulties: ['Easy'] },
      },
    };
    const got = readConfig();
    expect(got.enabled).toBe(true);
    expect(got.rules).toEqual({ difficulties: ['Easy'] });
  });

  it('floors and clamps guestTasteCount the same way the server-side default does', () => {
    siteConfig.value = {
      freeAccess: { enabled: true, itemIds: ['a'], guestTasteCount: 2.9 },
    };
    expect(readConfig().guestTasteCount).toBe(2);

    siteConfig.value = {
      freeAccess: { enabled: true, itemIds: ['a'], guestTasteCount: -5 },
    };
    expect(readConfig().guestTasteCount).toBe(0);

    siteConfig.value = { freeAccess: { enabled: true, itemIds: ['a'] } };
    expect(readConfig().guestTasteCount).toBe(0);
  });

  it('defaults keepStarterProblems to true — the value that cannot narrow access', () => {
    siteConfig.value = { freeAccess: { enabled: true, itemIds: ['a'] } };
    expect(readConfig().keepStarterProblems).toBe(true);

    siteConfig.value = {
      freeAccess: { enabled: true, itemIds: ['a'], keepStarterProblems: false },
    };
    expect(readConfig().keepStarterProblems).toBe(false);
  });
});
