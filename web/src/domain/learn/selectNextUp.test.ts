import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Item } from '@/content';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { catalogAccessVerdict, isProOnlyProblem, planWalledBy } from '@/content/catalogLock';
import { itemUnlocked } from '@/content/unlock';
import { selectNextUp, type NextUpInputs } from '@/domain/learn/selectNextUp';

function makeItem(id: string, over: Partial<Item> = {}): Item {
  return {
    id,
    kind: 'problem',
    title: `Title of ${id}`,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'c1',
    topicId: 't1',
    curriculumRole: 'practice',
    requiredForCompletion: true,
    skillIds: ['skill'],
    learningObjectives: ['Solve it.'],
    contentVersion: 'v1',
    ...over,
  };
}

function makeInputs(over: Partial<NextUpInputs> = {}): NextUpInputs {
  return {
    isComplete: () => false,
    unlocked: () => true,
    ...over,
  };
}

describe('selectNextUp', () => {
  const items = [
    makeItem('a', { pluginId: 'plug-a' }),
    makeItem('b'),
    makeItem('c', { pluginId: 'plug-c' }),
  ];

  it('returns the first unmastered, unlocked item in catalog order', () => {
    expect(selectNextUp(items, makeInputs())?.id).toBe('a');
  });

  it('skips mastered items', () => {
    const inputs = makeInputs({ isComplete: (id) => id === 'a' });
    expect(selectNextUp(items, inputs)?.id).toBe('b');
  });

  it('skips locked items', () => {
    const inputs = makeInputs({ unlocked: (id) => id !== 'a' && id !== 'b' });
    expect(selectNextUp(items, inputs)?.id).toBe('c');
  });

  it('restricts to plugin-bound items when requirePlugin is set', () => {
    const inputs = makeInputs({ isComplete: (id) => id === 'a', requirePlugin: true });
    // 'b' has no pluginId, so the pick jumps to 'c'.
    expect(selectNextUp(items, inputs)?.id).toBe('c');
  });

  it('returns null when everything is mastered', () => {
    expect(selectNextUp(items, makeInputs({ isComplete: () => true }))).toBeNull();
  });

  it('returns null when nothing is unlocked', () => {
    expect(selectNextUp(items, makeInputs({ unlocked: () => false }))).toBeNull();
  });

  it('returns null for an empty catalog', () => {
    expect(selectNextUp([], makeInputs())).toBeNull();
  });

  it('returns null when requirePlugin filters out every candidate', () => {
    const noPlugins = [makeItem('x'), makeItem('y')];
    expect(selectNextUp(noPlugins, makeInputs({ requirePlugin: true }))).toBeNull();
  });

  it('never recommends optional reference material by default', () => {
    const reference = makeItem('reference', {
      curriculumRole: 'reference',
      requiredForCompletion: false,
    });
    expect(selectNextUp([reference, ...items], makeInputs())?.id).toBe('a');
  });

  it('skips a Pro-library problem the plan does not open, but not a token-priced one', () => {
    const pro = makeItem('pro', { pluginId: 'pro', accessTier: 'pro' });
    const priced = makeItem('priced', { pluginId: 'priced', accessTier: 'free' });
    const walled = { locked: true, reason: 'plan' as const };
    const inputs = makeInputs({ planWalled: planWalledBy(() => walled) });
    expect(selectNextUp([pro, priced], inputs)?.id).toBe('priced');
    // A plan that opens it keeps it the next step.
    expect(
      selectNextUp(
        [pro, priced],
        makeInputs({ planWalled: planWalledBy(() => ({ locked: false })) }),
      )?.id,
    ).toBe('pro');
  });

  it('offers the next required authored problem to a Free learner', () => {
    const course = authoringCatalog.courses.find((c) => c.id === 'arrays')!;
    const all = course.topics.flatMap((t) => t.items);
    const nextIndex = all.findIndex(
      (it) => it.kind === 'problem' && it.requiredForCompletion && !isProOnlyProblem(it),
    );
    expect(nextIndex).toBeGreaterThanOrEqual(0);
    const done = new Set(all.slice(0, nextIndex).map((it) => it.id));
    const isComplete = (id: string) => done.has(id);
    const inputs = makeInputs({
      isComplete,
      unlocked: (id) => itemUnlocked(id, isComplete),
      planWalled: planWalledBy((id) =>
        catalogAccessVerdict(authoringCatalog, id, { plan: 'free', isAnonymous: false }, 'api'),
      ),
    });
    const next = selectNextUp(all, inputs);
    expect(next?.id).toBe(all[nextIndex]!.id);
    expect(next && isProOnlyProblem(next)).toBe(false);
  });

  it('imports no runtime code, so mobile can run the same selector', () => {
    const source = readFileSync(new URL('./selectNextUp.ts', import.meta.url), 'utf8');
    const imports = source.match(/^import .*$/gm) ?? [];
    expect(imports.every((line) => line.startsWith('import type '))).toBe(true);
  });
});
