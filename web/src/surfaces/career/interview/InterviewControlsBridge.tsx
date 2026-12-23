import { useEffect, useMemo, useRef } from 'react';
import {
  useWorkspaceChrome,
  useWorkspaceNavigation,
  type CanvasInterviewControls,
} from '@/store/workspace';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { openGoLiveSignIn, useIsAnonymousHost } from '@/hooks/anonymousHost';
import { useInterviewInviteUrl } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';
import {
  copyTextToClipboard,
  setInterviewBoardLock,
  toggleSessionTimer,
} from './interviewControls';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  getRecording,
  startRecording,
  stopRecording,
  useTimelineRecording,
  recordEvent,
} from './console/sessionTimeline';
import {
  exitPractice,
  setStageMode,
  setStudioLaunchConfig,
  setStudioOverlay,
  useStudioField,
} from './console/studioStore';
import { clearDebriefSession } from '@/store/interview/debriefSession';
import { DebriefSummaryBar } from './console/DebriefSummaryBar';

/**
 * Publishes the interview Studio contract into the workspace store so global
 * chrome (command palette, toolbar) can drive the session, and mounts the
 * debrief workspace strip once a session ends.
 */
export function InterviewControlsBridge() {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const { setCanvasInterview } = useWorkspaceChrome();
  const { enterCanvas } = useWorkspaceNavigation();
  const inviteUrl = useInterviewInviteUrl();
  const studio = { stageMode: useStudioField('stageMode') };
  const recording = useTimelineRecording();
  const anonymousHost = useIsAnonymousHost();
  // One launch at a time across every launcher: the prep panel only guards its
  // own button, so the palette's Start during a pending launch opened a second
  // room (and spent a second board from the host's allowance).
  const startingRef = useRef(false);
  const {
    session,
    isHost,
    isCollaborating,
    startInterviewSession,
    startTimer,
    pauseTimer,
    resumeTimer,
    resetTimer,
    setLocked,
    setHostFollow,
  } = collab;

  const hasSession = session.kind === 'interview';
  const sessionActive = hasSession && isCollaborating;
  const timerRunning = !!session.interviewRuntime?.timer.running;
  const locked = !!session.interviewRuntime?.locked;
  const following = !!session.interviewRuntime?.hostFollow;

  const controls = useMemo<CanvasInterviewControls>(
    () => ({
      hasSession,
      isHost,
      sessionActive,
      timerRunning,
      locked,
      following,
      recording,
      stageMode: studio.stageMode,
      start: async (config) => {
        if (sessionActive || startingRef.current) return;
        // Every launcher (prep panel, console bar, command palette) lands here:
        // an anonymous host gets the sign-in prompt, not a room that 401s.
        if (anonymousHost) {
          openGoLiveSignIn();
          return;
        }
        // A fresh launch supersedes any lingering debrief OR practice run —
        // a stale practiceMode would overlay the PracticeHud on the live room.
        startingRef.current = true;
        try {
          clearDebriefSession(runtime);
          exitPractice(runtime);
          setStudioLaunchConfig(config ?? null, runtime);
          enterCanvas();
          const room = await startInterviewSession('', undefined, config);
          if (!room) throw new Error('Unable to start interview room');
          if (config?.autoRecord) startRecording(runtime);
        } finally {
          startingRef.current = false;
        }
      },
      copyInvite: async () => {
        // Only offered with a live session; a call that races its end has nothing to copy.
        if (!inviteUrl) return;
        await copyTextToClipboard(inviteUrl);
      },
      toggleTimer: () => {
        toggleSessionTimer(session, { startTimer, pauseTimer, resumeTimer });
      },
      resetTimer,
      toggleLock: () => {
        setInterviewBoardLock({ session, setLocked }, !locked);
        recordEvent('session', locked ? 'Board unlocked' : 'Board locked', undefined, runtime);
      },
      toggleFollow: () => {
        setHostFollow(!following);
        recordEvent('session', following ? 'Follow stopped' : 'Follow me on', undefined, runtime);
      },
      toggleRecord: () => {
        if (getRecording(runtime)) stopRecording(runtime);
        else startRecording(runtime);
      },
      toggleStage: () => {
        setStageMode(!studio.stageMode, runtime);
        recordEvent('layout', studio.stageMode ? 'Stage off' : 'Stage mode', undefined, runtime);
      },
      // The palette ends through the same confirm dialog as the console button,
      // which also surfaces a failed end instead of dropping it.
      end: () => setStudioOverlay('end', runtime),
    }),
    [
      hasSession,
      isHost,
      runtime,
      sessionActive,
      timerRunning,
      locked,
      following,
      recording,
      studio.stageMode,
      anonymousHost,
      session,
      inviteUrl,
      enterCanvas,
      startInterviewSession,
      startTimer,
      pauseTimer,
      resumeTimer,
      resetTimer,
      setLocked,
      setHostFollow,
    ],
  );

  useEffect(() => {
    setCanvasInterview(controls);
    return () => setCanvasInterview(null);
  }, [controls, setCanvasInterview]);

  return <DebriefSummaryBar />;
}
