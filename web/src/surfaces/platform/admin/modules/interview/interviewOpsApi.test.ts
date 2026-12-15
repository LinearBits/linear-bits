import { describe, expect, it, vi } from 'vitest';
import { platformAuthRequest } from '@linearbits/shared/api/client';
import { endInterviewSessionsBatched, updateInterviewSession } from './interviewOpsApi';

vi.mock('@linearbits/shared/api/client', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/client')>(
    '@linearbits/shared/api/client',
  )),
  platformAuthRequest: vi.fn(),
}));

describe('updateInterviewSession', () => {
  it('patches the interview-scoped route, not the generic database resource', async () => {
    vi.mocked(platformAuthRequest).mockResolvedValue({ ok: true, status: 200, data: {} });

    await updateInterviewSession('session/1', { status: 'ended' });

    expect(vi.mocked(platformAuthRequest).mock.lastCall).toEqual([
      '/api/admin/interview/sessions/session%2F1',
      { method: 'PATCH', body: JSON.stringify({ status: 'ended' }) },
    ]);
  });
});

describe('endInterviewSessionsBatched', () => {
  it('limits concurrent PATCHes to five and continues after both kinds of failure', async () => {
    const request = vi.mocked(platformAuthRequest);
    request.mockReset();
    let releaseFirst!: () => void;
    const firstRequest = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    request.mockImplementation(async (path) => {
      const id = path.slice(path.lastIndexOf('/') + 1);
      if (id === 'session-1') await firstRequest;
      if (id === 'session-2') return { ok: false, status: 409, error: 'already ending' };
      if (id === 'session-3') throw new Error('connection lost');
      return { ok: true, status: 200, data: { id, status: 'ended' } };
    });
    const ids = Array.from({ length: 7 }, (_, i) => `session-${i + 1}`);

    const pending = endInterviewSessionsBatched(ids);
    expect(request).toHaveBeenCalledTimes(5);
    releaseFirst();
    const { ended, failed, updatedById } = await pending;

    expect(request.mock.calls).toEqual(
      ids.map((id) => [
        `/api/admin/interview/sessions/${id}`,
        { method: 'PATCH', body: JSON.stringify({ status: 'ended' }) },
      ]),
    );
    const endedIds = ['session-1', 'session-4', 'session-5', 'session-6', 'session-7'];
    expect({ ended, failed }).toEqual({ ended: 5, failed: 2 });
    expect(updatedById).toEqual(new Map(endedIds.map((id) => [id, { id, status: 'ended' }])));
  });
});
