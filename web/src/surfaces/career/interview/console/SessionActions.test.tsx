/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { effectiveCandidatePermissions, SessionActions } from './SessionActions';

const mocks = vi.hoisted(() => ({
  collab: {} as Record<string, unknown>,
  updateInterviewSettings: vi.fn(),
  copyText: vi.fn(),
  getInterviewSession: vi.fn(),
  readMirror: vi.fn(),
  saveSettings: vi.fn(),
  patchRuntime: vi.fn(),
  setBoardLock: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
}));

vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => 'https://example.test/invite',
}));

vi.mock('../interviewControls', () => ({
  copyTextToClipboard: mocks.copyText,
  endInterview: vi.fn(),
  setInterviewBoardLock: mocks.setBoardLock,
}));

vi.mock('./studioStore', () => ({
  useStudioStore: () => ({ stageMode: false }),
  useStudioField: (key: string) => (key === 'stageMode' ? false : undefined),
  setDebriefMode: vi.fn(),
  setStageMode: vi.fn(),
  setStudioOverlay: vi.fn(),
}));

vi.mock('./sessionTimeline', () => ({ recordEvent: vi.fn() }));

const provider = vi.hoisted(() => ({
  present: true,
  settings: null as Record<string, unknown> | null,
  hydrated: true,
  loadError: false,
}));

vi.mock('./StudioSessionProvider', () => ({
  useHasStudioSessionProvider: () => provider.present,
  useStudioSessionData: () => ({ settings: provider.settings }),
  useStudioSessionMeta: () => ({ hydrated: provider.hydrated, loadError: provider.loadError }),
}));

vi.mock('./EndInterviewDialog', () => ({ EndInterviewDialog: () => null }));

vi.mock('./overlays', () => ({
  ConsolePopover: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));

vi.mock('@/platform/api/interviewApi', () => ({
  getInterviewSession: mocks.getInterviewSession,
  readInterviewSettingsMirror: mocks.readMirror,
  saveInterviewSettings: mocks.saveSettings,
}));

function makeCollab(overrides: Record<string, unknown> = {}) {
  return {
    isCollaborating: true,
    isHost: true,
    room: 'ROOM42',
    session: {
      kind: 'interview',
      sessionId: 'sess-1',
      interview: { hideHints: true, hideSolutions: true },
      interviewRuntime: { locked: false, hostFollow: false },
    },
    subDocs: {},
    setLocked: vi.fn(),
    setHostFollow: vi.fn(),
    leaveSession: vi.fn(),
    updateInterviewSettings: mocks.updateInterviewSettings,
    patchInterviewRuntime: mocks.patchRuntime,
    ...overrides,
  };
}

beforeEach(() => {
  mocks.collab = makeCollab();
  mocks.updateInterviewSettings.mockReset();
  mocks.copyText.mockReset().mockResolvedValue(true);
  mocks.getInterviewSession.mockReset().mockResolvedValue({
    ok: true,
    status: 200,
    data: { id: 'sess-1' },
  });
  mocks.readMirror.mockReset().mockReturnValue(null);
  mocks.saveSettings.mockReset().mockResolvedValue(true);
  mocks.patchRuntime.mockReset();
  mocks.setBoardLock.mockReset();
  localStorage.clear();
  provider.present = true;
  provider.settings = null;
  provider.hydrated = true;
  provider.loadError = false;
});

describe('effectiveCandidatePermissions', () => {
  it('matches protocol semantics when settings are undefined', () => {
    expect(effectiveCandidatePermissions(undefined)).toEqual({
      guestCanEditBoard: true,
      guestCanEditCode: true,
      guestCanMoveNodes: false,
      hideHints: true,
      hideSolutions: true,
    });
  });

  it('treats missing guest fields as the protocol defaults, not off', () => {
    const perms = effectiveCandidatePermissions({ hideHints: false, hideSolutions: true });
    expect(perms.guestCanEditBoard).toBe(true);
    expect(perms.guestCanEditCode).toBe(true);
    expect(perms.guestCanMoveNodes).toBe(false);
    expect(perms.hideHints).toBe(false);
  });

  it('respects explicit values, and reads the old board-edit-off setting as editable', () => {
    // Board-edit off made guests view-only; it reads as Comment now, whose
    // guests edit the whiteboard and shared notes (Lock is their freeze).
    expect(
      effectiveCandidatePermissions({
        hideHints: false,
        hideSolutions: false,
        guestCanEditBoard: false,
        guestCanEditCode: false,
        guestCanMoveNodes: true,
      }),
    ).toEqual({
      guestCanEditBoard: true,
      guestCanEditCode: false,
      guestCanMoveNodes: true,
      hideHints: false,
      hideSolutions: false,
    });
  });
});

describe('SessionActions permissions popover', () => {
  const openPopover = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Candidate permissions' }));
    return screen.getAllByRole('switch');
  };

  it('shows edit permissions as on by default, matching enforcement', () => {
    render(<SessionActions />);
    const [code, hints, solutions] = openPopover();
    expect(screen.getByRole('radio', { name: 'Edit' }).getAttribute('aria-checked')).toBe('true');
    expect(code?.getAttribute('aria-checked')).toBe('true');
    expect(hints?.getAttribute('aria-checked')).toBe('true');
    expect(solutions?.getAttribute('aria-checked')).toBe('true');
  });

  it('publishes and persists a toggled permission', () => {
    render(<SessionActions />);
    const [code] = openPopover();
    fireEvent.click(code!);
    expect(mocks.updateInterviewSettings).toHaveBeenCalledWith({ guestCanEditCode: false });
    expect(mocks.saveSettings).toHaveBeenCalledWith('sess-1', {
      guestCanEditBoard: true,
      guestCanEditCode: false,
      guestCanMoveNodes: false,
      hideHints: true,
      hideSolutions: true,
    });
  });

  it('offers Edit and Comment for the board, and points to Lock instead of View', () => {
    render(<SessionActions />);
    openPopover();
    const board = screen.getByRole('radiogroup', { name: 'Board' });
    expect(Array.from(board.querySelectorAll('[role="radio"]'), (r) => r.textContent)).toEqual([
      'Edit',
      'Comment',
    ]);
    expect(screen.getByText('To have guests only look, lock the board.')).toBeTruthy();
  });

  it('sets board access the way the Share panel does: published to the room', () => {
    render(<SessionActions />);
    openPopover();
    fireEvent.click(screen.getByRole('radio', { name: 'Comment' }));
    expect(mocks.patchRuntime).toHaveBeenCalled();
    const reduce = mocks.patchRuntime.mock.calls[0]![0] as (r: unknown) => {
      boardShare: { guestAccess: string };
    };
    expect(reduce({ locked: false, hostFollow: false }).boardShare.guestAccess).toBe('comment');
    expect(mocks.updateInterviewSettings).not.toHaveBeenCalled();
    expect(mocks.saveSettings).not.toHaveBeenCalled();
  });

  it('keeps the lock out of the access it shows: a locked board still reads its choice', () => {
    mocks.collab = makeCollab({
      session: {
        kind: 'interview',
        sessionId: 'sess-1',
        interview: { hideHints: true, hideSolutions: true },
        interviewRuntime: {
          locked: true,
          hostFollow: false,
          boardShare: {
            guestAccess: 'comment',
            presence: true,
            hideInterviewCards: true,
            hiddenTools: [],
          },
        },
      },
    });
    render(<SessionActions />);
    openPopover();
    expect(screen.getByRole('radio', { name: 'Comment' }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });
});

describe('SessionActions in a collab room', () => {
  it('keeps the room code, lock and follow; the interview controls stay out', () => {
    mocks.collab = makeCollab({
      session: { kind: 'collab', interviewRuntime: { locked: false, hostFollow: false } },
    });
    render(<SessionActions />);
    expect(screen.getByRole('button', { name: 'Copy invite link' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lock board' }));
    expect(mocks.setBoardLock).toHaveBeenCalledWith(mocks.collab, true);
    expect(screen.getByRole('button', { name: 'Follow me' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Candidate permissions' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'End interview' })).toBeNull();
  });
});

describe('SessionActions settings rehydrate', () => {
  const SAVED = {
    hideHints: false,
    hideSolutions: true,
    guestCanEditBoard: false,
    guestCanEditCode: true,
    guestCanMoveNodes: true,
  };

  it('applies the settings the session provider already read, without a second fetch', async () => {
    provider.settings = SAVED;
    render(<SessionActions />);
    await waitFor(() => expect(mocks.updateInterviewSettings).toHaveBeenCalledWith(SAVED));
    expect(mocks.getInterviewSession).not.toHaveBeenCalled();
  });

  it('waits for the provider read before deciding', async () => {
    provider.hydrated = false;
    const view = render(<SessionActions />);
    await Promise.resolve();
    expect(mocks.updateInterviewSettings).not.toHaveBeenCalled();

    provider.hydrated = true;
    provider.settings = SAVED;
    view.rerender(<SessionActions />);
    await waitFor(() => expect(mocks.updateInterviewSettings).toHaveBeenCalledWith(SAVED));
    expect(mocks.updateInterviewSettings).toHaveBeenCalledTimes(1);
  });

  it('falls back to the local mirror when the read failed', async () => {
    provider.hydrated = false;
    provider.loadError = true;
    mocks.readMirror.mockReturnValue(SAVED);
    render(<SessionActions />);
    await waitFor(() => expect(mocks.updateInterviewSettings).toHaveBeenCalledWith(SAVED));
    expect(mocks.readMirror).toHaveBeenCalledWith('sess-1');
    expect(mocks.getInterviewSession).not.toHaveBeenCalled();
  });

  it('fetches for itself only when mounted outside the provider (the HUD)', async () => {
    provider.present = false;
    mocks.getInterviewSession.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 'sess-1', settings: SAVED },
    });
    render(<SessionActions />);
    await waitFor(() => expect(mocks.updateInterviewSettings).toHaveBeenCalledWith(SAVED));
  });

  it('falls back to the local mirror when the backend is unavailable outside the provider', async () => {
    provider.present = false;
    mocks.getInterviewSession.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    mocks.readMirror.mockReturnValue(SAVED);
    render(<SessionActions />);
    await waitFor(() => expect(mocks.updateInterviewSettings).toHaveBeenCalledWith(SAVED));
    expect(mocks.readMirror).toHaveBeenCalledWith('sess-1');
  });

  it('does nothing when no settings were saved', async () => {
    render(<SessionActions />);
    await Promise.resolve();
    expect(mocks.readMirror).toHaveBeenCalledWith('sess-1');
    expect(mocks.updateInterviewSettings).not.toHaveBeenCalled();
  });

  it('never rehydrates for guests', async () => {
    mocks.collab = makeCollab({ isHost: false });
    render(<SessionActions />);
    await Promise.resolve();
    expect(mocks.readMirror).not.toHaveBeenCalled();
    expect(mocks.updateInterviewSettings).not.toHaveBeenCalled();
  });
});

describe('SessionActions invite copy', () => {
  it('confirms a successful copy', async () => {
    render(<SessionActions />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy invite link' }));
    await waitFor(() => expect(screen.getByText('Copied')).toBeTruthy());
  });

  it('surfaces a failed copy instead of staying silent', async () => {
    mocks.copyText.mockResolvedValue(false);
    render(<SessionActions />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy invite link' }));
    await waitFor(() => expect(screen.getByText('Copy failed')).toBeTruthy());
    expect(screen.getByText('ROOM42')).toBeTruthy();
  });
});

describe('SessionActions for a guest', () => {
  it('says the board is locked, not that the guest is view-only', () => {
    mocks.collab = makeCollab({
      isHost: false,
      session: { kind: 'collab', interviewRuntime: { locked: true, hostFollow: false } },
    });
    render(<SessionActions />);
    expect(screen.getByText('Board locked')).toBeTruthy();
    expect(screen.queryByText('View only')).toBeNull();
  });
});
