import { describe, expect, it, vi } from 'vitest';
import { probePublicInterviewSession } from './guestGateProbe';

const session = {
  id: 's1',
  title: 'Frontend loop',
  status: 'active',
  canvasLocked: false,
  roomCode: 'ABCD',
  canvas: null,
};

const jsonResponse = (body: unknown, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  }) as Response;

const noSleep = () => Promise.resolve();

describe('probePublicInterviewSession', () => {
  it('returns ok with the session on a 200', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(session));
    const probe = await probePublicInterviewSession('tok', { fetchImpl, sleep: noSleep });
    expect(probe).toEqual({ kind: 'ok', session });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toContain('/api/interviews/token/tok');
  });

  it('treats a 404 as positively closed with no retries', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: 'not found' }, 404));
    const probe = await probePublicInterviewSession('tok', { fetchImpl, sleep: noSleep });
    expect(probe).toEqual({ kind: 'closed' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('retries network failures with backoff before giving up as unreachable', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const probe = await probePublicInterviewSession('tok', {
      fetchImpl,
      sleep,
      delays: [10, 20],
    });
    expect(probe).toEqual({ kind: 'unreachable' });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls.map((c) => c[0])).toEqual([10, 20]);
  });

  it('recovers when a retry succeeds', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse(session));
    const probe = await probePublicInterviewSession('tok', {
      fetchImpl,
      sleep: noSleep,
      delays: [10],
    });
    expect(probe).toEqual({ kind: 'ok', session });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('treats 5xx as unreachable (retryable), not closed', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: 'boom' }, 502));
    const probe = await probePublicInterviewSession('tok', {
      fetchImpl,
      sleep: noSleep,
      delays: [],
    });
    expect(probe).toEqual({ kind: 'unreachable' });
  });

  it('treats a non-active session body as closed', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ ...session, status: 'ended' }));
    const probe = await probePublicInterviewSession('tok', {
      fetchImpl,
      sleep: noSleep,
      delays: [],
    });
    expect(probe).toEqual({ kind: 'closed' });
  });
});
