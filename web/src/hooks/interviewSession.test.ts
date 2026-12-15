import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import {
  createInterviewSession,
  deleteInterviewSession,
  getInterviewSession,
  listInterviewSessionsResult,
  updateInterviewSession,
} from '@/platform/api/interviewApi';
import {
  bootstrapHostInterviewSession,
  buildJoinInterviewSession,
  buildResumeInterviewSession,
  findActiveHostedInterview,
  InterviewHostAuthorizationError,
  InterviewRoomConflictError,
} from './interviewSession';

const interviewState = vi.hoisted(() => ({
  markHost: vi.fn(),
  writeShare: vi.fn(),
}));

vi.mock('@/platform/api/interviewApi', () => ({
  createInterviewSession: vi.fn(),
  deleteInterviewSession: vi.fn(() => Promise.resolve({ ok: true, status: 200, data: null })),
  getInterviewSession: vi.fn(),
  listInterviewSessionsResult: vi.fn(),
  updateInterviewSession: vi.fn(),
}));
vi.mock('@/store/navigation/shareState', () => ({
  readShareFromUrl: () => null,
  writeShareToUrl: interviewState.writeShare,
}));
vi.mock('@/store/interview/hostRoom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/interview/hostRoom')>()),
  markInterviewHostRoom: interviewState.markHost,
}));

describe('interviewSession', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('buildJoinInterviewSession', () => {
    it('marks session kind as interview with guest token', () => {
      const meta = buildJoinInterviewSession('two-sum', 'guest-tok');
      expect(meta.kind).toBe('interview');
      expect(meta.activeProblemId).toBe('two-sum');
      expect(meta.guestToken).toBe('guest-tok');
    });

    it('lets classmates move shared study panels', () => {
      const meta = buildJoinInterviewSession(
        '',
        'guest-tok',
        'study',
        'Graph study group',
        'study-1',
      );
      expect(meta.boardPurpose).toBe('study');
      expect(meta.sessionId).toBe('study-1');
      expect(meta.interview?.guestCanMoveNodes).toBe(true);
    });
  });

  describe('buildResumeInterviewSession', () => {
    it('restores locked state from summary row', () => {
      const meta = buildResumeInterviewSession({
        id: 'sess-1',
        title: 'Mock',
        brief: null,
        status: 'active',
        roomCode: 'ABCD',
        guestLinkEnabled: true,
        canvasLocked: true,
        updatedAt: new Date().toISOString(),
      });
      expect(meta.kind).toBe('interview');
      expect(meta.sessionId).toBe('sess-1');
      expect(meta.interviewRuntime?.locked).toBe(true);
    });

    it('restores shared panel editing for a study board', () => {
      const meta = buildResumeInterviewSession({
        id: 'study-1',
        title: 'Graph study group',
        purpose: 'study',
        brief: null,
        status: 'active',
        roomCode: 'STUDYROOM',
        guestLinkEnabled: true,
        canvasLocked: false,
        updatedAt: new Date().toISOString(),
      });
      expect(meta.boardPurpose).toBe('study');
      expect(meta.interview?.guestCanMoveNodes).toBe(true);
    });
  });

  it('finds the active saved session on a later page by room code', async () => {
    vi.mocked(listInterviewSessionsResult)
      .mockResolvedValueOnce({
        ok: true,
        total: 2,
        items: [{ id: 'old', roomCode: 'ABCD', status: 'ended' }],
      } as never)
      .mockResolvedValueOnce({
        ok: true,
        total: 2,
        items: [{ id: 'saved', roomCode: 'abcd', status: 'active' }],
      } as never);

    expect((await findActiveHostedInterview('ABCD'))?.id).toBe('saved');
    expect(listInterviewSessionsResult).toHaveBeenNthCalledWith(2, { limit: 100, offset: 1 });
  });

  it('finds a live room the host archived', async () => {
    vi.mocked(listInterviewSessionsResult)
      .mockResolvedValueOnce({ ok: true, total: 0, items: [] } as never)
      .mockResolvedValueOnce({
        ok: true,
        total: 1,
        items: [{ id: 'archived-live', roomCode: 'ABCD', status: 'active' }],
      } as never);

    expect((await findActiveHostedInterview('ABCD'))?.id).toBe('archived-live');
    expect(listInterviewSessionsResult).toHaveBeenNthCalledWith(2, {
      limit: 100,
      offset: 0,
      archived: true,
    });
  });

  it('reports a saved-session lookup failure instead of treating it as a new room', async () => {
    vi.mocked(listInterviewSessionsResult).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'unavailable',
    });
    await expect(findActiveHostedInterview('ABCD')).rejects.toThrow(
      'Could not load saved interviews',
    );
  });

  describe('bootstrapHostInterviewSession', () => {
    it("launches a booking's prepared draft board instead of creating a second board", async () => {
      // Scheduling → Prep interview made the draft; its prep names it.
      const config = buildInterviewLaunchConfig({
        ...defaultInterviewPrepDraft(),
        sessionId: 'booking-draft',
      });
      vi.mocked(getInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: {
          id: 'booking-draft',
          title: 'Onsite — Ada',
          status: 'active',
          roomCode: null,
          guestToken: 'guest-d',
        },
      } as never);
      vi.mocked(updateInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'booking-draft', roomCode: 'ABCD' },
      } as never);

      const result = await bootstrapHostInterviewSession('', 'ABCD', config);

      expect(createInterviewSession).not.toHaveBeenCalled();
      expect(updateInterviewSession).toHaveBeenCalledWith(
        'booking-draft',
        expect.objectContaining({ roomCode: 'ABCD' }),
      );
      expect(result.backendDegraded).toBe(false);
      expect(result.sessionMeta.sessionId).toBe('booking-draft');
      expect(result.sessionMeta.boardTitle).toBe('Onsite — Ada');
    });

    it('creates a board when the prepared draft already ran (or is gone)', async () => {
      const config = buildInterviewLaunchConfig({
        ...defaultInterviewPrepDraft(),
        sessionId: 'booking-draft',
      });
      vi.mocked(getInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'booking-draft', status: 'active', roomCode: 'OLDROOM' },
      } as never);
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'sess-2', guestToken: 'guest-2' },
      } as never);
      vi.mocked(updateInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'sess-2' },
      } as never);

      const result = await bootstrapHostInterviewSession('', 'ABCD', config);

      expect(createInterviewSession).toHaveBeenCalledWith(config.title, 'interview');
      expect(result.sessionMeta.sessionId).toBe('sess-2');
    });

    it('persists the generated briefing and arms (does not start) the configured timer', async () => {
      const config = buildInterviewLaunchConfig({
        ...defaultInterviewPrepDraft(),
        candidate: 'Ada Lovelace',
        durationMinutes: 60,
      });
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'sess-1', guestToken: 'guest-1' },
      } as never);
      vi.mocked(updateInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'sess-1' },
      } as never);

      const result = await bootstrapHostInterviewSession('two-sum', 'ABCD', config);

      expect(createInterviewSession).toHaveBeenCalledWith(config.title, 'interview');
      expect(updateInterviewSession).toHaveBeenCalledWith('sess-1', {
        roomCode: 'ABCD',
        questions: config.questions,
        rubric: config.rubric,
        notes: config.notes,
        brief: config.brief,
      });
      expect(result.backendDegraded).toBe(false);
      expect(result.sessionMeta.sessionId).toBe('sess-1');
      expect(result.sessionMeta.guestToken).toBe('guest-1');
      expect(result.sessionMeta.interview).toEqual(config.settings);
      // Lobby: full duration armed but paused, so a late-joining candidate
      // still gets the whole configured interview.
      const timer = result.sessionMeta.interviewRuntime?.timer;
      expect(timer?.durationMs).toBe(config.durationMinutes * 60_000);
      expect(timer?.remainingMs).toBe(config.durationMinutes * 60_000);
      expect(timer?.running).toBe(false);
      expect(timer?.endsAt).toBeNull();
    });

    it('marks backend degraded when create fails', async () => {
      vi.mocked(createInterviewSession).mockRejectedValue(new Error('network'));
      const result = await bootstrapHostInterviewSession('two-sum', 'ABCD');
      expect(result.backendDegraded).toBe(true);
      expect(result.sessionMeta.sessionId).toBeUndefined();
    });

    it('starts a study board only after its session and room are saved', async () => {
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'study-1', guestToken: 'guest-1', purpose: 'study' },
      } as never);
      vi.mocked(updateInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'study-1', purpose: 'study' },
      } as never);

      const result = await bootstrapHostInterviewSession('', 'STUDYROOM', undefined, {
        purpose: 'study',
        title: 'Graph study group',
      });
      expect(createInterviewSession).toHaveBeenCalledWith('Graph study group', 'study');
      expect(result.sessionMeta.boardPurpose).toBe('study');
      expect(result.sessionMeta.boardTitle).toBe('Graph study group');
      expect(result.sessionMeta.sessionId).toBe('study-1');
      expect(result.sessionMeta.interview?.guestCanMoveNodes).toBe(true);
      expect(interviewState.markHost).toHaveBeenCalledWith('STUDYROOM');
    });

    it('does not open an unsaved study board', async () => {
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: false,
        status: 500,
        error: 'unavailable',
      } as never);

      await expect(
        bootstrapHostInterviewSession('', 'STUDYROOM', undefined, {
          purpose: 'study',
          title: 'Graph study group',
        }),
      ).rejects.toThrow(/saved session/);
      expect(interviewState.markHost).not.toHaveBeenCalled();
      expect(interviewState.writeShare).not.toHaveBeenCalled();
    });

    it('rejects a server that ignores the study purpose', async () => {
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'legacy-1', purpose: 'interview' },
      } as never);
      vi.mocked(updateInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'legacy-1', purpose: 'interview' },
      } as never);

      await expect(
        bootstrapHostInterviewSession('', 'STUDYROOM', undefined, {
          purpose: 'study',
          title: 'Graph study group',
        }),
      ).rejects.toThrow(/supported, saved session/);
      expect(interviewState.markHost).not.toHaveBeenCalled();
    });

    it.each([401, 403] as const)(
      'rejects create status %s instead of opening a relay room',
      async (status) => {
        vi.mocked(createInterviewSession).mockResolvedValue({
          ok: false,
          status,
          error: 'not allowed',
        } as never);

        await expect(bootstrapHostInterviewSession('two-sum', 'ABCD')).rejects.toEqual(
          expect.objectContaining({ name: 'InterviewHostAuthorizationError', status }),
        );
        expect(updateInterviewSession).not.toHaveBeenCalled();
        expect(interviewState.markHost).not.toHaveBeenCalled();
        expect(interviewState.writeShare).not.toHaveBeenCalled();
      },
    );

    it('stops the launch when the board allowance is spent, instead of opening an unsaved room', async () => {
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: false,
        status: 402,
        error: "You have used this month's 5 free new boards.",
        usageLimit: { key: 'interview_boards', limit: 5, period: 'month' },
      } as never);

      await expect(bootstrapHostInterviewSession('two-sum', 'ABCD')).rejects.toEqual(
        expect.objectContaining({
          name: 'InterviewBoardLimitError',
          message: "You have used this month's 5 free new boards.",
        }),
      );
      expect(updateInterviewSession).not.toHaveBeenCalled();
      expect(interviewState.markHost).not.toHaveBeenCalled();
    });

    it('marks backend degraded when update fails', async () => {
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'sess-1', guestToken: 'guest-1' },
      } as never);
      vi.mocked(updateInterviewSession).mockResolvedValue({
        ok: false,
        status: 500,
        error: 'update failed',
      } as never);

      const result = await bootstrapHostInterviewSession('two-sum', 'ABCD');

      expect(result.backendDegraded).toBe(true);
      expect(result.sessionMeta.sessionId).toBeUndefined();
      expect(result.sessionMeta.guestToken).toBeUndefined();
      // Retried once, then the unbound draft is dropped so it holds no board slot.
      expect(updateInterviewSession).toHaveBeenCalledTimes(2);
      expect(deleteInterviewSession).toHaveBeenCalledWith('sess-1');
    });

    it('keeps the board when the retried bind succeeds', async () => {
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'sess-1', guestToken: 'guest-1' },
      } as never);
      vi.mocked(updateInterviewSession)
        .mockRejectedValueOnce(new Error('timeout'))
        .mockResolvedValueOnce({ ok: true, status: 200, data: { id: 'sess-1' } } as never);

      const result = await bootstrapHostInterviewSession('two-sum', 'ABCD');

      expect(result.backendDegraded).toBe(false);
      expect(result.sessionMeta.sessionId).toBe('sess-1');
      expect(deleteInterviewSession).not.toHaveBeenCalled();
    });

    it.each([401, 403] as const)(
      'rejects update status %s instead of opening a relay room',
      async (status) => {
        vi.mocked(createInterviewSession).mockResolvedValue({
          ok: true,
          status: 200,
          data: { id: 'sess-1', guestToken: 'guest-1' },
        } as never);
        vi.mocked(updateInterviewSession).mockResolvedValue({
          ok: false,
          status,
          error: 'not allowed',
        } as never);

        await expect(bootstrapHostInterviewSession('two-sum', 'ABCD')).rejects.toBeInstanceOf(
          InterviewHostAuthorizationError,
        );
        expect(interviewState.markHost).not.toHaveBeenCalled();
        expect(interviewState.writeShare).not.toHaveBeenCalled();
      },
    );

    it('stops the launch when the room code belongs to someone else (409)', async () => {
      vi.mocked(createInterviewSession).mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'sess-1', guestToken: 'guest-1' },
      } as never);
      vi.mocked(updateInterviewSession).mockResolvedValue({
        ok: false,
        status: 409,
        error: 'room code belongs to someone else',
      } as never);

      const launch = bootstrapHostInterviewSession('two-sum', 'ABCDEFGHJKMN');
      await expect(launch).rejects.toBeInstanceOf(InterviewRoomConflictError);
      await expect(launch).rejects.toThrow(/fresh room/);
      // Never mark the host or put the taken code in the share URL.
      expect(interviewState.markHost).not.toHaveBeenCalled();
      expect(deleteInterviewSession).toHaveBeenCalledWith('sess-1');
      expect(interviewState.writeShare).not.toHaveBeenCalled();
    });
  });
});
