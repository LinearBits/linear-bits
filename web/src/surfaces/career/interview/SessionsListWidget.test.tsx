/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InterviewSummary } from '@/platform/api/interviewApi';

type ListResult = { ok: true; items: InterviewSummary[]; total?: number };

const mocks = vi.hoisted(() => ({
  auth: {
    userId: 'u1' as string | null,
    isAnonymous: false,
    ensureSignedInAccount: (async () => 'acct') as () => Promise<string | null>,
  },
  pending: [] as Array<(result: ListResult) => void>,
  list: vi.fn(),
  getSession: vi.fn(),
  reopen: vi.fn(),
  resume: vi.fn(),
  setIdentity: vi.fn(),
  setNodes: vi.fn(),
  enterCanvas: vi.fn(),
  openAuthDialog: vi.fn(),
  canRejoin: vi.fn(),
  retainDebrief: vi.fn(),
}));

vi.mock('@xyflow/react', () => ({ useReactFlow: () => ({ setNodes: mocks.setNodes }) }));
vi.mock('@/platform', () => ({ isPlatformConfigured: () => true }));
vi.mock('@/platform/session/authContext', () => ({ useAuth: () => mocks.auth }));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => mocks.openAuthDialog(...args),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterCanvas: mocks.enterCanvas }),
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    resumeInterviewSession: mocks.resume,
    setSessionIdentity: mocks.setIdentity,
    isCollaborating: false,
  }),
}));
vi.mock('@/platform/api/interviewApi', () => ({
  listInterviewSessionsResult: (...args: unknown[]) => mocks.list(...args),
  getInterviewSession: (...args: unknown[]) => mocks.getSession(...args),
  reopenInterviewSession: (...args: unknown[]) => mocks.reopen(...args),
}));

vi.mock('@/hooks/interviewSession', () => ({
  canRejoinEndedRoom: (...args: unknown[]) => mocks.canRejoin(...args),
}));
vi.mock('@/store/interview/debriefSession', () => ({
  retainDebriefSession: (...args: unknown[]) => mocks.retainDebrief(...args),
}));

import { SESSIONS_LIST_WIDGET } from './SessionsListWidget';

const row = (id: string, title: string) =>
  ({ id, title, status: 'active', roomCode: 'r', updatedAt: '2026-01-01' }) as InterviewSummary;

describe('SessionsListWidget', () => {
  beforeEach(() => {
    mocks.pending = [];
    mocks.auth = { userId: 'u1', isAnonymous: false, ensureSignedInAccount: async () => 'acct' };
    mocks.list.mockReset();
    mocks.list.mockImplementation(
      () => new Promise<ListResult>((resolve) => mocks.pending.push(resolve)),
    );
    mocks.getSession.mockReset();
    mocks.reopen.mockReset();
    mocks.resume.mockReset();
    mocks.setIdentity.mockReset();
    mocks.enterCanvas.mockReset();
    mocks.openAuthDialog.mockReset();
    mocks.canRejoin.mockReset().mockResolvedValue(true);
    mocks.retainDebrief.mockReset();
  });

  it('offers the board on this device next to sign-in when there is no account', async () => {
    mocks.auth = { userId: null, isAnonymous: true, ensureSignedInAccount: async () => null };
    const Body = SESSIONS_LIST_WIDGET.Body;
    render(<Body />);

    expect(await screen.findByText('Sign in free to see your past interviews.')).toBeTruthy();
    expect(mocks.list).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open your board on this device' }));
    expect(mocks.enterCanvas).toHaveBeenCalledWith({ view: 'ideas' });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(mocks.openAuthDialog).toHaveBeenCalledWith({
      tab: 'signup',
      source: 'interview-sessions',
    });
  });

  it('refetches on an account switch and never lets the older read land last', async () => {
    const Body = SESSIONS_LIST_WIDGET.Body;
    const view = render(<Body />);
    await vi.waitFor(() => expect(mocks.pending).toHaveLength(1));

    mocks.auth = { ...mocks.auth, userId: 'u2' };
    view.rerender(<Body />);
    await vi.waitFor(() => expect(mocks.pending).toHaveLength(2));

    await act(async () => mocks.pending[1]!({ ok: true, items: [row('b', 'New account')] }));
    await act(async () => mocks.pending[0]!({ ok: true, items: [row('a', 'Old account')] }));

    expect(screen.getByText('New account')).toBeTruthy();
    expect(screen.queryByText('Old account')).toBeNull();
  });

  it('loads later interview pages without duplicating rows', async () => {
    const Body = SESSIONS_LIST_WIDGET.Body;
    render(<Body />);
    await vi.waitFor(() => expect(mocks.pending).toHaveLength(1));
    await act(async () => mocks.pending[0]!({ ok: true, items: [row('a', 'First')], total: 2 }));

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    // Re-reads back over the loaded rows, so a row that shifted up is not skipped.
    expect(mocks.list).toHaveBeenLastCalledWith({ limit: 100, offset: 0 });
    await vi.waitFor(() => expect(mocks.pending).toHaveLength(2));
    await act(async () =>
      mocks.pending[1]!({ ok: true, items: [row('a', 'First'), row('b', 'Second')], total: 2 }),
    );

    expect(screen.getAllByText('First')).toHaveLength(1);
    expect(screen.getByText('Second')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });

  describe('resume', () => {
    const ended = (overrides: Partial<InterviewSummary> = {}) =>
      ({
        id: 'e1',
        title: 'Loop',
        status: 'ended',
        roomCode: null,
        updatedAt: '2026-01-01',
        ...overrides,
      }) as InterviewSummary;
    const full = (overrides: Record<string, unknown> = {}) => ({
      ok: true,
      status: 200,
      data: {
        id: 'e1',
        status: 'ended',
        purpose: 'interview',
        roomCode: 'ROOM1',
        guestToken: 'old-token',
        canvas: null,
        timeline: [],
        ...overrides,
      },
    });

    async function renderWith(rows: InterviewSummary[]) {
      const Body = SESSIONS_LIST_WIDGET.Body;
      render(<Body />);
      await vi.waitFor(() => expect(mocks.pending).toHaveLength(1));
      await act(async () => mocks.pending[0]!({ ok: true, items: rows }));
    }

    // Reopening put the row back to "Live" and revived the candidate's old
    // invite; an ended interview is reviewed as it is, like the canvas intents.
    it('reviews an ended interview without reopening it, using the stored room', async () => {
      mocks.getSession.mockResolvedValue(full());
      await renderWith([ended()]);

      fireEvent.click(screen.getByRole('button', { name: 'Review' }));
      await vi.waitFor(() => expect(mocks.resume).toHaveBeenCalledTimes(1));
      expect(mocks.reopen).not.toHaveBeenCalled();
      expect(mocks.resume).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'e1', roomCode: 'ROOM1', status: 'ended' }),
      );
      expect(mocks.setIdentity).toHaveBeenCalledWith({ guestToken: 'old-token' });
      // The list is re-read after a resume.
      await vi.waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    });

    it('reviews offline when a newer interview is live in the same room', async () => {
      mocks.getSession.mockResolvedValue(full());
      mocks.canRejoin.mockResolvedValue(false);
      await renderWith([ended()]);

      fireEvent.click(screen.getByRole('button', { name: 'Review' }));
      await vi.waitFor(() =>
        expect(mocks.retainDebrief).toHaveBeenCalledWith('e1', expect.anything()),
      );
      expect(mocks.canRejoin).toHaveBeenCalledWith('e1', 'ROOM1');
      expect(mocks.resume).not.toHaveBeenCalled();
      expect(mocks.setIdentity).not.toHaveBeenCalled();
    });

    it('reopens an ended study board and joins with its fresh invite', async () => {
      mocks.getSession.mockResolvedValue(full({ purpose: 'study' }));
      mocks.reopen.mockResolvedValue({
        ok: true,
        status: 200,
        data: { id: 'e1', status: 'active', roomCode: 'ROOM2', guestToken: 'new-token' },
      });
      await renderWith([ended({ purpose: 'study' })]);

      fireEvent.click(screen.getByRole('button', { name: 'Reopen' }));
      await vi.waitFor(() => expect(mocks.resume).toHaveBeenCalledTimes(1));
      expect(mocks.reopen).toHaveBeenCalledWith('e1');
      expect(mocks.resume).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'e1', roomCode: 'ROOM2', status: 'active' }),
      );
      expect(mocks.setIdentity).toHaveBeenCalledWith({ guestToken: 'new-token' });
    });

    it('explains a session with no room anywhere instead of rebuilding a roomless board', async () => {
      mocks.getSession.mockResolvedValue(full({ roomCode: null }));
      await renderWith([ended()]);

      fireEvent.click(screen.getByRole('button', { name: 'Review' }));
      expect(await screen.findByRole('alert')).toBeTruthy();
      expect(mocks.resume).not.toHaveBeenCalled();
      expect(mocks.reopen).not.toHaveBeenCalled();
    });
  });
});
