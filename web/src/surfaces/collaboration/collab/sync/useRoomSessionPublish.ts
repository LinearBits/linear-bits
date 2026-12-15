import { useEffect, useMemo, useRef } from 'react';
import { useGameRoom, usePublishState } from '@/surfaces/collaboration/realtime';
import { buildSessionRoomState } from '@/surfaces/collaboration/realtime/roomState';
import { useCanvasCollab } from '../CanvasCollabProvider';

/**
 * The host publishes the room's session envelope — interview settings and the
 * runtime (timer, lock, follow, stage) — on every change. Guests read it from
 * the room's shared state, and it is what first pins the room's live document.
 * Boards that keep their content in the room's document (the interview board)
 * need only this half of `useCanvasDocSync`.
 */
export function useRoomSessionPublish(): void {
  const { role, isCollaborating, session, getSessionMeta, subscribePlayback } = useCanvasCollab();
  const { publishState } = useGameRoom();
  const sessionRef = useRef(session);
  sessionRef.current = session;
  // The envelope carries the full session, the host's playback position too;
  // `session` is the consumer view, which leaves that out.
  const publishRef = useRef(() => {});
  publishRef.current = () =>
    publishState(buildSessionRoomState(getSessionMeta?.() ?? sessionRef.current));

  const interviewSig = useMemo(
    () => (session.interview ? JSON.stringify(session.interview) : ''),
    [session.interview],
  );
  const runtimeSig = useMemo(
    () => (session.interviewRuntime ? JSON.stringify(session.interviewRuntime) : ''),
    [session.interviewRuntime],
  );
  const publishKey = [session.kind, session.activeProblemId, interviewSig, runtimeSig].join('|');

  const publishing = role === 'host' && isCollaborating;
  usePublishState(publishing, [publishKey], () => {
    publishRef.current();
  });

  // Playback steps publish from the store, without re-rendering this host.
  useEffect(() => {
    if (!publishing || !subscribePlayback) return;
    return subscribePlayback(() => publishRef.current());
  }, [publishing, subscribePlayback]);
}
