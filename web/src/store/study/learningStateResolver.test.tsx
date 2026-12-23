/** @vitest-environment happy-dom */
import { createElement, type ReactNode } from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { Item } from '@/content/types';
import { markRecallProblemCompleted } from '@/store/persistence/assessments';
import { clearMistakes, logMistake, recordAttempt } from '@/store/persistence/progress';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import {
  clearTypeAlongProgress,
  flushTypeAlongProgress,
  recordTypeAlongProgress,
  registerTypeAlongRequired,
} from '@/store/persistence/typeAlongProgress';
import { useLearningStateResolver, useMasteryPort, useProgressPort } from './index';

function item(id: string): Item {
  return {
    id,
    kind: 'problem',
    title: id,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'course',
    topicId: 'topic',
    curriculumRole: 'practice',
    requiredForCompletion: true,
    skillIds: ['skill'],
    learningObjectives: ['Solve independently.'],
    contentVersion: '1',
  };
}

describe('useLearningStateResolver', () => {
  beforeEach(() => {
    setSyncActive(false);
    localStorage.clear();
    clearTypeAlongProgress();
  });

  afterEach(() => {
    cleanup();
    clearTypeAlongProgress();
    localStorage.clear();
  });

  it('keeps unchanged items cached across a type-along-only commit', () => {
    const a = item('resolver-ta-a');
    const b = item('resolver-ta-b');
    const { result } = renderHook(() => useLearningStateResolver());
    const before = result.current;
    const firstA = before(a);
    const firstB = before(b);

    act(() => {
      recordTypeAlongProgress(a.id, 0.5);
      flushTypeAlongProgress();
    });

    const after = result.current;
    // Type-along commits keep the resolver identity so library scans do not rebuild.
    expect(after).toBe(before);
    // The commit touched `a` only; `b` must not be recomputed.
    expect(after(b)).toBe(firstB);
    expect(after(a)).not.toBe(firstA);

    // Same answers an uncached resolver gives against the same sources.
    const fresh = renderHook(() => useLearningStateResolver()).result.current;
    expect(after(a)).toEqual(fresh(a));
    expect(after(b)).toEqual(fresh(b));
  });

  it('keeps the resolver and progress ports across a mistake-log write', () => {
    const a = item('resolver-mistake');
    const { result } = renderHook(() => ({
      resolve: useLearningStateResolver(),
      progress: useProgressPort(),
      mastery: useMasteryPort(),
    }));
    const before = result.current;
    const firstA = before.resolve(a);

    act(() =>
      logMistake({
        problemId: a.id,
        problemTitle: a.title,
        prompt: 'Which index?',
        picked: '0',
        answer: '1',
      }),
    );
    // The mistake log is not a stat: nothing keyed on stats may rebuild.
    expect(result.current.resolve).toBe(before.resolve);
    expect(result.current.progress).toBe(before.progress);
    expect(result.current.mastery).toBe(before.mastery);
    expect(result.current.resolve(a)).toBe(firstA);

    act(() => recordAttempt(a.id, true));
    expect(result.current.resolve).not.toBe(before.resolve);
    expect(result.current.progress.statFor(a.id)?.attempts).toBe(1);
    clearMistakes();
  });

  it('never lets a type-along requirement or score change completion', () => {
    const a = item('resolver-ta-req');
    const { result } = renderHook(() => useLearningStateResolver());
    const firstA = result.current(a);

    act(() => registerTypeAlongRequired(a.id));

    expect(result.current(a)).toBe(firstA);
  });

  it('completes a problem the server says was passed through Recall Dojo', () => {
    const a = { ...item('resolver-recall'), pluginId: 'resolver-recall-plugin' };
    const { result } = renderHook(() => useLearningStateResolver());
    expect(result.current(a).completed).toBe(false);

    act(() => markRecallProblemCompleted('resolver-recall-plugin'));

    expect(result.current(a).completed).toBe(true);
    expect(result.current(a).mastered).toBe(false);
  });

  it('does not re-render on a type-along commit that flips no gate', () => {
    const a = item('resolver-ta-quiet');
    act(() => {
      recordTypeAlongProgress(a.id, 0.2);
      flushTypeAlongProgress();
    });
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useLearningStateResolver();
    });
    const firstA = result.current(a);
    const rendersBefore = renders;

    act(() => {
      recordTypeAlongProgress(a.id, 0.6);
      flushTypeAlongProgress();
    });

    expect(renders).toBe(rendersBefore);
    // Same gates, so the cached state still answers.
    expect(result.current(a)).toBe(firstA);
  });

  it('shares resolved states across mounted resolvers', () => {
    const runtime = createTestRuntime();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(RuntimeProvider, { runtime, children });
    const a = item('resolver-shared');
    const first = renderHook(() => useLearningStateResolver(), { wrapper }).result;
    const second = renderHook(() => useLearningStateResolver(), { wrapper }).result;
    expect(second.current).not.toBe(first.current);
    expect(second.current(a)).toBe(first.current(a));
  });
});
