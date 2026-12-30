// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor, act } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { Item } from '@/content/types';
import { clearContentProblemCache } from '@/platform/api/contentApi';
import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import {
  resetPlatformConfiguredCache,
  setPlatformFetchAudience,
} from '@/platform/api/platformClient';
import { useProblemBrief } from './useProblemBrief';
import * as briefLoader from '@/content/loadProblemBrief';

vi.mock('@/surfaces/learning/learn/premium/practiceAccess', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/learning/learn/premium/practiceAccess')
  >('@/surfaces/learning/learn/premium/practiceAccess');
  return { ...actual, usePracticeAccess: () => ({ state: 'open' as const }) };
});

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({
  useCatalogItemAccess: () => ({ state: 'open' as const }),
}));

const auth = vi.hoisted(() => ({ loading: false }));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth,
}));

const item = {
  id: 'two-sum',
  kind: 'problem',
  pluginId: 'two-sum',
  title: 'Two Sum',
  tags: [],
  status: 'todo',
  prereqs: [],
} as unknown as Item;

const inputs = [] as const;

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('useProblemBrief retry', () => {
  beforeEach(() => {
    auth.loading = false;
    resetPlatformConfiguredCache();
    setPlatformFetchAudience('anon');
    clearContentProblemCache();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    clearContentProblemCache();
  });

  it('fetches again after a cached lock instead of replaying it', async () => {
    let locked = true;
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        id: 'two-sum',
        locked,
        summary: locked ? '' : 'Find a pair.',
        narrative: locked ? '' : 'Walk the array once.',
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useProblemBrief(item, inputs));
    await waitFor(() => {
      expect(result.current.brief).toBeNull();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    locked = false;
    act(() => {
      result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.brief?.statements.join(' ')).toMatch(/Walk the array once/i);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waits for auth identity before the statement GET', async () => {
    auth.loading = true;
    const fetchMock = vi.fn(async () =>
      jsonResponse({ id: 'two-sum', summary: 'Find a pair.', narrative: 'Walk once.' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const view = renderHook(() => useProblemBrief(item, inputs));
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchMock).not.toHaveBeenCalled();

    auth.loading = false;
    view.rerender();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  });

  it('fetches again when cached bodies are dropped for the same item', async () => {
    const runtime = createTestRuntime();
    let summary = 'Locked line.';
    const fetchMock = vi.fn(async () =>
      jsonResponse({
        id: 'two-sum',
        summary,
        narrative: summary,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useProblemBrief(item, inputs), {
      wrapper: ({ children }) => <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>,
    });
    await waitFor(() => {
      expect(result.current.brief?.statements.join(' ')).toMatch(/Locked line/i);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    summary = 'Unlocked line.';
    act(() => {
      clearContentBodyCaches(runtime);
    });

    await waitFor(() => {
      expect(result.current.brief?.statements.join(' ')).toMatch(/Unlocked line/i);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('refreshes the displayed example when the same sample ID receives a new value', async () => {
    const load = vi
      .spyOn(briefLoader, 'loadProblemBrief')
      .mockImplementation(async (_, __, samples) => ({
        statements: ['Sample statement'],
        points: [],
        cases: [{ label: 'Example', input: samples?.[0]?.value }],
        runnerCases: [],
      }));
    try {
      const { result, rerender } = renderHook(
        ({ value }) => useProblemBrief(item, [{ id: 'sample', label: 'Example', value }]),
        { initialProps: { value: 1 } },
      );
      await waitFor(() => expect(result.current.brief?.cases[0]?.input).toBe(1));
      rerender({ value: 2 });
      await waitFor(() => expect(result.current.brief?.cases[0]?.input).toBe(2));
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      load.mockRestore();
    }
  });

  it('keeps the statement up while a newly arrived sample set reloads', async () => {
    let releaseSecond: (() => void) | undefined;
    const fetchMock = vi.fn(async () => {
      if (fetchMock.mock.calls.length > 1) {
        await new Promise<void>((resolve) => {
          releaseSecond = resolve;
        });
      }
      return jsonResponse({
        id: 'two-sum',
        summary: 'Find a pair.',
        narrative: 'Walk the array once.',
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result, rerender } = renderHook(
      ({ samples }: { samples: readonly { id: string; label: string; value: number }[] }) =>
        useProblemBrief(item, samples),
      { initialProps: { samples: [] as { id: string; label: string; value: number }[] } },
    );
    await waitFor(() => {
      expect(result.current.brief?.statements.join(' ')).toMatch(/Walk the array once/i);
    });

    rerender({ samples: [{ id: 'a', label: 'A', value: 1 }] });
    expect(result.current.brief?.statements.join(' ')).toMatch(/Walk the array once/i);

    await act(async () => {
      releaseSecond?.();
    });
    await waitFor(() => {
      expect(result.current.brief?.statements.join(' ')).toMatch(/Walk the array once/i);
    });
  });
});
