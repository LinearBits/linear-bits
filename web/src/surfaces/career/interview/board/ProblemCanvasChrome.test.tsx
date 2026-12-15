/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const collab = vi.hoisted(() => ({
  isCollaborating: false,
  isHost: true,
  session: { sessionId: 'sess-1' as string | undefined },
  players: [] as { id: string }[],
  self: { id: 'me', name: 'Me' },
  startInterviewSession: vi.fn(),
  leaveSession: vi.fn(),
}));
const upgrade = vi.hoisted(() => ({
  open: vi.fn(),
}));

vi.mock('@/content/catalogStore', () => ({
  useCatalogItem: () => ({ id: 'two-sum', title: 'Two Sum', difficulty: 'easy' }),
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => collab,
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => upgrade,
}));
vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => ({ synced: true, status: 'connected' }),
}));
vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', () => ({
  isYjsTransportEnabled: () => true,
}));
vi.mock('@/hooks/anonymousHost', () => ({
  openGoLiveSignIn: vi.fn(),
  useIsAnonymousHost: () => false,
}));
vi.mock('../interviewControls', () => ({
  copyTextToClipboard: vi.fn(async () => true),
  endInterview: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => 'https://x/invite',
}));
vi.mock('../toolkit/useToolkitSession', () => ({ setToolkitGoLiveOverride: () => () => {} }));
vi.mock('./CanvasToolsMenu', () => ({ CanvasToolsMenu: () => null }));
vi.mock('../console/AdmissionRoster', () => ({
  AdmissionRoster: () => <span data-testid="admission-control" />,
}));

import { copyTextToClipboard, endInterview } from '../interviewControls';
import { ProblemCanvasChrome } from './ProblemCanvasChrome';
import type { ProblemCanvasSync } from './useProblemCanvasSync';

function setup(
  onReset = vi.fn(),
  sync: ProblemCanvasSync = { status: 'saved', signIn: null, ready: true },
) {
  render(
    <ProblemCanvasChrome
      itemId="two-sum"
      sync={sync}
      onReset={onReset}
      onUndoReset={null}
      joining={false}
      boardView="ideas"
      onBoardViewChange={vi.fn()}
    >
      <div />
    </ProblemCanvasChrome>,
  );
  return { onReset };
}

afterEach(() => {
  cleanup();
  collab.isCollaborating = false;
  collab.isHost = true;
  collab.session.sessionId = 'sess-1';
  upgrade.open.mockReset();
});

describe('ProblemCanvasChrome', () => {
  it('invites guests to sign in for free sync', () => {
    const signIn = vi.fn();
    setup(vi.fn(), { status: 'device', signIn, ready: true });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in for free sync' }));
    expect(signIn).toHaveBeenCalledOnce();
  });

  it('names the bar buttons whose text the phone layout hides', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Study together' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset canvas' })).toBeTruthy();
  });

  it('closes the reset question with one consumed Escape and returns focus to Reset', () => {
    const { onReset } = setup();
    const reset = screen.getByRole('button', { name: 'Reset canvas' });
    fireEvent.click(reset);
    expect(screen.getByRole('dialog', { name: 'Reset the study canvas' })).toBeTruthy();

    // A later window listener (full window's Esc) must see the key as handled.
    let seenByLaterListener: boolean | null = null;
    const later = (event: KeyboardEvent) => {
      seenByLaterListener = event.defaultPrevented;
    };
    window.addEventListener('keydown', later);
    fireEvent.keyDown(window, { key: 'Escape' });
    window.removeEventListener('keydown', later);

    expect(screen.queryByRole('dialog', { name: 'Reset the study canvas' })).toBeNull();
    expect(seenByLaterListener).not.toBe(false);
    expect(document.activeElement).toBe(reset);
    expect(onReset).not.toHaveBeenCalled();
  });

  it('moves focus into the reset question, on the safe answer, and describes it', () => {
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Reset canvas' }));
    const dialog = screen.getByRole('dialog', { name: 'Reset the study canvas' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep it' }));
    const described = document.getElementById(dialog.getAttribute('aria-describedby')!);
    expect(described?.textContent).toMatch(/Start this canvas over\?/);
  });

  it('asks before ending the live session for everyone', async () => {
    collab.isCollaborating = true;
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    expect(endInterview).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'End the live session' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'End for everyone' }));
    await waitFor(() => expect(endInterview).toHaveBeenCalledTimes(1));
  });

  it('says when the invite link could not be copied and shows it to copy by hand', async () => {
    vi.mocked(copyTextToClipboard).mockResolvedValueOnce(false);
    collab.isCollaborating = true;
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Copy invite link' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not copy. Select the link: https://x/invite',
    );
    expect(screen.getByRole('button', { name: 'Copy invite link' })).toBeTruthy();
  });

  it('names the live controls for the host', () => {
    collab.isCollaborating = true;
    setup();
    expect(screen.getByRole('button', { name: 'Copy invite link' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'End session' })).toBeTruthy();
  });

  it('shows join requests on the live study canvas, where the room roster is not mounted', () => {
    collab.isCollaborating = true;
    setup();
    expect(screen.getByTestId('admission-control')).toBeTruthy();
  });

  it('hides join requests before the room is live and for a guest', () => {
    setup();
    expect(screen.queryByTestId('admission-control')).toBeNull();

    cleanup();
    collab.isCollaborating = true;
    collab.isHost = false;
    setup();
    expect(screen.queryByTestId('admission-control')).toBeNull();
  });

  it('prompts to upgrade when starting a study session hits the board allowance limit', async () => {
    const limit = Object.assign(new Error('You have reached your board limit.'), {
      name: 'InterviewBoardLimitError',
    });
    collab.startInterviewSession.mockRejectedValueOnce(limit);
    setup();

    fireEvent.click(screen.getByRole('button', { name: 'Study together' }));
    await waitFor(() =>
      expect(upgrade.open).toHaveBeenCalledWith({
        source: 'problem-canvas-board-limit',
        planId: 'pro',
        title: 'Upgrade to Pro for more boards',
        lede: 'You have reached your board limit.',
      }),
    );
    expect(await screen.findByText('You have reached your board limit.')).toBeTruthy();
  });
});
