import { useSyncExternalStore, type ReactNode } from 'react';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { readGuestTokenFromUrl, readRoomFromUrl } from '@/store/navigation/shareState';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import { getGuestInviteToken } from '@/store/session/guestInviteToken';

/** Joining someone else's room: an invite token, a latched one, or a room code. */
function readJoiningRoom(): boolean {
  return Boolean(readRoomFromUrl() || readGuestTokenFromUrl() || getGuestInviteToken());
}

/**
 * Access policy for the collaboration board routes (`/interview`, the studio
 * canvas share): everyone gets the stage.
 *
 * - An invited candidate (token in the URL) joins their room; the guest gate
 *   inside the stage validates the invite.
 * - A signed-in host gets their boards, sessions and saves.
 * - An anonymous visitor gets the same stage on this device: the solo board in
 *   localStorage and the toolkit / poker rooms held in memory on the server.
 *   The actions that write a database row — going live with a board, opening
 *   an interview or study session — are offered to them as a sign-in control
 *   where they sit (see `anonymousHost.ts`), never as a wall in front of the
 *   whole tool.
 *
 * The board itself is the `canvas` entitlement, which the admin can move off
 * Free. Then a viewer without it meets the plan wall here — except when joining
 * a room: the host's plan opened that room, and a candidate or classmate never
 * needs one of their own to sit in it.
 */
export function InterviewAccountGate({ children }: { children: ReactNode }) {
  const joining = useSyncExternalStore(subscribeAppLocation, readJoiningRoom, () => false);
  // Always the same parent: a host going live writes their own room code into
  // the URL, and swapping the gate for a bare fragment then remounted the
  // whole board mid-bootstrap.
  return (
    <FeaturePlanGate feature="canvas" bypass={joining}>
      {children}
    </FeaturePlanGate>
  );
}
