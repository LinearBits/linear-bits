/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runCode } from './runCode';
import type { RunResult } from './runnerTypes';
import { useCodeRunner } from './useCodeRunner';

vi.mock('./runCode', () => ({
  runCode: vi.fn(),
}));

const mockRunCode = vi.mocked(runCode);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

function runResult(stdout: string): RunResult {
  return {
    ok: true,
    stdout,
    stderr: '',
    exitCode: 0,
    timeMs: 1,
    engine: 'worker',
  };
}

describe('useCodeRunner races', () => {
  beforeEach(() => {
    mockRunCode.mockReset();
  });

  it('drops an in-flight result when an editor change clears the run', async () => {
    const pending = deferred<RunResult>();
    mockRunCode.mockReturnValueOnce(pending.promise);
    const { result } = renderHook(() => useCodeRunner());

    act(() => result.current.run({ code: 'old code', lang: 'javascript' }));
    expect(result.current.running).toBe(true);

    act(() => result.current.clear());
    expect(result.current.running).toBe(false);
    expect(result.current.result).toBeNull();

    await act(async () => {
      pending.resolve(runResult('stale\n'));
      await pending.promise;
    });

    expect(result.current.running).toBe(false);
    expect(result.current.result).toBeNull();
  });

  it('allows a fresh run after clear while continuing to reject the stale result', async () => {
    const stale = deferred<RunResult>();
    const fresh = deferred<RunResult>();
    mockRunCode.mockReturnValueOnce(stale.promise).mockReturnValueOnce(fresh.promise);
    const { result } = renderHook(() => useCodeRunner());

    act(() => result.current.run({ code: 'old code', lang: 'javascript' }));
    act(() => result.current.clear());
    act(() => result.current.run({ code: 'new code', lang: 'javascript' }));

    await act(async () => {
      stale.resolve(runResult('stale\n'));
      await stale.promise;
    });
    expect(result.current.running).toBe(true);
    expect(result.current.result).toBeNull();

    await act(async () => {
      fresh.resolve(runResult('fresh\n'));
      await fresh.promise;
    });
    expect(result.current.running).toBe(false);
    expect(result.current.result?.stdout).toBe('fresh\n');
  });

  it('retries a sandbox outage on the same charge key and rotates after a real run', async () => {
    const outage: RunResult = {
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: 'piston',
      error: 'Run service error (HTTP 502)',
    };
    mockRunCode
      .mockResolvedValueOnce(outage)
      .mockResolvedValueOnce(runResult('ok\n'))
      .mockResolvedValueOnce(runResult('next\n'));
    const { result } = renderHook(() => useCodeRunner());

    act(() => result.current.run({ code: 'fmt.Println(1)', lang: 'go' }));
    await act(async () => {
      await mockRunCode.mock.results[0]?.value;
    });
    const first = mockRunCode.mock.calls[0]?.[0]?.meterAttempt;
    expect(first).toMatch(/^[0-9a-f]{32}$/);

    act(() => result.current.run({ code: 'fmt.Println(1)', lang: 'go' }));
    await act(async () => {
      await mockRunCode.mock.results[1]?.value;
    });
    expect(mockRunCode.mock.calls[1]?.[0]?.meterAttempt).toBe(first);

    act(() => result.current.run({ code: 'fmt.Println(2)', lang: 'go' }));
    await act(async () => {
      await mockRunCode.mock.results[2]?.value;
    });
    expect(mockRunCode.mock.calls[2]?.[0]?.meterAttempt).not.toBe(first);
  });

  it('drops an old run when the account scope changes', async () => {
    const pending = deferred<RunResult>();
    mockRunCode
      .mockResolvedValueOnce(runResult('earlier output'))
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce(runResult('new output'));
    const { result, rerender } = renderHook(({ scopeKey }) => useCodeRunner(scopeKey), {
      initialProps: { scopeKey: 'acct-1' },
    });

    act(() => result.current.run({ code: 'earlier code', lang: 'go' }));
    await act(async () => {
      await mockRunCode.mock.results[0]?.value;
    });
    expect(result.current.result?.stdout).toBe('earlier output');

    act(() => result.current.run({ code: 'old code', lang: 'go' }));
    expect(result.current.running).toBe(true);
    rerender({ scopeKey: 'acct-2' });
    expect(result.current.running).toBe(false);
    expect(result.current.result).toBeNull();

    await act(async () => {
      pending.resolve(runResult('old output'));
      await pending.promise;
    });
    expect(result.current.result).toBeNull();

    act(() => result.current.run({ code: 'new code', lang: 'go' }));
    await act(async () => {
      await mockRunCode.mock.results[2]?.value;
    });
    expect(result.current.result?.stdout).toBe('new output');
  });

  it('does not reuse an old account’s retry charge key', async () => {
    mockRunCode
      .mockResolvedValueOnce({
        ok: false,
        stdout: '',
        stderr: '',
        exitCode: null,
        timeMs: 0,
        engine: 'piston',
        error: 'Run service error (HTTP 502)',
      })
      .mockResolvedValueOnce(runResult('new output'));
    const { result, rerender } = renderHook(({ scopeKey }) => useCodeRunner(scopeKey), {
      initialProps: { scopeKey: 'acct-1' },
    });

    act(() => result.current.run({ code: 'old code', lang: 'go' }));
    await act(async () => {
      await mockRunCode.mock.results[0]?.value;
    });
    const oldAttempt = mockRunCode.mock.calls[0]?.[0]?.meterAttempt;

    rerender({ scopeKey: 'acct-2' });
    act(() => result.current.run({ code: 'new code', lang: 'go' }));
    await act(async () => {
      await mockRunCode.mock.results[1]?.value;
    });
    expect(mockRunCode.mock.calls[1]?.[0]?.meterAttempt).not.toBe(oldAttempt);
  });
});
