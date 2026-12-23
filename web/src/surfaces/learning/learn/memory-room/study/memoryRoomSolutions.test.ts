// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';

const pullProblemSolutions = vi.hoisted(() => vi.fn());
const readState = vi.hoisted(() => ({ unreachable: false }));
vi.mock('@/platform/api/contentApi', () => ({
  pullProblemSolutions: async (id: string, itemId?: string) =>
    readState.unreachable
      ? { ok: false as const, status: 0, error: 'Network error' }
      : { ok: true as const, status: 200, data: await pullProblemSolutions(id, itemId) },
  clearContentProblemCache: () => {},
  pullContentCheckpointResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentItemResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentProblem: async () => null,
  pullContentProblemBrief: async () => null,
}));

import { createElement, type ReactNode } from 'react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import { clearMemoryRoomCache, setMemoryRoomCacheAudience } from '@/platform/api/memoryRoomsApi';
import {
  comparableSolutionVariants,
  loadMemoryRoomSolution,
  peekMemoryRoomSolution,
  pickComparableVariant,
  useMemoryRoomSolution,
} from '@/surfaces/learning/learn/memory-room/study/memoryRoomSolutions';
import { renderHook, waitFor } from '@testing-library/react';

let runtime = createTestRuntime();
const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(RuntimeProvider, { runtime, children });
const load = (itemId: string, contentId: string, opts?: { allowLocalStandalone?: boolean }) =>
  loadMemoryRoomSolution(itemId, contentId, { ...opts, runtime });
const peek = (itemId: string, contentId: string, opts?: { allowLocalStandalone?: boolean }) =>
  peekMemoryRoomSolution(itemId, contentId, { ...opts, runtime });

function problem(code: string) {
  return {
    solutions: [
      {
        language: 'go',
        file: 'solution.go',
        code,
        isPrimary: true,
      },
    ],
  };
}

describe('Memory Room reference approach', () => {
  const variants = [
    {
      lang: 'python',
      file: 'variants/binary-search.py',
      text: 'alternate',
      approachId: 'binary-search',
      role: 'alternative' as const,
    },
    { lang: 'go', file: 'solution.go', text: 'reference-go' },
    { lang: 'python', file: 'solution.py', text: 'reference-python' },
  ];

  it('keeps the code and language choices on the approach encoded by the room', () => {
    expect(comparableSolutionVariants(variants).map((variant) => variant.text)).toEqual([
      'reference-go',
      'reference-python',
    ]);
    expect(pickComparableVariant(variants, 'python')?.text).toBe('reference-python');
    expect(pickComparableVariant(variants, 'java')?.text).toBe('reference-go');
  });

  it('uses an available alternate only when the reference approach is absent', () => {
    expect(pickComparableVariant(variants.slice(0, 1), 'python')?.text).toBe('alternate');
  });

  it('selects the room method and never substitutes reference code when that method is unavailable', () => {
    expect(
      comparableSolutionVariants(variants, 'binary-search').map((variant) => variant.text),
    ).toEqual(['alternate']);
    expect(pickComparableVariant(variants, 'python', 'binary-search')?.text).toBe('alternate');
    expect(pickComparableVariant(variants, 'go', 'missing-method')).toBeUndefined();
  });
});

beforeEach(() => {
  runtime = createTestRuntime();
  clearMemoryRoomCache(runtime);
  setMemoryRoomCacheAudience('owner-a:pro', runtime);
  readState.unreachable = false;
  pullProblemSolutions.mockReset();
});

describe('Memory Room solution cache audience', () => {
  it('deduplicates only within the same owner and entitlement audience', async () => {
    pullProblemSolutions
      .mockResolvedValueOnce(problem('package ownerA'))
      .mockResolvedValueOnce(problem('package ownerB'))
      .mockResolvedValueOnce(null);

    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [{ text: 'package ownerA' }],
    });
    await load('two-sum-sorted', 'two-sum-sorted');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(1);

    setMemoryRoomCacheAudience('owner-b:pro', runtime);
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [{ text: 'package ownerB' }],
    });

    setMemoryRoomCacheAudience('owner-b:free', runtime);
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [],
      unavailable: true,
    });
    expect(pullProblemSolutions).toHaveBeenCalledTimes(3);
  });

  it('drops a cached solution when problem bodies are cleared', async () => {
    pullProblemSolutions
      .mockResolvedValueOnce(problem('package locked'))
      .mockResolvedValueOnce(problem('package unlocked'));

    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [{ text: 'package locked' }],
    });
    await load('two-sum-sorted', 'two-sum-sorted');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(1);

    clearContentBodyCaches(runtime);
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [{ text: 'package unlocked' }],
    });
    expect(pullProblemSolutions).toHaveBeenCalledTimes(2);
  });

  it('serves a resolved cache hit synchronously without flashing null', async () => {
    pullProblemSolutions.mockResolvedValueOnce(problem('package cached'));
    expect(peek('two-sum-sorted', 'two-sum-sorted')).toBeUndefined();

    await load('two-sum-sorted', 'two-sum-sorted');
    expect(peek('two-sum-sorted', 'two-sum-sorted')).toMatchObject({
      variants: [{ text: 'package cached' }],
    });

    const { result } = renderHook(() => useMemoryRoomSolution({ itemId: 'two-sum-sorted' }), {
      wrapper,
    });
    expect(result.current.solution).toMatchObject({
      itemId: 'two-sum-sorted',
      variants: [{ text: 'package cached' }],
    });
    expect(pullProblemSolutions).toHaveBeenCalledTimes(1);
  });

  it('cannot let an old owner in-flight response replace the new owner cache', async () => {
    let resolveOwnerA: ((value: ReturnType<typeof problem>) => void) | undefined;
    const ownerA = new Promise<ReturnType<typeof problem>>((resolve) => {
      resolveOwnerA = resolve;
    });
    pullProblemSolutions
      .mockReturnValueOnce(ownerA)
      .mockResolvedValueOnce(problem('package ownerB'));

    const staleRequest = load('two-sum-sorted', 'two-sum-sorted');
    setMemoryRoomCacheAudience('owner-b:pro', runtime);
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [{ text: 'package ownerB' }],
    });

    resolveOwnerA?.(problem('package ownerA'));
    await expect(staleRequest).resolves.toMatchObject({ variants: [], unavailable: true });
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [{ text: 'package ownerB' }],
    });
    expect(pullProblemSolutions).toHaveBeenCalledTimes(2);
  });

  it('serves a resolved cache hit synchronously without flashing null', async () => {
    pullProblemSolutions.mockResolvedValueOnce(problem('package cached'));
    expect(peek('two-sum-sorted', 'two-sum-sorted')).toBeUndefined();

    await load('two-sum-sorted', 'two-sum-sorted');
    expect(peek('two-sum-sorted', 'two-sum-sorted')).toMatchObject({
      variants: [{ text: 'package cached' }],
    });

    const { result } = renderHook(() => useMemoryRoomSolution({ itemId: 'two-sum-sorted' }), {
      wrapper,
    });
    expect(result.current.solution).toMatchObject({
      itemId: 'two-sum-sorted',
      variants: [{ text: 'package cached' }],
    });
    expect(pullProblemSolutions).toHaveBeenCalledTimes(1);
  });

  it('releases older solution variants after the recent-item limit', async () => {
    pullProblemSolutions.mockImplementation(async (_id: string, itemId: string) =>
      problem(`package ${itemId}`),
    );

    for (let index = 0; index < 17; index += 1) {
      await load(`item-${index}`, `item-${index}`);
    }
    await load('item-16', 'item-16');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(17);

    await load('item-0', 'item-0');
    expect(pullProblemSolutions).toHaveBeenCalledTimes(18);
  });
});

describe('Memory Room solution read failures', () => {
  it('separates an unreachable read from a problem with nothing published', async () => {
    readState.unreachable = true;
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [],
      unavailable: true,
      unreachable: true,
    });

    // The failure is never pinned, so the next read is a fresh request.
    readState.unreachable = false;
    pullProblemSolutions.mockResolvedValueOnce(problem('package ownerA'));
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [{ text: 'package ownerA' }],
      unavailable: false,
      unreachable: false,
    });
  });

  it('reports a paywalled problem as locked, not as unpublished', async () => {
    const unlock = { locked: true, min_plan: 'pro', access: 'read' as const, preview: true };
    pullProblemSolutions.mockResolvedValueOnce({
      id: 'prep-linked-lists-find-intersection-of-two-lists',
      title: 'Find Intersection of Two Lists',
      locked: true,
      unlock,
      solutions: null,
    });
    await expect(
      load(
        'prep-linked-lists-find-intersection-of-two-lists',
        'prep-linked-lists-find-intersection-of-two-lists',
      ),
    ).resolves.toMatchObject({ variants: [], unavailable: true, locked: true, unlock });
  });

  it('reports an answered-but-empty problem as available-and-absent', async () => {
    pullProblemSolutions.mockResolvedValueOnce(null);
    await expect(load('two-sum-sorted', 'two-sum-sorted')).resolves.toMatchObject({
      variants: [],
      unavailable: true,
      unreachable: false,
    });
  });
});

describe('useMemoryRoomSolution', () => {
  it('settles a thrown read as unreachable instead of loading forever', async () => {
    pullProblemSolutions.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useMemoryRoomSolution({ itemId: 'two-sum-sorted' }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.solution).not.toBeNull());
    expect(result.current.solution).toMatchObject({
      itemId: 'two-sum-sorted',
      variants: [],
      unavailable: true,
      unreachable: true,
    });
  });

  it('resolves Go, Python, and Java variants for standalone Author Beast rooms only when entitled', async () => {
    const standaloneIds = [
      'lc-4-median-of-two-sorted-arrays',
      'lc-410-split-array-largest-sum',
      'lc-862-shortest-subarray-with-sum-at-least-k',
      'lc-327-count-of-range-sum',
    ];
    for (const id of standaloneIds) {
      await expect(load(id, id, { allowLocalStandalone: false })).resolves.toMatchObject({
        itemId: id,
        variants: [],
        unavailable: true,
        unreachable: false,
      });

      const resolved = await load(id, id, { allowLocalStandalone: true });
      expect(resolved.unavailable).toBe(false);
      expect(resolved.unreachable).toBe(false);
      expect(resolved.variants.map((variant) => variant.lang)).toEqual(['go', 'python', 'java']);
    }
    expect(pullProblemSolutions).not.toHaveBeenCalled();
  });
});
