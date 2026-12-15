import { useMemo } from 'react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { buildInterviewInviteUrl, buildInviteUrl } from '@/store/navigation/shareState';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { readStudyCanvasId } from '@/lib/navigation/problemCanvasUrl';

/**
 * A room started from a problem's study canvas: guests land on the same
 * canvas page (its chrome and cards), showing the room's board.
 */
function withStudyCanvas(url: string): string {
  if (!url || typeof window === 'undefined') return url;
  const canvas = readStudyCanvasId(window.location.search);
  if (!canvas) return url;
  const next = new URL(url, window.location.origin);
  next.searchParams.set('canvas', canvas);
  return next.toString();
}

/**
 * The ONE invite policy for interview rooms: room + token (+ optional problem
 * focus) only — do not bake host theme/palette, the candidate keeps their own
 * appearance. Every copy-invite control routes through here so the transport
 * bar and Room controls can never hand out different URLs.
 */
export function buildInterviewInvite({
  room,
  guestToken,
  problemId,
  activeItemId,
}: {
  room: string;
  guestToken: string | undefined;
  problemId: string | undefined;
  activeItemId: string;
}): string {
  const shareBase = {
    item: problemId ?? activeItemId,
    focus: problemId ? 'problem' : 'canvas',
  } as const;
  if (!guestToken) {
    return buildInviteUrl(shareBase, room);
  }
  return buildInterviewInviteUrl({ ...shareBase, sessionKind: 'interview' }, room, guestToken);
}

/**
 * Guest-invite URL for the live room on this board ('' until a room exists).
 * Without a `guestToken` (backend session creation failed / degraded), the
 * durable interview markers are omitted so the link falls back to a plain
 * room-code join — otherwise `useInterviewGuestGate` would hard-close a guest
 * who followed the exact link the host was told would work with a room code.
 * A collab room's link is that plain join, onto the same board page.
 */
export function useInterviewInviteUrl(): string {
  const { room, session } = useCanvasCollab();
  const { activeItemId } = useWorkspaceNavigation();

  return useMemo(() => {
    if (!room || session.kind === 'solo') return '';
    if (session.kind === 'collab')
      return withStudyCanvas(
        buildInviteUrl(
          { item: activeItemId, focus: 'canvas', sessionKind: 'collab' },
          room,
          'interview',
        ),
      );
    return withStudyCanvas(
      buildInterviewInvite({
        room,
        guestToken: session.guestToken,
        problemId: session.activeProblemId || undefined,
        activeItemId,
      }),
    );
  }, [room, session, activeItemId]);
}
