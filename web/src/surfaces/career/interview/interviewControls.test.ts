import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { InterviewRuntime, SessionMeta } from '@/lib/session';
import { defaultInterviewRuntime, interviewSession } from '@/lib/session';
import {
  DEFAULT_TIMER_MS,
  copyTextToClipboard,
  endInterview,
  toggleSessionTimer,
} from './interviewControls';
import {
  endInterviewSession,
  getInterviewSession,
  updateInterviewSession,
} from '@/platform/api/interviewApi';
import { registerInterviewBoardFlush } from './boardFlushRegistry';

vi.mock('@/platform/api/interviewApi', () => ({
  endInterviewSession: vi.fn(() =>
    Promise.resolve({ ok: false, status: 500, error: 'unavailable' }),
  ),
  getInterviewSession: vi.fn(() =>
    Promise.resolve({ ok: false, status: 500, error: 'unavailable' }),
  ),
  updateInterviewSession: vi.fn(() =>
    Promise.resolve({ ok: false, status: 500, error: 'unavailable' }),
  ),
}));

function timerApi() {
  return { startTimer: vi.fn(), pauseTimer: vi.fn(), resumeTimer: vi.fn() };
}

function withTimer(patch: Partial<InterviewRuntime>): SessionMeta {
  const s = interviewSession('two-sum');
  s.interviewRuntime = { ...defaultInterviewRuntime(), ...patch };
  return s;
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe('toggleSessionTimer', () => {
  it('pauses a running timer', () => {
    const api = timerApi();
    const session = withTimer({
      timer: {
        durationMs: 60_000,
        running: true,
        endsAt: Date.now() + 60_000,
        remainingMs: 60_000,
      },
    });
    expect(toggleSessionTimer(session, api)).toBe('paused');
    expect(api.pauseTimer).toHaveBeenCalledOnce();
    expect(api.startTimer).not.toHaveBeenCalled();
  });

  it('resumes a paused timer with remaining time', () => {
    const api = timerApi();
    const session = withTimer({
      timer: { durationMs: 60_000, running: false, endsAt: null, remainingMs: 30_000 },
    });
    expect(toggleSessionTimer(session, api)).toBe('resumed');
    expect(api.resumeTimer).toHaveBeenCalledOnce();
  });

  it('starts a fresh default countdown when no timer is set', () => {
    const api = timerApi();
    const session = interviewSession('two-sum');
    expect(toggleSessionTimer(session, api)).toBe('started');
    expect(api.startTimer).toHaveBeenCalledWith(DEFAULT_TIMER_MS);
  });

  it('starts fresh when the runtime is missing entirely (guest-shaped meta)', () => {
    const api = timerApi();
    const session: SessionMeta = { kind: 'interview' };
    expect(toggleSessionTimer(session, api, 5_000)).toBe('started');
    expect(api.startTimer).toHaveBeenCalledWith(5_000);
  });
});

describe('endInterview', () => {
  // The whiteboard autosave debounces by seconds. Ending read the stored
  // canvas before those strokes landed, wrote the snapshot over it, and the
  // flush that followed the leave replaced the canvas again — without the
  // snapshot. The pending board goes first, then the read, then the snapshot.
  it('flushes the pending whiteboard before reading the canvas for the snapshot', async () => {
    const runtime = createTestRuntime();
    const order: string[] = [];
    const unregister = registerInterviewBoardFlush(
      async () => {
        order.push('flush');
      },
      undefined,
      runtime,
    );
    vi.mocked(getInterviewSession).mockImplementation(async () => {
      order.push('read');
      return { ok: true, status: 200, data: { id: 'sess-1', canvas: { elements: [] } } } as never;
    });
    vi.mocked(updateInterviewSession).mockImplementation(async () => {
      order.push('snapshot');
      return { ok: true, status: 200, data: {} } as never;
    });
    vi.mocked(endInterviewSession).mockImplementation(async () => {
      order.push('end');
      return { ok: true, status: 200, data: { id: 'sess-1' } } as never;
    });
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });
    try {
      await endInterview({
        session,
        setLocked: vi.fn(),
        leaveSession: vi.fn(),
        codeSnapshot: { language: 'go', source: 'package main' },
        runtime,
      });
    } finally {
      unregister();
    }
    expect(order).toEqual(['flush', 'read', 'snapshot', 'end']);
    expect(updateInterviewSession).toHaveBeenCalledWith('sess-1', {
      canvas: { elements: [], code: { language: 'go', source: 'package main' } },
    });
  });

  it('still ends when the board flush rejects', async () => {
    const unregister = registerInterviewBoardFlush(() => Promise.reject(new Error('offline')));
    vi.mocked(endInterviewSession).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1' },
    } as never);
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });
    try {
      await expect(
        endInterview({ session, setLocked: vi.fn(), leaveSession: vi.fn() }),
      ).resolves.toEqual({ ok: true });
    } finally {
      unregister();
    }
  });

  it('ends the durable session, locks the board and leaves', async () => {
    vi.mocked(endInterviewSession).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1' },
    } as never);
    const setLocked = vi.fn();
    const leaveSession = vi.fn();
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });
    await expect(endInterview({ session, setLocked, leaveSession })).resolves.toEqual({
      ok: true,
    });
    expect(endInterviewSession).toHaveBeenCalledWith('sess-1');
    expect(setLocked).toHaveBeenCalledWith(true);
    expect(leaveSession).toHaveBeenCalledOnce();
  });

  // `setLocked` only queues a state update; its publish ran in an effect, after
  // `leaveSession` had closed the socket in the same tick, so the candidate
  // never heard the interview end.
  it('hands the final envelope to the relay before leaving the room', async () => {
    vi.mocked(endInterviewSession).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1' },
    } as never);
    const order: string[] = [];
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });
    await endInterview({
      session,
      setLocked: () => order.push('lock'),
      publishInterviewEnded: () => {
        order.push('publish-ended');
        return true;
      },
      leaveSession: () => order.push('leave'),
    });
    expect(order).toEqual(['lock', 'publish-ended', 'leave']);
  });

  it('does not announce an end the server refused', async () => {
    vi.mocked(endInterviewSession).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'boom',
    });
    const publishInterviewEnded = vi.fn(() => true);
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });
    const result = await endInterview({
      session,
      setLocked: vi.fn(),
      publishInterviewEnded,
      leaveSession: vi.fn(),
    });
    expect(result.ok).toBe(false);
    expect(publishInterviewEnded).not.toHaveBeenCalled();
  });

  it('skips the REST call on the relay-only fallback but still locks and leaves', async () => {
    const setLocked = vi.fn();
    const leaveSession = vi.fn();
    await expect(
      endInterview({ session: interviewSession('two-sum'), setLocked, leaveSession }),
    ).resolves.toEqual({ ok: true });
    expect(endInterviewSession).not.toHaveBeenCalled();
    expect(setLocked).toHaveBeenCalledWith(true);
    expect(leaveSession).toHaveBeenCalledOnce();
  });

  it('keeps the host in the room when the REST end fails', async () => {
    vi.mocked(endInterviewSession).mockResolvedValue({
      ok: false,
      status: 500,
      error: 'boom',
    });
    const setLocked = vi.fn();
    const leaveSession = vi.fn();
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });
    const result = await endInterview({ session, setLocked, leaveSession });
    expect(result.ok).toBe(false);
    expect(setLocked).not.toHaveBeenCalled();
    expect(leaveSession).not.toHaveBeenCalled();
  });

  it('preserves the durable briefing when attaching the final code snapshot', async () => {
    vi.mocked(endInterviewSession).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1' },
    } as never);
    vi.mocked(getInterviewSession).mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1', canvas: { studioBrief: { candidate: 'Ada' } } },
    } as never);
    const session = interviewSession('two-sum', undefined, { sessionId: 'sess-1' });

    await endInterview({
      session,
      setLocked: vi.fn(),
      leaveSession: vi.fn(),
      codeSnapshot: { source: 'return 42' },
    });

    expect(updateInterviewSession).toHaveBeenCalledWith('sess-1', {
      canvas: {
        studioBrief: { candidate: 'Ada' },
        code: { source: 'return 42' },
      },
    });
    expect(endInterviewSession).toHaveBeenCalledWith('sess-1');
  });

  it.each([null, { id: 'sess-1' }, { id: 'another-session', canvas: {} }])(
    'ends without overwriting the board when the stored canvas is unavailable (%j)',
    async (data) => {
      vi.mocked(getInterviewSession).mockResolvedValueOnce({
        ok: true,
        status: 200,
        data,
      } as never);
      vi.mocked(endInterviewSession).mockResolvedValueOnce({ ok: true, status: 204, data: null });

      const ended = await endInterview({
        session: interviewSession('two-sum', undefined, { sessionId: 'sess-1' }),
        setLocked: vi.fn(),
        leaveSession: vi.fn(),
        codeSnapshot: { source: 'return 42' },
      });

      expect(ended.ok).toBe(true);
      expect(updateInterviewSession).not.toHaveBeenCalled();
    },
  );

  it('keeps the latest board contents if another tab saves during the final snapshot', async () => {
    const read = (updatedAt: string, elements: string[]) =>
      ({
        ok: true,
        status: 200,
        data: { id: 'sess-1', canvas: { elements }, updatedAt },
      }) as never;
    const older = '2026-11-02T14:15:03Z';
    const newer = '2026-11-02T14:15:04Z';
    vi.mocked(getInterviewSession)
      .mockResolvedValueOnce(read(older, ['original']))
      .mockResolvedValueOnce(read(newer, ['original', 'new stroke']));
    vi.mocked(updateInterviewSession)
      .mockResolvedValueOnce({ ok: false, status: 409, error: 'version changed' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: null });
    vi.mocked(endInterviewSession).mockResolvedValueOnce({ ok: true, status: 204, data: null });

    await endInterview({
      session: interviewSession('two-sum', undefined, { sessionId: 'sess-1' }),
      setLocked: vi.fn(),
      leaveSession: vi.fn(),
      codeSnapshot: 'final code',
    });

    expect(updateInterviewSession).toHaveBeenNthCalledWith(1, 'sess-1', {
      canvas: { elements: ['original'], code: 'final code' },
      expectedUpdatedAt: older,
    });
    expect(updateInterviewSession).toHaveBeenNthCalledWith(2, 'sess-1', {
      canvas: { elements: ['original', 'new stroke'], code: 'final code' },
      expectedUpdatedAt: newer,
    });
  });
});

describe('copyTextToClipboard', () => {
  it('uses the async clipboard API when available', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    await expect(copyTextToClipboard('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
  });

  it('falls back to a temporary textarea when the clipboard API rejects', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn(() => Promise.reject(new Error('blocked'))) },
    });
    const ta = {
      value: '',
      setAttribute: vi.fn(),
      style: {} as Record<string, string>,
      select: vi.fn(),
      remove: vi.fn(),
    };
    const execCommand = vi.fn(() => true);
    vi.stubGlobal('document', {
      createElement: vi.fn(() => ta),
      body: { appendChild: vi.fn() },
      execCommand,
    });
    await expect(copyTextToClipboard('fallback')).resolves.toBe(true);
    expect(ta.value).toBe('fallback');
    expect(ta.select).toHaveBeenCalledOnce();
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(ta.remove).toHaveBeenCalledOnce();
  });

  it('returns false when both paths fail', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn(() => Promise.reject(new Error('blocked'))) },
    });
    vi.stubGlobal('document', {
      createElement: vi.fn(() => {
        throw new Error('no dom');
      }),
    });
    await expect(copyTextToClipboard('nope')).resolves.toBe(false);
  });
});
