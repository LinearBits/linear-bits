import { afterEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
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

const runtime = createTestRuntime();

afterEach(() => {
  setLiveCatalog(staticCatalog, 'static', runtime);
});

describe('unlock graph', () => {
  it('drops prerequisites the catalog cannot resolve and self references', () => {
    setLiveCatalog(buildCatalog([course]), 'static', runtime);

    expect(getUnlockGraph(runtime).get('b')).toEqual(['a']);
    expect(unmetPrereqs('b', () => false, runtime)).toEqual(['a']);
    expect(itemUnlocked('b', (id) => id === 'a', runtime)).toBe(true);
  });

  it('resolves a legacy alias prerequisite to the canonical catalog id', () => {
    setLiveCatalog(buildCatalog([course]), 'static', runtime);

    expect(getUnlockGraph(runtime).get('c')).toEqual(['merge-intervals-core']);
  });

  it('rebuilds when the live catalog is swapped', () => {
    setLiveCatalog(buildCatalog([course]), 'static', runtime);
    const before = getUnlockGraph(runtime);
    expect(before.has('b')).toBe(true);

    setLiveCatalog(buildCatalog([]), 'static', runtime);
    const after = getUnlockGraph(runtime);
    expect(after).not.toBe(before);
    expect(after.size).toBe(0);
    expect(itemUnlocked('b', () => false, runtime)).toBe(true);
  });

  it('locks a Free problem only behind prerequisites the public catalog carries', () => {
    setLiveCatalog(staticCatalog, 'static', runtime);
    const items = staticCatalog.requiredItems;
    const dangling = items.filter((it) =>
      it.prereqs.some((prereq) => staticCatalog.getItem(prereq) == null),
    );
    expect(dangling.length).toBeGreaterThan(0);

    const locked = items.filter((it) => !itemUnlocked(it.id, () => false, runtime));
    const expected = items.filter((it) =>
      it.prereqs.some((prereq) => staticCatalog.getItem(prereq) != null),
    );
    expect(locked.map((it) => it.id)).toEqual(expected.map((it) => it.id));
    expect(locked.length).toBeLessThan(dangling.length);
  });
});
