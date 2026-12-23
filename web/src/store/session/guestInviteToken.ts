/**
 * The interview invite token for this tab, held in memory for the length of the
 * guest session.
 *
 * An invite link carries it as `#guestToken=…`. The guest gate takes it out of the
 * address bar as soon as the invite checks out, so the candidate's history and
 * screenshots never hold a live capability, but the session still needs it after
 * that: the gate itself when its subtree remounts, the account gate, the join, and
 * the collab-token mint (the server refuses an anonymous candidate a document
 * token without it). Those read it from here instead of from a URL that no longer
 * has it. It is also copied to this tab's sessionStorage, so a refresh in the
 * middle of the interview does not strand the candidate on "Interview closed";
 * sessionStorage is gone with the tab and is not in history or screenshots.
 * Forgotten, from both, when the guest leaves the session.
 */
import { useEffect } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { STORAGE_KEYS } from '@/store/storageKeys';

interface GuestInviteTokenState {
  latched: string | null;
  latchedRoom: string | null;
}

const GUEST_INVITE_TOKEN = createRuntimeToken<GuestInviteTokenState>(
  'store/session/guestInviteToken',
);

function stateOf(runtime: AppRuntime): GuestInviteTokenState {
  return runtime.get(GUEST_INVITE_TOKEN, (rt) => {
    const state: GuestInviteTokenState = { latched: null, latchedRoom: null };
    onAccountDeparture(rt, () => {
      state.latched = null;
      state.latchedRoom = null;
    });
    return state;
  });
}

function readStored(key: string): string | null {
  try {
    return globalThis.sessionStorage?.getItem(key) || null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string | null): void {
  try {
    if (value) globalThis.sessionStorage?.setItem(key, value);
    else globalThis.sessionStorage?.removeItem(key);
  } catch {
    // Storage can be blocked; a provided runtime latch still covers this page load.
  }
}

const roomKey = (room: string) => room.replace(/[^a-z0-9]/gi, '').toUpperCase();

export function latchGuestInviteToken(
  token: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  // A different invite is a different session: the room the old one was
  // checked against says nothing about it.
  if (token !== getGuestInviteToken(runtime)) bindGuestInviteRoom(null, runtime);
  if (runtime) stateOf(runtime).latched = token;
  writeStored(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN, token);
}

export function getGuestInviteToken(runtime: AppRuntime = currentAppRuntime()): string | null {
  const latched = stateOf(runtime).latched;
  return latched ?? readStored(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN);
}

/** Record the room the server says the latched invite opens (null forgets it). */
export function bindGuestInviteRoom(
  room: string | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const normalized = room ? roomKey(room) : null;
  if (runtime) stateOf(runtime).latchedRoom = normalized;
  writeStored(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_ROOM, normalized);
}

function getGuestInviteRoom(runtime: AppRuntime = currentAppRuntime()): string | null {
  const latchedRoom = stateOf(runtime).latchedRoom;
  return latchedRoom ?? readStored(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_ROOM);
}

export function clearGuestInviteToken(runtime: AppRuntime = currentAppRuntime()): void {
  if (runtime) {
    const state = stateOf(runtime);
    state.latched = null;
    state.latchedRoom = null;
  }
  writeStored(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN, null);
  writeStored(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_ROOM, null);
}

/**
 * The invite token in play for a component that reads the address bar: the URL's
 * while it still carries one, the latch's once it is gone. A token the URL shows
 * is latched on commit, which always precedes the gate stripping it (that waits on
 * a network probe), so whichever component sees the invite first keeps it for the
 * rest.
 */
export function useGuestInviteToken(fromUrl: string | null): string | null {
  const runtime = useAppRuntime();
  useEffect(() => {
    if (fromUrl) latchGuestInviteToken(fromUrl, runtime);
  }, [fromUrl, runtime]);
  return fromUrl ?? getGuestInviteToken(runtime);
}

/** A link that says it is a collab room (`sessionKind=collab`) and carries no invite of its own. */
function isCollabRoomLink(
  share: { sessionKind?: string | undefined; guestToken?: string | undefined } | null | undefined,
): boolean {
  return share?.sessionKind === 'collab' && !share.guestToken;
}

/**
 * The invite token that belongs to a page with this link: the link's own, else
 * the latch — but only where the latch can be this link's. An interview invite
 * opened earlier in this tab has nothing to do with a collab room link, nor with
 * a plain room link (a token-less invite, a copied board URL) naming a room
 * other than the one that invite opened: either one used to probe the old
 * invite and read "Interview closed", or seat the guest in the old interview.
 * An interview link keeps its latch whatever room it names — the server's room
 * wins over a stale one in the link.
 *
 * `room` is the room being joined when it is not the link's own.
 */
export function inviteTokenForLink(
  share:
    | {
        sessionKind?: string | undefined;
        guestToken?: string | undefined;
        room?: string | undefined;
      }
    | null
    | undefined,
  room: string | null | undefined = share?.room,
  runtime: AppRuntime = currentAppRuntime(),
): string | null {
  if (share?.guestToken) return share.guestToken;
  if (isCollabRoomLink(share)) return null;
  const token = getGuestInviteToken(runtime);
  if (!token || share?.sessionKind === 'interview' || !room) return token;
  return getGuestInviteRoom(runtime) === roomKey(room) ? token : null;
}
