import { afterEach, describe, expect, it } from 'vitest';
import { buildCatalog } from './catalog';
import { setLiveCatalog } from './catalogStore';
import { staticCatalog } from './staticCatalog';
import type { CourseDef } from './types';
import { getUnlockGraph, itemUnlocked, unmetPrereqs } from './unlock';

const course: CourseDef = {
  id: 'unlock-probe',
  title: 'Unlock probe',
  topics: [
    {
      id: 'steps',
      title: 'Steps',
      items: [
        { id: 'a', kind: 'problem', pluginId: 'a', title: 'A' },
        { id: 'b', kind: 'problem', pluginId: 'b', title: 'B', prereqs: ['a', 'ghost', 'b'] },
        {
          id: 'merge-intervals-core',
          kind: 'problem',
          pluginId: 'merge-intervals',
          title: 'Merge',
        },
        {
          id: 'c',
          kind: 'problem',
          pluginId: 'c',
          title: 'C',
          prereqs: ['prep-intervals-merge-intervals'],
        },
      ],
    },
  ],
};

afterEach(() => {
  setLiveCatalog(staticCatalog, 'static');
});

describe('unlock graph', () => {
  it('drops prerequisites the catalog cannot resolve and self references', () => {
    setLiveCatalog(buildCatalog([course]), 'static');

    expect(getUnlockGraph().get('b')).toEqual(['a']);
    expect(unmetPrereqs('b', () => false)).toEqual(['a']);
    expect(itemUnlocked('b', (id) => id === 'a')).toBe(true);
  });

  it('resolves a legacy alias prerequisite to the canonical catalog id', () => {
    setLiveCatalog(buildCatalog([course]), 'static');

    expect(getUnlockGraph().get('c')).toEqual(['merge-intervals-core']);
  });

  it('rebuilds when the live catalog is swapped', () => {
    setLiveCatalog(buildCatalog([course]), 'static');
    const before = getUnlockGraph();
    expect(before.has('b')).toBe(true);

    setLiveCatalog(buildCatalog([]), 'static');
    const after = getUnlockGraph();
    expect(after).not.toBe(before);
    expect(after.size).toBe(0);
    expect(itemUnlocked('b', () => false)).toBe(true);
  });

  it('locks a Free problem only behind prerequisites the public catalog carries', () => {
    setLiveCatalog(staticCatalog, 'static');
    const items = staticCatalog.requiredItems;
    const dangling = items.filter((it) =>
      it.prereqs.some((prereq) => staticCatalog.getItem(prereq) == null),
    );
    expect(dangling.length).toBeGreaterThan(0);

    const locked = items.filter((it) => !itemUnlocked(it.id, () => false));
    const expected = items.filter((it) =>
      it.prereqs.some((prereq) => staticCatalog.getItem(prereq) != null),
    );
    expect(locked.map((it) => it.id)).toEqual(expected.map((it) => it.id));
    expect(locked.length).toBeLessThan(dangling.length);
  });
});
