/**
 * @vitest-environment happy-dom
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runCode } from '@/lib/run';
import { useDebugSession } from './useDebugSession';

vi.mock('@/lib/run', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/run')>();
  return { ...actual, runCode: vi.fn() };
});

const runCodeMock = vi.mocked(runCode);

const DRAFT = [
  'func solve(nums []int) int {',
  '\ttotal := 0',
  '\tfor _, value := range nums {',
  '\t\ttotal += value',
  '\t}',
  '\treturn total',
  '}',
].join('\n');

function renderSession() {
  return renderHook(() =>
    useDebugSession({ draft: DRAFT, lang: 'go', input: { nums: [1, 2] }, inputError: null }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('useDebugSession identity', () => {
  it('keeps the same session object across renders that change nothing', () => {
    // The Run studio's guarded wrapper and the memoised trace panel key on this
    // object; a fresh literal per render re-rendered up to 400 step rows per tick.
    const { result, rerender } = renderSession();
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});

describe('useDebugSession recording lifecycle', () => {
  it('aborts the in-flight recording when the learner cancels', () => {
    let signal: AbortSignal | undefined;
    runCodeMock.mockImplementation((request) => {
      signal = request.signal;
      return new Promise(() => {});
    });
    const { result } = renderSession();

    act(() => {
      result.current.record();
    });
    expect(result.current.status).toBe('recording');
    expect(signal).toBeDefined();
    expect(signal?.aborted).toBe(false);

    act(() => {
      result.current.cancel();
    });
    // Without the signal the abandoned run kept a sandbox slot until it settled.
    expect(signal?.aborted).toBe(true);
    expect(result.current.status).toBe('idle');
  });

  it('surfaces an error instead of hanging on "recording" when the run rejects', async () => {
    runCodeMock.mockRejectedValue(new Error('sandbox unreachable'));
    const { result } = renderSession();

    act(() => {
      result.current.record();
    });
    expect(result.current.status).toBe('recording');

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe('sandbox unreachable');
  });

  it('does not charge twice for a trace the sandbox never ran', async () => {
    // A trace costs 3 tokens — the dearest action on the sheet. The server
    // debits idempotently per charge key, so a retry after OUR proxy dropped
    // the run has to present the SAME key or the learner pays again for a trace
    // that never happened.
    runCodeMock.mockResolvedValue({
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: 'piston',
      error: 'Run service error (HTTP 502)',
    });
    const { result } = renderSession();

    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(result.current.status).toBe('error'));
    const first = runCodeMock.mock.calls[0]?.[0]?.meterAttempt;
    expect(first).toBeTruthy();

    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(runCodeMock).toHaveBeenCalledTimes(2));
    expect(runCodeMock.mock.calls[1]?.[0]?.meterAttempt).toBe(first);
  });

  it('buys a new trace when the proxy already spent the nonce', async () => {
    runCodeMock.mockResolvedValue({
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: 'piston',
      error: 'Run service error (HTTP 401)',
      charged: { cost: 3, balance: 7, unlimited: false },
    });
    const { result } = renderSession();

    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(result.current.status).toBe('error'));
    const first = runCodeMock.mock.calls[0]?.[0]?.meterAttempt;

    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(runCodeMock).toHaveBeenCalledTimes(2));
    expect(runCodeMock.mock.calls[1]?.[0]?.meterAttempt).not.toBe(first);
  });

  it('charges a fresh trace once the sandbox has answered', async () => {
    runCodeMock.mockResolvedValue({
      ok: true,
      stdout: '',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'piston',
    });
    const { result } = renderSession();

    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(runCodeMock).toHaveBeenCalledTimes(1));
    const first = runCodeMock.mock.calls[0]?.[0]?.meterAttempt;

    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(runCodeMock).toHaveBeenCalledTimes(2));
    // A run that reached the sandbox was paid for; the next one is a new trace
    // and rotates, or the meter would stop counting after the first success.
    expect(runCodeMock.mock.calls[1]?.[0]?.meterAttempt).not.toBe(first);
  });

  it('reports a bought trace and a refused one without calling the refusal a broken program', async () => {
    const onCharged = vi.fn();
    const onDenied = vi.fn();
    const { result, rerender } = renderHook(
      (_props: { denied: boolean }) =>
        useDebugSession({
          draft: DRAFT,
          lang: 'go',
          input: { nums: [1, 2] },
          inputError: null,
          onCharged,
          onDenied,
        }),
      { initialProps: { denied: false } },
    );

    runCodeMock.mockResolvedValue({
      ok: true,
      stdout: '',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'piston',
      charged: { cost: 3, balance: 37, unlimited: false },
    });
    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(onCharged).toHaveBeenCalledWith(37));

    runCodeMock.mockResolvedValue({
      ok: false,
      stdout: '',
      stderr: '',
      exitCode: null,
      timeMs: 0,
      engine: 'piston',
      error: 'You are out of tokens for this month.',
      denied: { reason: 'insufficient', message: 'You are out of tokens for this month.' },
    });
    rerender({ denied: true });
    act(() => {
      result.current.record();
    });
    await waitFor(() =>
      expect(onDenied).toHaveBeenCalledWith(expect.objectContaining({ reason: 'insufficient' })),
    );
    expect(result.current.status).toBe('idle');
    expect(result.current.error).toBeNull();
  });

  it('notifies onCharged with quota and debug_trace action for daily free debug allowances', async () => {
    const onCharged = vi.fn();
    const { result } = renderHook(() =>
      useDebugSession({
        draft: DRAFT,
        lang: 'go',
        input: { nums: [1, 2] },
        inputError: null,
        slug: 'two-sum',
        onCharged,
      }),
    );

    const quota = {
      used: 1,
      limit: 1,
      remaining: 0,
      unlimited: false,
      resetsAt: '2026-11-04T00:00:00Z',
    };
    runCodeMock.mockResolvedValue({
      ok: true,
      stdout: '',
      stderr: '',
      exitCode: 0,
      timeMs: 1,
      engine: 'piston',
      charged: { cost: 0, balance: 0, unlimited: true },
      quota,
    });
    act(() => {
      result.current.record();
    });
    await waitFor(() => expect(onCharged).toHaveBeenCalledWith(undefined, quota, 'debug_trace'));
  });

  it('aborts the in-flight recording when the panel unmounts', () => {
    let signal: AbortSignal | undefined;
    runCodeMock.mockImplementation((request) => {
      signal = request.signal;
      return new Promise(() => {});
    });
    const { result, unmount } = renderSession();

    act(() => {
      result.current.record();
    });
    expect(signal?.aborted).toBe(false);

    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
