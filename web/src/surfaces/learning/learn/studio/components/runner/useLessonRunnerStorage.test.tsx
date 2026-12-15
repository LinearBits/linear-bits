/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { RunHistoryEntry } from './lessonRunnerModel';
import { useLessonRunnerStorage } from './useLessonRunnerStorage';

const auth = vi.hoisted(() => ({ current: { profile: { id: 'acct-1' } } }));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.current }));

describe('lesson runner storage account changes', () => {
  beforeEach(() => {
    auth.current = { profile: { id: 'acct-1' } };
    window.localStorage.clear();
  });

  afterEach(() => window.localStorage.clear());

  it('hides old input and history and does not restore a pending old input write', () => {
    const { result, rerender } = renderHook(() =>
      useLessonRunnerStorage('lesson-1', 'javascript', 'sample input', true),
    );
    act(() => {
      result.current.updateStdin('private input');
      result.current.recordRun({
        id: 'old-run',
        outcome: 'pass',
        timeMs: 1,
        engine: 'worker',
        exitCode: 0,
        at: 1,
        code: 'private code',
        stdin: 'private input',
        stdout: '1',
        stderr: '',
      } satisfies RunHistoryEntry);
    });
    expect(result.current.stdin).toBe('private input');
    expect(result.current.history).toHaveLength(1);

    window.localStorage.clear();
    auth.current = { profile: { id: 'acct-2' } };
    rerender();
    act(() => result.current.flushStdin());

    expect(result.current.stdin).toBe('sample input');
    expect(result.current.history).toEqual([]);
    expect(
      window.localStorage.getItem(STORAGE_KEYS.LESSON_RUN_STDIN('lesson-1', 'lesson-javascript')),
    ).toBeNull();
  });
});

describe('lesson runner storage language changes', () => {
  beforeEach(() => {
    auth.current = { profile: { id: 'acct-1' } };
    window.localStorage.clear();
  });

  afterEach(() => window.localStorage.clear());

  const run = (id: string): RunHistoryEntry => ({
    id,
    outcome: 'pass',
    timeMs: 1,
    engine: 'worker',
    exitCode: 0,
    at: 1,
    code: id,
    stdin: '',
    stdout: '',
    stderr: '',
  });

  it('reads the new language rows instead of writing the old ones over them', () => {
    const goKey = STORAGE_KEYS.LESSON_RUN_HISTORY('scratch-1', 'lesson-go');
    const pyKey = STORAGE_KEYS.LESSON_RUN_HISTORY('scratch-1', 'lesson-python');
    window.localStorage.setItem(goKey, JSON.stringify([run('go-run')]));
    const { result, rerender } = renderHook(
      ({ lang }: { lang: string }) => useLessonRunnerStorage('scratch-1', lang, '', true),
      { initialProps: { lang: 'python' } },
    );
    act(() => result.current.recordRun(run('py-run')));
    expect(result.current.history.map((entry) => entry.id)).toEqual(['py-run']);

    rerender({ lang: 'go' });
    expect(result.current.history.map((entry) => entry.id)).toEqual(['go-run']);
    act(() => result.current.recordRun(run('go-run-2')));

    const storedGo = JSON.parse(window.localStorage.getItem(goKey) ?? '[]') as RunHistoryEntry[];
    expect(storedGo.map((entry) => entry.id)).toEqual(['go-run-2', 'go-run']);
    const storedPy = JSON.parse(window.localStorage.getItem(pyKey) ?? '[]') as RunHistoryEntry[];
    expect(storedPy.map((entry) => entry.id)).toEqual(['py-run']);
  });

  it('reloads saved history and stdin when savePersonalization resolves to true after mount', () => {
    const historyKey = STORAGE_KEYS.LESSON_RUN_HISTORY('scratch-1', 'lesson-python');
    const stdinKey = STORAGE_KEYS.LESSON_RUN_STDIN('scratch-1', 'lesson-python');
    window.localStorage.setItem(historyKey, JSON.stringify([run('saved-run-1')]));
    window.localStorage.setItem(stdinKey, JSON.stringify('saved custom stdin'));

    const { result, rerender } = renderHook(
      ({ savePersonalization }: { savePersonalization: boolean }) =>
        useLessonRunnerStorage('scratch-1', 'python', 'sample', savePersonalization),
      { initialProps: { savePersonalization: false } },
    );
    expect(result.current.history).toEqual([]);
    expect(result.current.stdin).toBe('sample');

    rerender({ savePersonalization: true });
    expect(result.current.history.map((entry) => entry.id)).toEqual(['saved-run-1']);
    expect(result.current.stdin).toBe('saved custom stdin');
  });
});
