/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  auth: null as null | { loading: boolean; isAnonymous: boolean },
  /** The cookie hint of a returning host, read while `/api/auth/me` is in flight. */
  signedInHint: false,
  openAuthDialog: vi.fn(),
  startSession: vi.fn(),
  startInterviewSession: vi.fn(),
  joinSession: vi.fn(),
  enterCanvas: vi.fn(),
  /** What the relay left the room in; the default is no room at all. */
  room: null as null | { room: string; status: string; error: string | null },
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/store/auth/signedInHint', () => ({
  canSpeculateSignedInSession: (auth: { loading: boolean }) =>
    auth.loading === true && mocks.signedInHint,
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => mocks.openAuthDialog(...args),
}));
vi.mock('@/surfaces/collaboration/board', () => ({ useBoard: () => ({ setNodes: vi.fn() }) }));
vi.mock('qrcode.react', () => ({ QRCodeSVG: () => null }));
vi.mock('@/platform/clipboard', () => ({ writeClipboardText: vi.fn() }));
vi.mock('@/content/catalogStore', () => ({
  getLiveCatalog: () => ({}),
  useCatalogItem: () => ({ pluginId: 'two-sum', title: 'Two Sum' }),
}));
vi.mock('@/store/workspace', () => {
  const workspace = {
    activeItemId: 'two-sum',
    mode: 'learn',
    enterCanvas: mocks.enterCanvas,
    theme: 'light',
    palette: 'default',
    themePreset: 'default',
  };
  return {
    useWorkspaceNavigation: () => workspace,
    useWorkspaceAppearance: () => workspace,
    useWorkspaceDir: () => 'ltr',
  };
});
vi.mock('./CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    startSession: mocks.startSession,
    startInterviewSession: mocks.startInterviewSession,
    joinSession: mocks.joinSession,
    leaveSession: vi.fn(),
    retry: vi.fn(),
    room: mocks.room?.room ?? null,
    self: null,
    players: [],
    spectators: [],
    session: { kind: 'solo', guestToken: null, activeProblemId: null },
    status: mocks.room?.status ?? 'closed',
    error: mocks.room?.error ?? null,
    seatReplaced: false,
    signInRefused: mocks.room?.error === 'Sign in to join this room.',
  }),
  useCanvasPresence: () => ({ peers: [], followId: null, setFollowId: vi.fn() }),
}));

import { SIGN_IN_REQUIRED_ERROR } from '@/surfaces/collaboration/realtime';
import { COLLAB_SESSION_WIDGET } from './CollabSessionWidget';

const Body = COLLAB_SESSION_WIDGET.Body;

describe('CollabSessionWidget without an account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { loading: false, isAnonymous: true };
    mocks.signedInHint = false;
    mocks.room = null;
  });

  it('replaces every go-live control with one sign-in control and keeps the board local', () => {
    render(<Body />);

    expect(screen.queryByRole('button', { name: 'Start collaborating' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start interview' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start interview board' })).toBeNull();
    expect(
      screen.getByText('Sign in free to go live — your board stays on this device.'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sign in free to go live' }));
    expect(mocks.openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'collab-go-live' });
    expect(mocks.startSession).not.toHaveBeenCalled();
    expect(mocks.startInterviewSession).not.toHaveBeenCalled();
  });

  it('points at the invite link instead of a bare join code', () => {
    render(<Body />);

    // A candidate joins through the tokened invite link (GuestNameGate); a bare
    // code can only land on a freeform room whose collab token is refused.
    expect(screen.queryByLabelText('Join code')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull();
    expect(screen.getByText('Have an invite link? Open it to join.')).toBeTruthy();
    expect(mocks.joinSession).not.toHaveBeenCalled();
  });

  it('keeps the host controls for a signed-in account', () => {
    mocks.auth = { loading: false, isAnonymous: false };
    render(<Body />);

    expect(screen.queryByRole('button', { name: 'Sign in free to go live' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start collaborating' }));
    expect(mocks.startSession).toHaveBeenCalledOnce();
    expect(mocks.openAuthDialog).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Join code')).toBeTruthy();
  });

  it('lets a hinted returning host through while identity is still loading', () => {
    mocks.auth = { loading: true, isAnonymous: true };
    mocks.signedInHint = true;
    render(<Body />);
    expect(screen.getByRole('button', { name: 'Start collaborating' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in free to go live' })).toBeNull();
  });

  it('offers sign-in, not Reconnect, when the relay refuses a board to a joiner without an account', () => {
    mocks.room = { room: 'ABCDEFGHJKLM', status: 'error', error: SIGN_IN_REQUIRED_ERROR };
    render(<Body />);

    expect(screen.getByText(SIGN_IN_REQUIRED_ERROR)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reconnect' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(mocks.openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'collab-go-live' });
  });

  it('gates a cold visitor with no sign-in hint while identity is still loading', () => {
    mocks.auth = { loading: true, isAnonymous: true };
    mocks.signedInHint = false;
    render(<Body />);
    expect(screen.getByRole('button', { name: 'Sign in free to go live' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start collaborating' })).toBeNull();
  });

  // The field used to cut the raw text at 12 characters before the code was
  // cleaned, so a pasted code with a leading space or separators lost its tail
  // and joined (or opened) a different room.
  it('joins a pasted code whole, whatever spacing or separators it carries', () => {
    mocks.auth = { loading: false, isAnonymous: false };
    render(<Body />);
    const field = screen.getByLabelText('Join code') as HTMLInputElement;
    fireEvent.change(field, { target: { value: ' abcd-efgh-jklm ' } });
    expect(field.value).toBe('ABCDEFGHJKLM');
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(mocks.joinSession).toHaveBeenCalledWith('ABCDEFGHJKLM');
  });
});
