/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

describe('useProgressMistakes', () => {
  it('re-renders for mistake changes, not for stat writes', async () => {
    const progress = await import('./progress');
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return progress.useProgressMistakes();
    });
    const afterMount = renders;

    const beforeStat = progress.progressSnapshot();
    act(() => progress.recordAttempt('two-sum', true));
    expect(progress.progressSnapshot()).not.toBe(beforeStat);
    expect(renders).toBe(afterMount);

    act(() =>
      progress.logMistake({
        problemId: 'two-sum',
        problemTitle: 'Two Sum',
        prompt: 'Which structure?',
        picked: 'Queue',
        answer: 'Map',
      }),
    );
    expect(renders).toBe(afterMount + 1);
    expect(result.current).toHaveLength(1);
  });
});

describe('useProgressStats', () => {
  it('re-renders for stat writes, not for mistake changes', async () => {
    const progress = await import('./progress');
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return progress.useProgressStats();
    });
    const afterMount = renders;

    act(() =>
      progress.logMistake({
        problemId: 'two-sum',
        problemTitle: 'Two Sum',
        prompt: 'Which structure?',
        picked: 'Queue',
        answer: 'Map',
      }),
    );
    expect(renders).toBe(afterMount);

    act(() => progress.recordAttempt('two-sum', true));
    expect(renders).toBe(afterMount + 1);
    expect(result.current['two-sum']?.attempts).toBe(1);
  });
});

describe('useProblemStat', () => {
  it('stays asleep for other problems and keeps one identity for an empty stat', async () => {
    const progress = await import('./progress');
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return progress.useProblemStat('two-sum');
    });
    const afterMount = renders;
    const empty = result.current;
    expect(empty.attempts).toBe(0);

    act(() => progress.recordAttempt('valid-anagram', false));
    expect(renders).toBe(afterMount);
    expect(result.current).toBe(empty);

    act(() => progress.recordAttempt('two-sum', true));
    expect(renders).toBe(afterMount + 1);
    expect(result.current.attempts).toBe(1);
    expect(result.current.streak).toBe(1);
  });
});
