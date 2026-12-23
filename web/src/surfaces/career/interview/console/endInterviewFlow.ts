/**
 * The single end-of-interview path. EndInterviewDialog, SessionActions, and
 * the command-palette bridge all route through here so the three paths cannot
 * drift (one used to drop the final code snapshot): close the durable session,
 * then stamp the end beat, stop a live take, and switch to debrief.
 */
import type { SessionMeta } from '@/lib/session';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { endInterview, type EndInterviewResult } from '../interviewControls';
import { getRecorderState, stopAudioRecording } from './recording/audioRecorder';
import { recordEvent } from './sessionTimeline';
import { setDebriefMode } from './studioStore';
import { retainDebriefSession } from '@/store/interview/debriefSession';

export interface EndInterviewCollab {
  session: SessionMeta;
  subDocs: Record<string, { kind: string; payload?: unknown }>;
  setLocked: (locked: boolean) => void;
  publishInterviewEnded?: () => boolean;
  leaveSession: () => void;
}

export async function endInterviewToDebrief(
  collab: EndInterviewCollab,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<EndInterviewResult> {
  const codeDoc = Object.values(collab.subDocs).find((d) => d.kind === 'collab-code');
  const result = await endInterview({
    session: collab.session,
    setLocked: collab.setLocked,
    ...(collab.publishInterviewEnded
      ? { publishInterviewEnded: collab.publishInterviewEnded }
      : {}),
    leaveSession: collab.leaveSession,
    codeSnapshot: codeDoc?.payload ?? undefined,
    ...{ runtime },
  });
  if (!result.ok) return result;

  // Beat after a successful end — stopping the take also stops the beat timeline,
  // and a stopped timeline drops events.
  recordEvent('session', 'Interview ended', undefined, runtime);
  const rec = getRecorderState(runtime);
  if (rec.status === 'recording' || rec.status === 'paused') stopAudioRecording(runtime);
  if (collab.session.sessionId) retainDebriefSession(collab.session.sessionId, runtime);
  setDebriefMode(true, runtime);
  return result;
}
