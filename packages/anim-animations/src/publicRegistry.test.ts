import { describe, expect, it } from 'vitest';
import {
  getAnimationsForProblem,
  invalidateAnimation,
  listAnimationMeta,
  listProblems,
  loadAnimation,
} from './publicRegistry';
import manifest from '../manifest.json';

function expectNoAuthoredBodies(plugin: Awaited<ReturnType<typeof loadAnimation>>) {
  expect(plugin).toBeDefined();
  expect(plugin?.code).toBeUndefined();
  expect(plugin?.extraCode).toBeUndefined();
  expect(plugin?.runnerCases).toBeUndefined();
  expect(plugin?.quiz).toBeUndefined();
  expect(plugin?.codePieces).toBeUndefined();
  expect(plugin?.tabs).toBeUndefined();
  expect(plugin?.wires).toBeUndefined();
}

describe('public animation registry', () => {
  it('derives the canonical problem list without embedding it twice', () => {
    expect(listProblems()).toEqual(manifest.problems);
  });

  it('keeps cached lists intact when a caller edits a returned array', () => {
    const animations = listAnimationMeta();
    const problems = listProblems();
    const problem = problems.find((entry) => entry.animations.length > 0);
    expect(problem).toBeDefined();
    const related = getAnimationsForProblem(problem!.id);

    listAnimationMeta().pop();
    listProblems().pop();
    getAnimationsForProblem(problem!.id).pop();

    expect(listAnimationMeta()).toEqual(animations);
    expect(listProblems()).toEqual(problems);
    expect(getAnimationsForProblem(problem!.id)).toEqual(related);
  });

  it('strips curated authored source and tests', async () => {
    expectNoAuthoredBodies(await loadAnimation('binary-search'));
  });

  it('constructs paid imported and prep plugins from content-free metadata', async () => {
    expectNoAuthoredBodies(await loadAnimation('imp-2-alien-dictionary'));
    expectNoAuthoredBodies(await loadAnimation('prep-design-lru-cache'));
  }, 20_000);

  it('coalesces concurrent prep loads and rebuilds after invalidation', async () => {
    const firstLoad = loadAnimation('prep-arrays-two-sum');
    const secondLoad = loadAnimation('prep-arrays-two-sum');
    expect(firstLoad).toBe(secondLoad);
    const [first, second] = await Promise.all([firstLoad, secondLoad]);
    expect(first).toBe(second);

    invalidateAnimation('prep-arrays-two-sum');
    const rebuilt = await loadAnimation('prep-arrays-two-sum');
    expect(rebuilt).toBeDefined();
    expect(rebuilt).not.toBe(first);

    invalidateAnimation();
    const rebuiltAfterAll = await loadAnimation('prep-arrays-two-sum');
    expect(rebuiltAfterAll).toBeDefined();
    expect(rebuiltAfterAll).not.toBe(rebuilt);
  });

  it('evicts old plugin wrappers after eight distinct loads', async () => {
    invalidateAnimation();
    const ids = listAnimationMeta()
      .filter((meta) => meta.group === 'prep')
      .slice(0, 9)
      .map((meta) => meta.id);
    expect(ids).toHaveLength(9);

    const first = await loadAnimation(ids[0]);
    const second = await loadAnimation(ids[1]);
    for (const id of ids.slice(2, 8)) await loadAnimation(id);
    expect(await loadAnimation(ids[0])).toBe(first);

    await loadAnimation(ids[8]);
    expect(await loadAnimation(ids[1])).not.toBe(second);
    expect(await loadAnimation(ids[0])).toBe(first);
  });
});
