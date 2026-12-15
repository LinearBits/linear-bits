import { describe, expect, it } from 'vitest';
import { PLUGIN_META } from '@/plugins/_generated/pluginMeta';
import { PROBLEM_FAMILIES, libraryLeadRows, problemFamilySlot } from './problemFamilies';

describe('problem families', () => {
  it('names only real plugins, each in at most one family', () => {
    const known = new Set(PLUGIN_META.map((entry) => entry.id));
    const seen = new Map<string, string>();
    for (const family of PROBLEM_FAMILIES) {
      expect(family.ids.length, family.id).toBeGreaterThan(1);
      for (const id of family.ids) {
        expect(known.has(id), `${family.id}: unknown plugin ${id}`).toBe(true);
        expect(seen.get(id), `${id} is in ${seen.get(id)} and ${family.id}`).toBeUndefined();
        seen.set(id, family.id);
      }
    }
    expect(new Set(PROBLEM_FAMILIES.map((family) => family.id)).size).toBe(PROBLEM_FAMILIES.length);
  });

  it('places every problem in a family, apart from ones with no peer yet', () => {
    // No other interactive-guessing problem.
    const solo = new Set(['prep-design-guess-the-word']);
    const familied = new Set(PROBLEM_FAMILIES.flatMap((family) => family.ids));
    const missing = PLUGIN_META.map((entry) => entry.id).filter(
      (id) => !familied.has(id) && !solo.has(id),
    );
    expect(missing, 'add these to a family in problemFamilies.ts').toEqual([]);
    for (const id of solo) expect(familied.has(id), `${id} now has a family`).toBe(false);
  });

  it('keeps the pair-sum run in learning order', () => {
    expect(PROBLEM_FAMILIES[0]?.ids).toEqual([
      'prep-arrays-two-sum',
      'two-sum-sorted',
      'prep-sorting-3sum',
    ]);
  });

  it('finds a family by plugin id, catalog id, or a legacy alias', () => {
    expect(problemFamilySlot({ id: 'x', pluginId: 'prep-sorting-3sum' })).toMatchObject({
      family: { id: 'pair-sum' },
      index: 2,
    });
    expect(problemFamilySlot({ id: 'two-sum-sorted' })?.index).toBe(1);
    // "imp-26-subsets" ships under the curated catalog id "subsets".
    expect(problemFamilySlot({ id: 'subsets' })?.family.id).toBe('subsets');
    expect(problemFamilySlot({ id: 'not-a-problem' })).toBeNull();
  });
});

describe('libraryLeadRows', () => {
  it('lists pins, then what their families pull in', () => {
    const rows = libraryLeadRows(['two-sum-sorted', 'prep-arrays-two-sum', 'two-sum-sorted']);
    expect(rows.map((row) => [row.id, row.pinned])).toEqual([
      ['two-sum-sorted', true],
      ['prep-arrays-two-sum', true],
      // 3Sum ships under the Sorting foundation course's catalog id.
      ['three-sum-core', false],
    ]);
    expect(libraryLeadRows(['unknown-id'])).toEqual([
      { id: 'unknown-id', pinned: true, family: null },
    ]);
  });
});
