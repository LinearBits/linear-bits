/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getStudioState, setStudioOverlay } from '../studioStore';
import { RoomControlsBody } from './RoomControlsPanel';

const mocks = vi.hoisted(() => ({
  collab: {} as Record<string, unknown>,
  studio: {} as Record<string, unknown>,
  setLocked: vi.fn(),
  setSessionIdentity: vi.fn(),
  setStatus: vi.fn(),
  patch: vi.fn(),
  copyText: vi.fn(),
  rotateToken: vi.fn(),
  endSession: vi.fn(),
  reopenSession: vi.fn(),
  endDebrief: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ mode: 'study', activeItemId: 'item-1' }),
  useWorkspaceAppearance: () => ({
    theme: 'dark',
    palette: 'default',
    themePreset: 'default',
  }),
  useWorkspaceChrome: () => ({ dir: 'ltr' }),
}));

vi.mock('@/store/navigation/shareState', () => ({
  buildInterviewInviteUrl: (_s: unknown, room: string, token?: string) =>
    `https://example.test/join/${room}?t=${token ?? ''}`,
  buildInviteUrl: (_s: unknown, room: string) => `https://example.test/join/${room}`,
}));

vi.mock('@/components/shared/nodeui', () => ({ RADIUS_CTRL: 'rounded' }));

vi.mock('@/platform/api/interviewApi', () => ({
  rotateInterviewToken: mocks.rotateToken,
  reopenInterviewSession: mocks.reopenSession,
  // AdmissionRoster polls this from inside the panel body.
  listInterviewParticipants: vi.fn(async () => ({ ok: true, status: 200, data: [] })),
  approveInterviewParticipant: vi.fn(async () => ({ ok: true, status: 200 })),
  kickInterviewParticipant: vi.fn(async () => ({ ok: true, status: 200 })),
}));

vi.mock('../endInterviewFlow', () => ({
  endInterviewToDebrief: mocks.endDebrief,
}));

vi.mock('../../interviewControls', () => ({ copyTextToClipboard: mocks.copyText }));

vi.mock('../StudioSessionProvider', () => ({
  useStudioSession: () => mocks.studio,
  useStudioSessionActions: () => mocks.studio,
  useStudioSessionMeta: () => mocks.studio,
  useStudioSessionData: () => mocks.studio,
}));

vi.mock('../useBoardExport', () => ({
  BOARD_EXPORT_FORMATS: [
    { id: 'md', label: 'Markdown' },
    { id: 'json', label: 'JSON' },
  ],
  useBoardExport: () => ({ hasBoard: false, status: '', doExport: vi.fn() }),
}));

function makeCollab(overrides: Record<string, unknown> = {}) {
  return {
    session: {
      kind: 'interview',
      sessionId: 'sess-1',
      guestToken: 'tok-1',
      interviewRuntime: { locked: false, hostFollow: false, hostFrameFollow: false },
    },
    room: 'ROOM42',
    isHost: true,
    isCollaborating: true,
    setLocked: mocks.setLocked,
    setHostFollow: vi.fn(),
    setHostFrameFollow: vi.fn(),
    setSessionIdentity: mocks.setSessionIdentity,
    subDocs: {},
    leaveSession: vi.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  mocks.collab = makeCollab();
  mocks.studio = {
    guestLinkEnabled: true,
    status: 'active',
    setGuestLinkEnabled: vi.fn(),
    setStatus: mocks.setStatus,
    patch: mocks.patch,
  };
  mocks.setLocked.mockReset();
  mocks.setSessionIdentity.mockReset();
  mocks.setStatus.mockReset();
  mocks.patch.mockReset();
  mocks.copyText.mockReset().mockResolvedValue(true);
  mocks.rotateToken.mockReset();
  mocks.endDebrief.mockReset();
  mocks.reopenSession.mockReset();
  setStudioOverlay(null);
});

describe('RoomControlsBody link rotation', () => {
  it('asks before rotating or disabling the link while a guest is in the room', async () => {
    mocks.collab = makeCollab({
      players: [
        { id: 'host', role: 'host' },
        { id: 'cand', role: 'player' },
      ],
      self: { id: 'host' },
    });
    mocks.rotateToken.mockResolvedValue({ ok: true, status: 200, data: { guestToken: 'tok-2' } });
    render(<RoomControlsBody />);

    fireEvent.click(screen.getByRole('button', { name: /Rotate link/ }));
    expect(mocks.rotateToken).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Rotate anyway' }));
    await waitFor(() => expect(mocks.rotateToken).toHaveBeenCalledWith('sess-1'));

    fireEvent.click(screen.getByRole('switch', { name: /Guest link enabled/ }));
    expect(mocks.studio.setGuestLinkEnabled).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off' }));
    expect(mocks.studio.setGuestLinkEnabled).toHaveBeenCalledWith(false);
  });

  it('shows a visible failure with retry when rotation fails', async () => {
    mocks.rotateToken.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    render(<RoomControlsBody />);
    const rotate = screen.getByRole('button', { name: /Rotate link/ });
    fireEvent.click(rotate);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('couldn’t be rotated');
    expect((rotate as HTMLButtonElement).disabled).toBe(false);
    expect(mocks.setSessionIdentity).not.toHaveBeenCalled();
  });

  it('adopts the new token and copies the fresh invite on success', async () => {
    mocks.rotateToken.mockResolvedValue({
      ok: true,
      status: 200,
      data: { guestToken: 'tok-2' },
    });
    render(<RoomControlsBody />);
    fireEvent.click(screen.getByRole('button', { name: /Rotate link/ }));
    await waitFor(() =>
      expect(mocks.setSessionIdentity).toHaveBeenCalledWith({ guestToken: 'tok-2' }),
    );
    await waitFor(() =>
      expect(mocks.copyText).toHaveBeenCalledWith('https://example.test/join/ROOM42?t=tok-2'),
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('clears a previous failure when retrying', async () => {
    mocks.rotateToken
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { guestToken: 'tok-2' } });
    render(<RoomControlsBody />);
    const rotate = screen.getByRole('button', { name: /Rotate link/ });
    fireEvent.click(rotate);
    await screen.findByRole('alert');
    fireEvent.click(rotate);
    await waitFor(() => expect(mocks.setSessionIdentity).toHaveBeenCalled());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('RoomControlsBody end/reopen', () => {
  it('routes End through the shared wrap-up confirm instead of ending one-click', () => {
    render(<RoomControlsBody />);
    fireEvent.click(screen.getByRole('button', { name: 'End interview' }));
    expect(getStudioState().overlay).toBe('end');
    expect(mocks.endDebrief).not.toHaveBeenCalled();
    expect(mocks.setStatus).not.toHaveBeenCalled();
    expect(mocks.setLocked).not.toHaveBeenCalled();
  });

  it('shows a visible failure when reopening fails', async () => {
    mocks.studio = { ...mocks.studio, status: 'ended' };
    mocks.reopenSession.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    render(<RoomControlsBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Reopen interview' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('couldn’t be reopened');
    expect(mocks.setStatus).not.toHaveBeenCalled();
  });

  it('shows the board limit instead of asking the host to retry the connection', async () => {
    mocks.studio = { ...mocks.studio, status: 'ended' };
    const error = 'You’ve reached your active board limit. End an active board to reopen this one.';
    mocks.reopenSession.mockResolvedValue({
      ok: false,
      status: 402,
      error,
      usageLimit: { key: 'interview_boards', limit: 1, period: 'never' },
    });
    render(<RoomControlsBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Reopen interview' }));
    expect((await screen.findByRole('alert')).textContent).toContain(error);
    expect(mocks.setStatus).not.toHaveBeenCalled();
  });

  it('adopts the fresh invite token a reopen mints and persists the unlock', async () => {
    mocks.studio = { ...mocks.studio, status: 'ended' };
    mocks.reopenSession.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1', status: 'active', guestToken: 'tok-reopened' },
    });
    render(<RoomControlsBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Reopen interview' }));
    await waitFor(() => expect(mocks.setStatus).toHaveBeenCalledWith('active'));
    expect(mocks.setSessionIdentity).toHaveBeenCalledWith({ guestToken: 'tok-reopened' });
    expect(mocks.setLocked).toHaveBeenCalledWith(false);
    expect(mocks.patch).toHaveBeenCalledWith({ canvasLocked: false }, 0);
  });
});

describe('RoomControlsBody invite copy', () => {
  it('surfaces clipboard failures with manual-copy guidance', async () => {
    mocks.copyText.mockResolvedValue(false);
    render(<RoomControlsBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy invite link' }));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Copy failed');
  });
});

describe('RoomControlsBody host gate', () => {
  it('explains the closed room instead of rendering an empty box', () => {
    mocks.collab = makeCollab({ isHost: false });
    render(<RoomControlsBody />);
    expect(screen.getByText(/Room closed/)).toBeTruthy();
    // None of the live-room controls are offered without a room to act on.
    expect(screen.queryByRole('button', { name: /Rotate/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /End interview/ })).toBeNull();
  });
});
