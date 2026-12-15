/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const loadContentCheckpointResult = vi.hoisted(() => vi.fn());
const retryContentCheckpointResult = vi.hoisted(() => vi.fn());
const cacheEpoch = vi.hoisted(() => ({ value: 0, listeners: new Set<() => void>() }));

vi.mock('@/platform/api/contentBodyCache', () => ({
  loadContentCheckpointResult,
  retryContentCheckpointResult,
  getContentBodyCacheEpoch: () => cacheEpoch.value,
  subscribeContentBodyCacheEpoch: (listener: () => void) => {
    cacheEpoch.listeners.add(listener);
    return () => cacheEpoch.listeners.delete(listener);
  },
}));

import { usePatternQuest } from './usePatternQuest';

describe('usePatternQuest paid content boundary', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([401, 402, 404, 503, 0])(
    'fails closed for HTTP %s without a local bank',
    async (status) => {
      loadContentCheckpointResult.mockResolvedValue({ ok: false, status, error: 'unavailable' });

      const { result } = renderHook(() => usePatternQuest('graphs'));

      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(result.current.quest).toBeNull();
      expect(result.current.locked).toBeNull();
      expect(loadContentCheckpointResult).toHaveBeenCalledWith('graphs-pattern-quest');
    },
  );

  // The payload a learner really gets: the server strips the answer key and the
  // explanations for every viewer, so no choice is marked correct.
  const servedQuest = (contentVersion: string) => ({
    ok: true,
    status: 200,
    data: {
      id: 'graphs-pattern-quest',
      courseId: 'graphs',
      title: 'Graphs Pattern Quest',
      passPct: 100,
      contentVersion,
      questKind: 'pattern',
      questions: [
        {
          id: 'q1',
          prompt: 'First authorized prompt',
          sortOrder: 0,
          choices: [
            { id: 'a1', label: 'Choice A', icon: 'bfs', sortOrder: 0 },
            { id: 'b1', label: 'Choice B', icon: 'dfs', sortOrder: 1 },
          ],
        },
        {
          id: 'q2',
          prompt: 'Second authorized prompt',
          sortOrder: 1,
          choices: [
            { id: 'c2', label: 'Choice C', icon: 'dfs', sortOrder: 0 },
            { id: 'd2', label: 'Choice D', icon: 'bfs', sortOrder: 1 },
          ],
        },
      ],
    },
  });

  it('hydrates questions only from an authoritative successful response', async () => {
    loadContentCheckpointResult.mockResolvedValue(servedQuest('2+ids2+shapes1'));

    const { result } = renderHook(() => usePatternQuest('graphs'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.quest?.questions.map((question) => question.prompt)).toEqual([
      'First authorized prompt',
      'Second authorized prompt',
    ]);
    expect(result.current.quest?.contentVersion).toBe('2+ids2+shapes1');
    expect(result.current.quest?.questions[0]?.choices).toEqual([
      { id: 'a1', label: 'Choice A', icon: 'bfs' },
      { id: 'b1', label: 'Choice B', icon: 'dfs' },
    ]);
  });

  it.each([
    [{ locked: true, requires_auth: true }, 'sign-in'],
    [{ locked: true, min_plan: 'pro' }, 'plan'],
  ])('reports a server-locked quest as locked, not missing (%o)', async (unlock, reason) => {
    loadContentCheckpointResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        id: 'graphs-pattern-quest',
        courseId: 'graphs',
        title: 'Graphs Pattern Quest',
        locked: true,
        unlock,
        questions: [],
      },
    });

    const { result } = renderHook(() => usePatternQuest('graphs'));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.quest).toBeNull();
    expect(result.current.locked).toBe(reason);
  });

  it('reports a failed read so the gate can offer a retry, but not a missing quest', async () => {
    loadContentCheckpointResult.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    const { result } = renderHook(() => usePatternQuest('graphs'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.failed).toBe(true);
    expect(result.current.quest).toBeNull();

    loadContentCheckpointResult.mockResolvedValueOnce({ ok: false, status: 404, error: '' });
    const missing = renderHook(() => usePatternQuest('trees'));
    await waitFor(() => expect(missing.result.current.loading).toBe(false));
    expect(missing.result.current.failed).toBe(false);
  });

  it('reload bypasses the cached payload and installs the republished quest', async () => {
    loadContentCheckpointResult.mockResolvedValue(servedQuest('2+ids2+shapes1'));
    retryContentCheckpointResult.mockResolvedValue(servedQuest('3+ids2+shapes1'));

    const { result } = renderHook(() => usePatternQuest('graphs'));
    await waitFor(() => expect(result.current.quest?.contentVersion).toBe('2+ids2+shapes1'));

    act(() => result.current.reload());
    // The stale quest is gone at once, so its session cannot keep answering.
    expect(result.current.quest).toBeNull();
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.quest?.contentVersion).toBe('3+ids2+shapes1'));
    expect(retryContentCheckpointResult).toHaveBeenCalledWith('graphs-pattern-quest');
    expect(loadContentCheckpointResult).toHaveBeenCalledTimes(1);
  });

  it('reads the quest again when the viewer audience changes', async () => {
    loadContentCheckpointResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        id: 'graphs-pattern-quest',
        courseId: 'graphs',
        title: 'Graphs Pattern Quest',
        locked: true,
        unlock: { requires_auth: true },
        questions: [],
      },
    });
    loadContentCheckpointResult.mockResolvedValueOnce(servedQuest('2+ids2+shapes1'));

    const { result } = renderHook(() => usePatternQuest('graphs'));
    await waitFor(() => expect(result.current.locked).toBe('sign-in'));

    // Signing in clears the body caches and bumps the epoch.
    act(() => {
      cacheEpoch.value += 1;
      for (const listener of cacheEpoch.listeners) listener();
    });

    await waitFor(() => expect(result.current.quest?.contentVersion).toBe('2+ids2+shapes1'));
    expect(result.current.locked).toBeNull();
    expect(loadContentCheckpointResult).toHaveBeenCalledTimes(2);
  });

  it('ignores a response for a topic the learner has left', async () => {
    let release: (value: unknown) => void = () => undefined;
    loadContentCheckpointResult.mockImplementation((id: string) =>
      id === 'graphs-pattern-quest'
        ? new Promise((resolve) => {
            release = resolve;
          })
        : Promise.resolve({ ok: false, status: 404, error: 'missing' }),
    );

    const { result, rerender } = renderHook(({ topic }) => usePatternQuest(topic), {
      initialProps: { topic: 'graphs' },
    });
    rerender({ topic: 'arrays' });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      release(servedQuest('2+ids2+shapes1'));
      await Promise.resolve();
    });
    expect(result.current.quest).toBeNull();
  });
});
