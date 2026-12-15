/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runCode } from '@/lib/run/runCode';
import type { RunResult } from '@/lib/run/runnerTypes';
import type { RunMeter } from './runMeter';
import { useLessonRunSession } from './useLessonRunSession';

const auth = vi.hoisted(() => ({
  current: { profile: { id: 'acct-1' }, identityEpoch: 1 },
  refreshProfile: vi.fn(async () => undefined),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ ...auth.current, refreshProfile: auth.refreshProfile }),
}));
vi.mock('@/lib/run/runCode', () => ({ runCode: vi.fn() }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

function meter(): RunMeter {
  return {
    allowRun: vi.fn(() => true),
    handleDenial: vi.fn(() => true),
    noteCharged: vi.fn(),
    denial: null,
    runLocked: false,
  } as unknown as RunMeter;
}

describe('useLessonRunSession account changes', () => {
  beforeEach(() => {
    auth.current = { profile: { id: 'acct-1' }, identityEpoch: 1 };
    auth.refreshProfile.mockClear();
    vi.mocked(runCode).mockReset();
  });

  it('drops an old account run before repainting or recording it for the next account', async () => {
    const pending = deferred<RunResult>();
    vi.mocked(runCode).mockReturnValueOnce(pending.promise);
    const firstMeter = meter();
    const nextMeter = meter();
    const firstRecord = vi.fn();
    const nextRecord = vi.fn();
    const props = {
      draft: 'console.log(1)',
      lang: 'javascript',
      stdin: '',
      flushStdin: vi.fn(),
      expectedStdout: undefined,
      runnerAvailable: true,
      debugTraceEnabled: false,
      autoRun: false,
      meter: firstMeter,
      recordRun: firstRecord,
      seqRef: { current: 0 },
    };
    const { result, rerender } = renderHook((input) => useLessonRunSession(input), {
      initialProps: props,
    });

    act(() => result.current.triggerRun());
    expect(runCode).toHaveBeenCalledOnce();
    expect(runCode).toHaveBeenCalledWith(expect.objectContaining({ expectedProfileId: 'acct-1' }));
    auth.current = { profile: { id: 'acct-2' }, identityEpoch: 2 };
    rerender({ ...props, meter: nextMeter, recordRun: nextRecord });

    await act(async () => {
      pending.resolve({
        ok: true,
        stdout: '1\n',
        stderr: '',
        exitCode: 0,
        timeMs: 1,
        engine: 'piston',
        charged: { cost: 1, balance: 49, unlimited: false },
      });
      await pending.promise;
    });

    expect(firstMeter.noteCharged).not.toHaveBeenCalled();
    expect(nextMeter.noteCharged).not.toHaveBeenCalled();
    expect(firstRecord).not.toHaveBeenCalled();
    expect(nextRecord).not.toHaveBeenCalled();
    expect(result.current.result).toBeNull();
  });

  it('records each run against the expectation and code present when it started', async () => {
    const first = deferred<RunResult>();
    const second = deferred<RunResult>();
    vi.mocked(runCode).mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const recordRun = vi.fn();
    const runMeter = meter();
    const seqRef = { current: 0 };
    let draft = 'console.log("first")';
    let expectedStdout: string | undefined = 'expected\n';
    const { result, rerender } = renderHook(() =>
      useLessonRunSession({
        draft,
        lang: 'javascript',
        stdin: '',
        flushStdin: vi.fn(),
        expectedStdout,
        runnerAvailable: true,
        debugTraceEnabled: false,
        autoRun: false,
        meter: runMeter,
        recordRun,
        seqRef,
      }),
    );

    act(() => result.current.triggerRun());
    draft = 'console.log("second")';
    expectedStdout = undefined;
    rerender();
    await act(async () => {
      first.resolve({
        ok: true,
        stdout: 'different\n',
        stderr: '',
        exitCode: 0,
        timeMs: 1,
        engine: 'worker',
      });
      await first.promise;
    });
    expect(recordRun).toHaveBeenLastCalledWith(
      expect.objectContaining({ code: 'console.log("first")', outcome: 'fail' }),
    );

    act(() => result.current.triggerRun());
    await act(async () => {
      second.resolve({
        ok: true,
        stdout: 'second\n',
        stderr: '',
        exitCode: 0,
        timeMs: 1,
        engine: 'worker',
      });
      await second.promise;
    });
    expect(recordRun).toHaveBeenCalledTimes(2);
    expect(recordRun).toHaveBeenLastCalledWith(
      expect.objectContaining({ code: 'console.log("second")', outcome: 'pass' }),
    );
  });

  it('remembers the language of the run on screen and forgets it when the output is cleared', async () => {
    const pending = deferred<RunResult>();
    vi.mocked(runCode).mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() =>
      useLessonRunSession({
        draft: 'console.log(1)',
        lang: 'javascript',
        stdin: '',
        flushStdin: vi.fn(),
        expectedStdout: undefined,
        runnerAvailable: true,
        debugTraceEnabled: false,
        autoRun: false,
        meter: meter(),
        recordRun: vi.fn(),
        seqRef: { current: 0 },
      }),
    );

    act(() => result.current.triggerRun());
    expect(result.current.ranLang).toBe('javascript');
    await act(async () => {
      pending.resolve({
        ok: true,
        stdout: '1\n',
        stderr: '',
        exitCode: 0,
        timeMs: 1,
        engine: 'worker',
      });
      await pending.promise;
    });
    act(() => result.current.clearOutput());
    expect(result.current.ranLang).toBeNull();
  });

  it('does not auto-run a case switch when stdin is not part of the watch', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(runCode).mockResolvedValue({
        ok: true,
        stdout: '',
        stderr: '',
        exitCode: 0,
        timeMs: 1,
        engine: 'worker',
      });
      const props = {
        draft: 'console.log(1)',
        lang: 'javascript',
        stdin: 'one',
        flushStdin: vi.fn(),
        expectedStdout: undefined as string | undefined,
        runnerAvailable: true,
        debugTraceEnabled: false,
        autoRun: true,
        autoRunOnStdin: false,
        meter: meter(),
        recordRun: vi.fn(),
        seqRef: { current: 0 },
      };
      const { rerender } = renderHook((input) => useLessonRunSession(input), {
        initialProps: props,
      });
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(runCode).not.toHaveBeenCalled();

      rerender({ ...props, stdin: 'two' });
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(runCode).not.toHaveBeenCalled();

      rerender({ ...props, stdin: 'two', draft: 'console.log(2)' });
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(runCode).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('auto-runs an edit typed while the previous auto-run was still running', async () => {
    vi.useFakeTimers();
    try {
      const pending = deferred<RunResult>();
      vi.mocked(runCode).mockReturnValueOnce(pending.promise).mockResolvedValue({
        ok: true,
        stdout: '',
        stderr: '',
        exitCode: 0,
        timeMs: 1,
        engine: 'worker',
      });
      const props = {
        draft: 'console.log(1)',
        lang: 'javascript',
        stdin: 'one',
        flushStdin: vi.fn(),
        expectedStdout: undefined as string | undefined,
        runnerAvailable: true,
        debugTraceEnabled: false,
        autoRun: true,
        autoRunOnStdin: false,
        meter: meter(),
        recordRun: vi.fn(),
        seqRef: { current: 0 },
      };
      const { rerender, result } = renderHook((input) => useLessonRunSession(input), {
        initialProps: props,
      });

      rerender({ ...props, draft: 'console.log(2)' });
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(runCode).toHaveBeenCalledTimes(1);
      expect(result.current.running).toBe(true);

      rerender({ ...props, draft: 'console.log(23)' });
      await act(async () => {
        pending.resolve({
          ok: true,
          stdout: '2\n',
          stderr: '',
          exitCode: 0,
          timeMs: 1,
          engine: 'worker',
        });
        await pending.promise;
      });
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(runCode).toHaveBeenCalledTimes(2);
      expect(runCode).toHaveBeenLastCalledWith(
        expect.objectContaining({ code: expect.stringContaining('console.log(23)') }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a pending edit auto-run when the example case changes before it fires', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(runCode).mockResolvedValue({
        ok: true,
        stdout: '',
        stderr: '',
        exitCode: 0,
        timeMs: 1,
        engine: 'worker',
      });
      const props = {
        draft: 'console.log(1)',
        lang: 'javascript',
        stdin: 'one',
        flushStdin: vi.fn(),
        expectedStdout: undefined as string | undefined,
        runnerAvailable: true,
        debugTraceEnabled: false,
        autoRun: true,
        autoRunOnStdin: false,
        meter: meter(),
        recordRun: vi.fn(),
        seqRef: { current: 0 },
      };
      const { rerender } = renderHook((input) => useLessonRunSession(input), {
        initialProps: props,
      });
      rerender({ ...props, draft: 'console.log(2)' });
      await act(async () => {
        vi.advanceTimersByTime(300);
      });
      rerender({ ...props, draft: 'console.log(2)', stdin: 'two' });
      await act(async () => {
        vi.advanceTimersByTime(800);
      });
      expect(runCode).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
