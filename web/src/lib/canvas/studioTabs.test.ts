import { describe, expect, it } from 'vitest';
import { isTabAvailable, SPINE_ORDER, STUDIO_TABS, studioSpineIds } from './studioTabs';

describe('studio learner journey availability', () => {
  it('orders the consolidated spine Understand → Run', () => {
    expect([...SPINE_ORDER]).toEqual(['overview', 'run']);
  });

  it('keeps a coherent learning loop when optional problem assets are absent', () => {
    const ids = studioSpineIds({ hasSource: false, hasPieces: false });

    expect([...SPINE_ORDER].filter((id) => ids.has(id))).toEqual(['overview']);
  });

  it('exposes Understand + Run when source exists and no quiz tab', () => {
    const ids = studioSpineIds({ hasSource: true, hasPieces: true });

    expect([...SPINE_ORDER].filter((id) => ids.has(id))).toEqual([...SPINE_ORDER]);
    expect(ids.has('quiz')).toBe(false);
  });

  it('does not offer Run without source even if stray pieces exist', () => {
    const ids = studioSpineIds({ hasSource: false, hasPieces: true });

    expect(ids.has('run')).toBe(false);
    expect(ids.has('practice')).toBe(false);
  });

  it('keeps guided Type-along inside Run instead of exposing Practice', () => {
    const ids = studioSpineIds({ hasSource: true, hasPieces: true });

    expect(ids.has('run')).toBe(true);
    expect(ids.has('practice')).toBe(false);
  });
});

describe('studio spine for locked viewers', () => {
  const full = { hasSource: true, hasPieces: true };

  it('keeps Run on the spine whoever is reading', () => {
    // The spine describes the PROBLEM. Dropping Run for a locked viewer hid the
    // drill from the person being sold it, and left `?tab=run` pointing at a
    // stage that no longer existed.
    expect(studioSpineIds(full).has('run')).toBe(true);
  });

  it('offers every tab the problem can carry, locked or not', () => {
    const shown = STUDIO_TABS.filter((tab) => isTabAvailable(tab, full)).map((t) => t.id);

    expect(shown).toEqual(['overview', 'run', 'pattern']);
    expect(STUDIO_TABS.some((tab) => tab.id === 'quiz')).toBe(false);
  });
});
