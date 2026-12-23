/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { StudyBoardLaunchBridge } from './StudyBoardLaunchBridge';
import { clearStudyBoardRequest, requestStudyBoard } from './studyBoardHandoff';

const state = vi.hoisted(() => ({
  transportEnabled: true,
  startSession: vi.fn(),
  clearDebrief: vi.fn(),
  exitPractice: vi.fn(),
  auth: null as null | { loading: boolean; isAnonymous: boolean },
  openAuthDialog: vi.fn(),
  openUpgrade: vi.fn(),
  effectivePlanId: 'free' as 'free' | 'pro',
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ startInterviewSession: state.startSession }),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => state.auth }));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => state.openAuthDialog(...args),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ effectivePlanId: state.effectivePlanId }),
}));
vi.mock('@/store/billing/premiumUpgradeContext', () => ({
  useOptionalPremiumUpgrade: () => ({ open: state.openUpgrade }),
}));
vi.mock('@/surfaces/collaboration/collab/yjs/yjsConfig', () => ({
  isYjsTransportEnabled: () => state.transportEnabled,
}));
vi.mock('@/store/interview/debriefSession', () => ({ clearDebriefSession: state.clearDebrief }));
vi.mock('../console/studioStore', () => ({ exitPractice: state.exitPractice }));

let runtime: AppRuntime;
const wrap = (ui: React.ReactElement) => <RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>;

beforeEach(() => {
  runtime = createTestRuntime();
  vi.clearAllMocks();
  clearStudyBoardRequest(runtime);
  state.transportEnabled = true;
  state.auth = null;
  state.effectivePlanId = 'free';
  state.startSession.mockResolvedValue({ sessionId: 'study-1' });
});

describe('study board launch', () => {
  it('offers sign-in to an anonymous host instead of creating a session', async () => {
    state.auth = { loading: false, isAnonymous: true };
    requestStudyBoard('Graph study group', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    await screen.findByText('A study board is saved to your account so classmates can join it.');
    expect(state.startSession).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Sign in to create a study board/ }));
    expect(state.openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'collab-go-live' });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Graph study group')).toBeNull();
  });

  it('opens a board requested after the bridge is already mounted', async () => {
    render(wrap(<StudyBoardLaunchBridge />));
    expect(state.startSession).not.toHaveBeenCalled();

    requestStudyBoard('Trees study group', runtime);

    await waitFor(() => expect(state.startSession).toHaveBeenCalledOnce());
    expect(state.startSession).toHaveBeenCalledWith('', undefined, undefined, {
      purpose: 'study',
      title: 'Trees study group',
    });
  });

  it('offers Dismiss instead of a retry that would fail identically', async () => {
    state.transportEnabled = false;
    requestStudyBoard('Graph study group', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    await screen.findByText('Live collaboration is unavailable in this environment.');
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Graph study group')).toBeNull();
  });

  it('opens the requested title as a study session and clears the handoff', async () => {
    requestStudyBoard('  Graph study group  ', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    await waitFor(() => expect(state.startSession).toHaveBeenCalledOnce());
    expect(state.startSession).toHaveBeenCalledWith('', undefined, undefined, {
      purpose: 'study',
      title: 'Graph study group',
    });
    expect(state.clearDebrief).toHaveBeenCalledOnce();
    expect(state.exitPractice).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByText('Graph study group')).toBeNull());
  });

  it('keeps a failed launch available for retry', async () => {
    state.startSession.mockRejectedValueOnce(new Error('offline'));
    requestStudyBoard('Dynamic programming', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    const retry = await screen.findByRole('button', { name: /Try again/ });
    expect(screen.getByText('Dynamic programming')).toBeDefined();
    fireEvent.click(retry);
    await waitFor(() => expect(state.startSession).toHaveBeenCalledTimes(2));
    expect(state.startSession).toHaveBeenLastCalledWith('', undefined, undefined, {
      purpose: 'study',
      title: 'Dynamic programming',
    });
    await waitFor(() => expect(screen.queryByText('Dynamic programming')).toBeNull());
  });

  it('never traps the page behind a failed launch: Dismiss and Escape close the card', async () => {
    state.startSession.mockRejectedValueOnce(new Error('offline'));
    requestStudyBoard('Dynamic programming', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    await screen.findByRole('button', { name: /Try again/ });
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByText('Dynamic programming')).toBeNull();
  });

  it('offers Upgrade instead of retry when the board allowance refused a Free user launch', async () => {
    const limit = Object.assign(new Error('You have reached your board limit.'), {
      name: 'InterviewBoardLimitError',
    });
    state.startSession.mockRejectedValueOnce(limit);
    requestStudyBoard('Dynamic programming', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    await screen.findByText('You have reached your board limit.');
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
    expect(state.openUpgrade).toHaveBeenCalledWith({
      source: 'study-board-launch-limit',
      planId: 'pro',
      title: 'Upgrade to Pro for more boards',
      lede: 'You have reached your board limit.',
    });
    const upgradeBtn = screen.getByRole('button', { name: 'Upgrade to Pro' });
    fireEvent.click(upgradeBtn);
    expect(state.openUpgrade).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Dynamic programming')).toBeNull();
  });

  it('offers neither retry nor upgrade when a Pro user hits the standing board cap', async () => {
    state.effectivePlanId = 'pro';
    const limit = Object.assign(new Error('You have reached your board limit.'), {
      name: 'InterviewBoardLimitError',
    });
    state.startSession.mockRejectedValueOnce(limit);
    requestStudyBoard('Dynamic programming', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    await screen.findByText('You have reached your board limit.');
    expect(screen.queryByRole('button', { name: /Try again/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Upgrade/ })).toBeNull();
    expect(state.openUpgrade).not.toHaveBeenCalled();
  });

  it('explains when live collaboration is unavailable before creating a room', async () => {
    state.transportEnabled = false;
    requestStudyBoard('Graph study group', runtime);
    render(wrap(<StudyBoardLaunchBridge />));

    expect(
      await screen.findByText('Live collaboration is unavailable in this environment.'),
    ).toBeDefined();
    expect(state.startSession).not.toHaveBeenCalled();
  });
});
