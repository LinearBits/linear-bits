import { describe, expect, it } from 'vitest';
import { ALG_IDS, DESIGN_IDS, DS_IDS } from '@/content/taxonomy.data';
import {
  MIND_MAP_ATLAS_GROUPS,
  MIND_MAP_ATLAS_TAB_IDS,
  MIND_MAP_ATLAS_TABS,
  mindMapAtlasTab,
} from './mindMapAtlasData';

describe('mindMapAtlasData', () => {
  it('covers every current data-structure, algorithm, and design category once', () => {
    expect(MIND_MAP_ATLAS_TAB_IDS).toEqual([...DS_IDS, ...ALG_IDS, ...DESIGN_IDS]);
    expect(new Set(MIND_MAP_ATLAS_TAB_IDS).size).toBe(22);
    expect(MIND_MAP_ATLAS_TABS).toHaveLength(22);
    expect(MIND_MAP_ATLAS_GROUPS.map(({ tabIds }) => tabIds.length)).toEqual([10, 11, 1]);
  });

  it('gives every map one core memory model and four reusable chunks', () => {
    MIND_MAP_ATLAS_TABS.forEach((tab) => {
      expect(tab.core.length).toBeGreaterThan(24);
      expect(tab.mnemonic).toContain('→');
      expect(tab.branches).toHaveLength(4);
      expect(new Set(tab.branches.map(({ id }) => id)).size).toBe(4);
      tab.branches.forEach((branch) => {
        expect(branch.signal.length).toBeGreaterThan(20);
        expect(branch.move.length).toBeGreaterThan(20);
        expect(branch.examples.length).toBeGreaterThanOrEqual(3);
      });
    });
  });

  it('keeps DP in the atlas while preserving its major state shapes', () => {
    const dp = mindMapAtlasTab('dynamic-programming');
    expect(dp.branches.map(({ hook }) => hook)).toEqual(['Line', 'Choose', 'Move', 'Align']);
    expect(dp.branches.flatMap(({ examples }) => examples)).toContain('Coin Change');
    expect(dp.branches.flatMap(({ examples }) => examples)).toContain('Longest Common Subsequence');
  });
});
