/**
 * @vitest-environment happy-dom
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content';
import type { ProblemPlugin } from '@/core';

// briefFor reads only public-brief shards that have loaded; model that with a flag
// the mocked shard loader flips when it settles.
const shards = vi.hoisted(() => {
  let release = () => {};
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { loaded: false, ready, release: () => release(), requested: [] as string[] };
});

vi.mock('@/content/loadProblemBrief', () => ({
  preloadPublicProblemBrief: (item: { id: string }) => {
    shards.requested.push(item.id);
    return shards.ready.then(() => {
      shards.loaded = true;
    });
  },
}));

vi.mock('@/content/runtimeProblemBriefs', () => ({
  briefFor: () => ({
    statements: [],
    points: [],
    cases: shards.loaded
      ? [{ label: 'From the public brief', input: 'nums = [1]', output: '1' }]
      : [],
    runnerCases: [],
  }),
}));

import { useRunStudioTestCases } from './useRunStudioTestCases';

const ITEM = { id: 'no-inputs' } as Item;
const PLUGIN = { inputs: [] } as unknown as ProblemPlugin<any, any>;

describe('useRunStudioTestCases public-brief shards', () => {
  it('derives example cases again once the item brief shard arrives', async () => {
    const { result } = renderHook(() => useRunStudioTestCases(ITEM, PLUGIN));
    expect(result.current.testCases).toEqual([]);
    expect(shards.requested).toEqual(['no-inputs']);

    shards.release();

    await waitFor(() => expect(result.current.testCases).toHaveLength(1));
    expect(result.current.testCases[0]?.detail).toBe('From the public brief');
  });
});
