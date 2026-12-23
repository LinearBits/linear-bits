/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  auth: null as null | { loading: boolean; isAnonymous: boolean },
  signedInHint: false,
  openAuthDialog: vi.fn(),
  openUpgrade: vi.fn(),
  canvasStart: vi.fn(),
  resetPrepDraft: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: mocks.openUpgrade }),
}));
vi.mock('@/store/auth/signedInHint', () => ({
  canSpeculateSignedInSession: (auth: { loading: boolean }) =>
    auth.loading === true && mocks.signedInHint,
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => mocks.openAuthDialog(...args),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceCanvasInterview: () => ({ start: mocks.canvasStart }),
}));
vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/store/interview/prepDraftStore', () => ({
  usePrepDraft: () => ({
    autoRecord: false,
    settings: { guestCanEditCode: true },
  }),
  usePrepConfig: () => ({
    title: 'Two Sum screen',
    durationMinutes: 45,
    questions: [],
    rubric: [],
  }),
  getPrepConfig: () => ({ title: 'Two Sum screen' }),
  resetPrepDraft: (...args: unknown[]) => mocks.resetPrepDraft(...args),
  computePrepReadiness: () => [
    { id: 'problem', label: 'Problem selected', done: true, panelKind: 'brief', detail: 'Two Sum' },
  ],
}));
vi.mock('../../consoleConfig', () => ({ useFeatureEnabled: () => false }));
vi.mock('../../studioStore', () => ({ startPractice: vi.fn() }));
vi.mock('@/shell/studioPrimitives', () => ({
  StudioMetaLabel: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock('./PrepDefaultsPanel', () => ({
  RoomAccessFields: () => null,
  prepDefaultsSafe: () => true,
}));

import { PrepLaunchBody } from './PrepLaunchPanel';

describe('PrepLaunchBody start without an account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { loading: false, isAnonymous: true };
    mocks.signedInHint = false;
    mocks.canvasStart.mockResolvedValue(undefined);
  });

  it('labels Start as a sign-in control and opens the dialog instead of a room', () => {
    render(<PrepLaunchBody />);

    const start = screen.getByTestId('prep-launch-start');
    expect(start.textContent).toContain('Sign in free to go live');
    expect(
      screen.getByText('Sign in free to go live — your board stays on this device.'),
    ).toBeTruthy();

    fireEvent.click(start);
    expect(mocks.openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'collab-go-live' });
    expect(mocks.canvasStart).not.toHaveBeenCalled();
  });

  it('gates a cold visitor while identity is still loading', () => {
    mocks.auth = { loading: true, isAnonymous: true };
    render(<PrepLaunchBody />);

    fireEvent.click(screen.getByTestId('prep-launch-start'));
    expect(mocks.openAuthDialog).toHaveBeenCalledTimes(1);
    expect(mocks.canvasStart).not.toHaveBeenCalled();
  });

  it('starts the live room for a signed-in host', () => {
    mocks.auth = { loading: false, isAnonymous: false };
    render(<PrepLaunchBody />);

    const start = screen.getByTestId('prep-launch-start');
    expect(start.textContent).toContain('Start live room');
    fireEvent.click(start);
    expect(mocks.canvasStart).toHaveBeenCalledTimes(1);
    expect(mocks.openAuthDialog).not.toHaveBeenCalled();
  });

  it('prompts to upgrade when starting the live room hits the board allowance limit', async () => {
    mocks.auth = { loading: false, isAnonymous: false };
    const limit = Object.assign(new Error('You have reached your board limit.'), {
      name: 'InterviewBoardLimitError',
    });
    mocks.canvasStart.mockRejectedValueOnce(limit);
    render(<PrepLaunchBody />);

    fireEvent.click(screen.getByTestId('prep-launch-start'));
    await waitFor(() =>
      expect(mocks.openUpgrade).toHaveBeenCalledWith({
        source: 'prep-launch-board-limit',
        planId: 'pro',
        title: 'Upgrade to Pro for more boards',
        lede: 'You have reached your board limit.',
      }),
    );
    expect(await screen.findByText('You have reached your board limit.')).toBeTruthy();
  });
});

describe('PrepLaunchBody reset', () => {
  it('asks before wiping the prep, and keeps the linked draft board', () => {
    mocks.auth = { loading: false, isAnonymous: false };
    render(<PrepLaunchBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset every prep field to its default' }));
    expect(mocks.resetPrepDraft).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Confirm reset/ }));
    expect(mocks.resetPrepDraft).toHaveBeenCalledWith({ keepBoard: true }, expect.anything());
  });
});
