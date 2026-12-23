/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { CanvasInterviewControls } from '@/store/workspace';

const mocks = vi.hoisted(() => ({
  auth: null as null | { loading: boolean; isAnonymous: boolean },
  signedInHint: false,
  openAuthDialog: vi.fn(),
  setCanvasInterview: vi.fn(),
  enterCanvas: vi.fn(),
  startInterviewSession: vi.fn(),
  setStudioLaunchConfig: vi.fn(),
  exitPractice: vi.fn(),
  clearDebriefSession: vi.fn(),
  setStudioOverlay: vi.fn(),
  endInterviewToDebrief: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => mocks.auth }));
vi.mock('@/store/auth/signedInHint', () => ({
  canSpeculateSignedInSession: (auth: { loading: boolean }) =>
    auth.loading === true && mocks.signedInHint,
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => mocks.openAuthDialog(...args),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => ({ setCanvasInterview: mocks.setCanvasInterview }),
  useWorkspaceNavigation: () => ({ enterCanvas: mocks.enterCanvas }),
}));
vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({
    session: { kind: 'solo', interviewRuntime: null },
    isHost: false,
    isCollaborating: false,
    startInterviewSession: mocks.startInterviewSession,
    startTimer: vi.fn(),
    pauseTimer: vi.fn(),
    resumeTimer: vi.fn(),
    resetTimer: vi.fn(),
    setLocked: vi.fn(),
    setHostFollow: vi.fn(),
  }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => null,
}));
vi.mock('./console/studioStore', () => ({
  useStudioField: () => false,
  exitPractice: mocks.exitPractice,
  setStageMode: vi.fn(),
  setStudioLaunchConfig: mocks.setStudioLaunchConfig,
  setStudioOverlay: mocks.setStudioOverlay,
}));
vi.mock('./console/sessionTimeline', () => ({
  useTimelineRecording: () => false,
  getRecording: () => false,
  startRecording: vi.fn(),
  stopRecording: vi.fn(),
  recordEvent: vi.fn(),
}));
vi.mock('./console/endInterviewFlow', () => ({
  endInterviewToDebrief: mocks.endInterviewToDebrief,
}));
vi.mock('@/store/interview/debriefSession', () => ({
  clearDebriefSession: mocks.clearDebriefSession,
}));
vi.mock('./console/DebriefSummaryBar', () => ({ DebriefSummaryBar: () => null }));
vi.mock('./interviewControls', () => ({
  copyTextToClipboard: vi.fn(),
  setInterviewBoardLock: vi.fn(),
  toggleSessionTimer: vi.fn(),
}));

import { InterviewControlsBridge } from './InterviewControlsBridge';

function registeredControls(): CanvasInterviewControls {
  const calls = mocks.setCanvasInterview.mock.calls.filter(([value]) => value !== null);
  const controls = calls.at(-1)?.[0] as CanvasInterviewControls | undefined;
  if (!controls) throw new Error('no interview controls registered');
  return controls;
}

describe('InterviewControlsBridge start without an account', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { loading: false, isAnonymous: true };
    mocks.signedInHint = false;
    mocks.startInterviewSession.mockResolvedValue('ABCDEFGHJKLM');
  });

  it('opens sign-in and never enters the canvas or starts a session', async () => {
    render(<InterviewControlsBridge />);

    await registeredControls().start({ autoRecord: true } as never);

    expect(mocks.openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'collab-go-live' });
    expect(mocks.startInterviewSession).not.toHaveBeenCalled();
    expect(mocks.enterCanvas).not.toHaveBeenCalled();
    expect(mocks.setStudioLaunchConfig).not.toHaveBeenCalled();
    expect(mocks.exitPractice).not.toHaveBeenCalled();
    expect(mocks.clearDebriefSession).not.toHaveBeenCalled();
  });

  it('gates a cold visitor while identity is still loading', async () => {
    mocks.auth = { loading: true, isAnonymous: true };
    render(<InterviewControlsBridge />);

    await registeredControls().start();

    expect(mocks.openAuthDialog).toHaveBeenCalledTimes(1);
    expect(mocks.startInterviewSession).not.toHaveBeenCalled();
    expect(mocks.enterCanvas).not.toHaveBeenCalled();
  });

  it('starts the room for a signed-in host', async () => {
    mocks.auth = { loading: false, isAnonymous: false };
    render(<InterviewControlsBridge />);

    await registeredControls().start();

    expect(mocks.openAuthDialog).not.toHaveBeenCalled();
    expect(mocks.enterCanvas).toHaveBeenCalledTimes(1);
    expect(mocks.startInterviewSession).toHaveBeenCalledWith('', undefined, undefined);
  });

  it('runs one launch at a time and allows another once it settles', async () => {
    mocks.auth = { loading: false, isAnonymous: false };
    let resolveRoom: (room: string | null) => void = () => undefined;
    mocks.startInterviewSession.mockImplementationOnce(
      () =>
        new Promise<string | null>((resolve) => {
          resolveRoom = resolve;
        }),
    );
    render(<InterviewControlsBridge />);
    const controls = registeredControls();

    const first = controls.start();
    await controls.start();
    expect(mocks.startInterviewSession).toHaveBeenCalledTimes(1);

    resolveRoom(null);
    await expect(first).rejects.toThrow('Unable to start interview room');

    await controls.start();
    expect(mocks.startInterviewSession).toHaveBeenCalledTimes(2);
  });
});

describe('InterviewControlsBridge end', () => {
  it('routes the palette End through the confirm dialog instead of ending at once', () => {
    vi.clearAllMocks();
    render(<InterviewControlsBridge />);
    registeredControls().end();
    expect(mocks.setStudioOverlay).toHaveBeenCalledWith('end', expect.anything());
    expect(mocks.endInterviewToDebrief).not.toHaveBeenCalled();
  });
});
