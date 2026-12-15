import { useEffect, useState } from 'react';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import {
  HOST_ABSENCE_GRACE_MS,
  reduceCandidateSession,
  type CandidateSessionPhase,
} from './console/logic/candidateSession';

/**
 * Tracks a guest's live interview and reports when it ends (the host's End
 * flow locks the board and leaves the room). Pure detection lives in
 * console/logic/candidateSession.
 */
export function useCandidateSessionEnd(): CandidateSessionPhase {
  const collab = useCanvasCollab();
  const [state, setState] = useState<CandidateSessionPhase>({ phase: 'idle' });

  const live = collab.isCollaborating;
  // `role` is null between socket-open and the welcome frame. A host resuming an
  // ended interview (Review from the list) spent that window as "not the host"
  // with `interviewRuntime.ended` already restored, so the reducer went live →
  // ended and the host was shown the candidate's "your interviewer has ended
  // the session" card. An unknown seat is not a candidate seat.
  const host = collab.isHost || collab.role == null;
  const interview = collab.session.kind === 'interview';
  const locked = !!collab.session.interviewRuntime?.locked;
  const ended = !!collab.session.interviewRuntime?.ended;
  const hostPresent = collab.players.some((p) => p.role === 'host');

  useEffect(() => {
    setState((prev) =>
      reduceCandidateSession(
        prev,
        { live, host, interview, locked, hostPresent, ended },
        Date.now(),
      ),
    );
  }, [live, host, interview, locked, hostPresent, ended]);

  // The host-absence grace expires on a clock, not on a collab snapshot, so the
  // reducer has to be re-run once the deadline passes — otherwise a host who
  // locks and leaves for good never produces the wrap-up.
  useEffect(() => {
    if (state.phase !== 'live' || state.hostAwaySince == null) return;
    const remaining = HOST_ABSENCE_GRACE_MS - (Date.now() - state.hostAwaySince);
    const timer = setTimeout(
      () =>
        setState((prev) =>
          reduceCandidateSession(
            prev,
            { live, host, interview, locked, hostPresent, ended },
            Date.now(),
          ),
        ),
      Math.max(remaining, 0) + 10,
    );
    return () => clearTimeout(timer);
  }, [state, live, host, interview, locked, hostPresent, ended]);

  return state;
}
