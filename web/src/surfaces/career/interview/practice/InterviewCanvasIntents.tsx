/**
 * Board-side handler for interview intents queued from other pages.
 *
 * "My interviews" cannot reconnect a room itself — the collab contexts live
 * only inside the interview page — so it queues the request and navigates
 * here. This component consumes it on mount, and again if a later search asks
 * for a session while the page is already open, and runs the full resume flow
 * (reopen → token recovery → timeline hydrate → debrief); the shared board
 * itself comes back with the room. It also mounts
 * the practice HUD, which self-activates from the studio store.
 */
import { useCallback, useEffect, useRef } from 'react';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useToast } from '@/shell/ToastProvider';
import {
  getInterviewSession,
  reopenInterviewSession,
  type InterviewSummary,
} from '@/platform/api/interviewApi';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { exitPractice, setDebriefMode } from '../console/studioStore';
import { docFromSessionBoard, sessionBoardOf } from '../board/ideaBoardSessionCopy';
import { setRoomBoardSnapshot } from '../board/localIdeaBoardDoc';
import { hydrateTimeline } from '../console/sessionTimeline';
import {
  peekResumeRequest,
  subscribeResumeRequest,
  takeResumeRequest,
} from '@/store/navigation/resumeHandoff';
import { PracticeHud } from './PracticeHud';
import { seedStudioSession } from '../console/studioSessionSeed';
import { retainDebriefSession } from '@/store/interview/debriefSession';
import { canRejoinEndedRoom } from '@/hooks/interviewSession';

export function InterviewCanvasIntents({ studyBoard = false }: { studyBoard?: boolean }) {
  const runtime = useAppRuntime();
  const { resumeInterviewSession, setSessionIdentity, isCollaborating } = useCanvasCollab();
  const toast = useToast();
  const startedRef = useRef(false);

  const runResume = useCallback(
    async (row: InterviewSummary) => {
      try {
        let next = row;
        // Search hands over an id without a room code. Load the session before
        // deciding it cannot be rejoined.
        const fullResult = await getInterviewSession(next.id);
        const full = fullResult.ok ? fullResult.data : null;
        // Reopening rotates the guest token; the one read above is then stale.
        let guestToken = full?.guestToken;
        const purpose = full?.purpose ?? row.purpose ?? 'interview';
        next = { ...next, purpose };
        if (!next.roomCode && full?.roomCode) {
          next = { ...next, roomCode: full.roomCode, status: full.status, purpose };
        }
        // Only a study board reopens on resume ("Reopen board" says so). An
        // ended interview is reviewed in debrief as it is: reopening it here
        // put the row back to "Live", and the candidate's old invite worked
        // again without the host asking for it. Room controls keep an explicit
        // Reopen for when they do.
        if (purpose === 'study' && (next.status === 'ended' || full?.status === 'ended')) {
          const re = await reopenInterviewSession(row.id);
          if (!re.ok || !re.data) {
            toast.push(
              !re.ok && re.usageLimit?.key === 'interview_boards'
                ? re.error
                : 'This board could not be reopened. Try again.',
              'bad',
            );
            return;
          }
          next = {
            ...next,
            status: 'active',
            purpose,
            roomCode: re.data.roomCode ?? next.roomCode,
          };
          guestToken = re.data.guestToken ?? guestToken;
        }
        // resumeInterviewSession bails on a null room, which would strand the
        // user on a rebuilt-but-roomless board — guard before rebuilding.
        if (!next.roomCode) {
          toast.push('This board has no active room to rejoin.', 'bad');
          return;
        }
        if (purpose === 'study') {
          exitPractice(runtime);
          setDebriefMode(false, runtime);
        }
        const ended = full?.status === 'ended' || row.status === 'ended';
        // A newer interview may be live in the same room: review offline then.
        const reviewOffline =
          purpose === 'interview' && ended && !(await canRejoinEndedRoom(row.id, next.roomCode));
        // Hand the read to StudioSessionProvider so binding the id does not refetch it.
        if (full && purpose === 'interview') seedStudioSession(full, runtime);
        if (reviewOffline) {
          retainDebriefSession(row.id, runtime);
        } else {
          resumeInterviewSession(next);
          if (guestToken) setSessionIdentity({ guestToken });
        }
        // Questions/notes/rubric hydrate via StudioSessionProvider once the
        // session id binds; the timeline is a module store we seed directly.
        if (purpose === 'interview' && full?.timeline?.length) {
          hydrateTimeline(full.timeline, { sessionId: full.id });
        }
        if (purpose === 'interview' && ended) {
          // The debrief shows the board as the interview left it (saved in the session).
          const saved = sessionBoardOf(full?.canvas);
          if (saved) setRoomBoardSnapshot(docFromSessionBoard(saved), runtime);
          setDebriefMode(true, runtime);
        }
      } catch {
        toast.push('Something went wrong opening this board. Try again.', 'bad');
      } finally {
        // Each resume is its own attempt: a failed or finished one must not
        // block the next search / "My interviews" pick while this canvas stays
        // mounted.
        startedRef.current = false;
      }
    },
    [resumeInterviewSession, runtime, setSessionIdentity, toast],
  );

  useEffect(() => {
    const consume = () => {
      if (startedRef.current) return;
      if (!peekResumeRequest(runtime)) return;
      // A request that lands while a session is already live cannot be honoured
      // without dropping the room. Say so instead of swallowing it; the request
      // stays queued so leaving the room still opens it.
      if (isCollaborating) {
        toast.push('Leave the current room first, then open that session.', 'info');
        return;
      }
      const row = takeResumeRequest(runtime);
      if (!row) return;
      startedRef.current = true;
      void runResume(row);
    };
    consume();
    // Search can ask for a session after this canvas is already mounted.
    return subscribeResumeRequest(runtime, consume);
  }, [runResume, isCollaborating, runtime, toast]);

  return studyBoard ? null : <PracticeHud />;
}
