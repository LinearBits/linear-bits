import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  DEFAULT_INTERVIEW_SETTINGS,
  collabSession,
  defaultInterviewRuntime,
  defaultSession,
  emptyTimerState,
  type InterviewRuntime,
  type InterviewSettings,
  type SessionMeta,
  type TimerState,
} from '@/lib/session';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import type { Role } from '@/surfaces/collaboration/realtime';
import { apiServerHttpBase, normalizeRoomCode } from '@/surfaces/collaboration/realtime';
// From the package itself: the collab provider tests stand '@/surfaces/collaboration/realtime'
// in with a partial mock, and outside a real room this reads null (local clock).
import { useGameRoomOptional } from '@linearbits/realtime';
import {
  buildSessionRoomState,
  extractSessionMeta,
  extractSubDocs,
  isRoomEnvelope,
} from '@/surfaces/collaboration/realtime/roomState';
import { parsePageFromPathname } from '@/lib/navigation/appRoute';
import { publishSessionUnauthorized } from '@/lib/session/sessionSignal';
import { timeoutSignal } from '@linearbits/shared/api';
import { readRoomFromUrl, readShareFromUrl, writeShareToUrl } from '@/store/navigation/shareState';
import {
  InterviewBoardLimitError,
  InterviewRoomConflictError,
  bootstrapHostInterviewSession,
  buildJoinInterviewSession,
  buildResumeInterviewSession,
  persistInterviewHostRoom,
  type HostBoardOptions,
} from '@/hooks/interviewSession';
import { clearInterviewHostRoom, isPersistedInterviewHostRoom } from '@/store/interview/hostRoom';
import { openGoLiveSignIn } from '@/hooks/anonymousHost';
import { clearGuestInviteToken, inviteTokenForLink } from '@/store/session/guestInviteToken';
import { clearGuestSessionContext } from '@/store/session/guestSessionStore';
import type { SubDocSnapshot } from '../protocol/subdocProtocol';
import {
  clearHostInterviewSessions,
  readHostInterviewSession,
  saveHostInterviewSession,
} from './hostSessionStore';

/** Matches `fetchNewRoomCode`'s cap so a hung server cannot stall the launch. */
const HOST_ROOM_CODE_TIMEOUT_MS = 15_000;

/**
 * Mint an interview room code. `/new` reserves the code to the signed-in host
 * only when the request carries the session cookie, and PATCH /api/interviews
 * binds no other code (409) — so unlike arcade rooms this call is credentialed,
 * and there is no locally made fallback: the server would refuse to bind it.
 */
export async function fetchHostRoomCode(): Promise<string> {
  const res = await fetch(`${apiServerHttpBase()}/new`, {
    credentials: 'include',
    signal: timeoutSignal(HOST_ROOM_CODE_TIMEOUT_MS),
  });
  if (res.status === 401) publishSessionUnauthorized('/new');
  if (res.status === 401) throw new Error('Sign in to host a room.');
  if (res.status === 403) throw new Error('This account cannot host interview rooms.');
  if (res.status === 409) throw new Error('That room code is already taken. Try again.');
  if (!res.ok) throw new Error('Could not reach the room server.');
  const body = (await res.json()) as { code?: string };
  const code = normalizeRoomCode(body.code?.trim() ?? '');
  // Interview REST requires 8–32 chars (`interviewRoomCodeRE`); `/new` mints 12.
  if (code.length < 8) throw new Error('Invalid room code from server.');
  return code;
}

interface SessionOptions {
  isHost: boolean;
  isCollaborating: boolean;
  role: Role | null;
  /** The relay room code while one is joined. */
  room?: string | null;
  sharedState: unknown;
  selfName: string;
  connect: (room: string, name: string, opts: { capacity: number }) => void;
  disconnect: () => void;
  /** Publish a room envelope now; true when the open socket took it in this call. */
  publishState?: (state: unknown) => boolean;
  /** Sub-docs mirrored from the host envelope (relay transport only). */
  onRemoteSubDocs: (remote: Record<string, SubDocSnapshot>) => void;
  /**
   * Live mirror of the session, owned by the provider so the sub-doc permission
   * gate can read the freshest value without resubscribing the relay handler.
   */
  sessionMetaRef: MutableRefObject<SessionMeta>;
  /** No account behind this tab: hosting is offered as a sign-in control (see anonymousHost.ts). */
  anonymousHost?: boolean;
  /**
   * The room server's clock minus this device's (GameRoomApi.serverClockOffset),
   * for the shared timer. Defaults to the room this hook runs in.
   */
  serverClockOffset?: () => number | null;
}

/**
 * A shared timer's end on the room server's clock, published beside the host's
 * own `endsAt`.
 *
 * Every device counted down to the host's `endsAt` on its own clock, so two
 * devices whose clocks disagreed by a minute showed timers a minute apart. The
 * host now also publishes that instant in server time (its `endsAt` plus its
 * offset from the server), and each guest reads it back with its own offset
 * (localizeSharedTimer). `endsAt` keeps its meaning — this device's clock — for
 * every reader, so a client or a server that predates the field keeps the old
 * behaviour. null when the host's offset was unknown.
 */
type ServerTimedTimer = TimerState & { serverEndsAt?: number | null };

/** How far a re-read end may move before a guest's countdown is replaced: the spread between clock samples. */
const TIMER_CLOCK_JITTER_MS = 250;

/** `base` running for `ms` from now, with its end on both clocks. */
function runningTimer(base: TimerState, ms: number, serverOffset: number | null): TimerState {
  const now = Date.now();
  const timer: ServerTimedTimer = {
    ...base,
    running: true,
    endsAt: now + ms,
    serverEndsAt: serverOffset == null ? null : Math.round(now + serverOffset + ms),
  };
  return timer;
}

/**
 * The host's session as this guest shows it: a running timer's end moved onto
 * this device's clock from the server-time instant the host published. Without
 * that instant (an older host) or this device's offset (an older server, or no
 * stamped frame yet) the host's `endsAt` stands. When `shown` already counts
 * down to the same instant within jitter, its end is kept, so a republished
 * envelope does not restart every clock face.
 */
export function localizeSharedTimer(
  session: SessionMeta,
  serverOffset: number | null,
  shown?: SessionMeta,
): SessionMeta {
  const runtime = session.interviewRuntime;
  const timer = runtime?.timer as ServerTimedTimer | undefined;
  if (!runtime || !timer?.running || serverOffset == null) return session;
  const serverEndsAt = timer.serverEndsAt;
  if (typeof serverEndsAt !== 'number' || !Number.isFinite(serverEndsAt)) return session;
  let endsAt = Math.round(serverEndsAt - serverOffset);
  const current = shown?.interviewRuntime?.timer as ServerTimedTimer | undefined;
  if (
    current?.running &&
    current.serverEndsAt === serverEndsAt &&
    typeof current.endsAt === 'number' &&
    Math.abs(current.endsAt - endsAt) < TIMER_CLOCK_JITTER_MS
  ) {
    endsAt = current.endsAt;
  }
  if (endsAt === timer.endsAt) return session;
  return { ...session, interviewRuntime: { ...runtime, timer: { ...timer, endsAt } } };
}

type PlaybackState = NonNullable<InterviewRuntime['playback']>;

function samePlayback(a: PlaybackState | undefined, b: PlaybackState | undefined): boolean {
  return (
    a === b ||
    (!!a && !!b && a.nodeId === b.nodeId && a.index === b.index && a.playing === b.playing)
  );
}

/** The host's playback position, read by the frame-follow hook alone. */
function createPlaybackStore() {
  let current: PlaybackState | undefined;
  const listeners = new Set<() => void>();
  return {
    get: (): PlaybackState | undefined => current,
    set: (next: PlaybackState | undefined): void => {
      if (samePlayback(current, next)) return;
      current = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function sameSessionMeta(a: SessionMeta, b: SessionMeta): boolean {
  if (a === b) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * What a host who rejoined with nothing but the room marker takes from the
 * envelope the relay still holds for the room: the session's identity, its
 * permission settings and its live runtime. Its own next publish is built from
 * the result, so it repeats the room's state instead of resetting it. The
 * envelope never carries the invite token (`publicSessionMeta`), so `local`'s
 * is kept, and a copy restored from this tab is at least as new as the envelope
 * and only has gaps filled. A collab room carries the same runtime (lock,
 * follow, share policy), so its host adopts it the same way.
 */
export function adoptRetainedHostSession(
  local: SessionMeta,
  retained: SessionMeta,
  restored: boolean,
): SessionMeta {
  if (local.kind !== retained.kind) return local;
  if (local.kind !== 'interview' && local.kind !== 'collab') return local;
  if (local.sessionId && retained.sessionId && local.sessionId !== retained.sessionId) return local;
  const sessionId = local.sessionId ?? retained.sessionId;
  const activeProblemId = local.activeProblemId ?? retained.activeProblemId;
  const interview = restored
    ? (local.interview ?? retained.interview)
    : (retained.interview ?? local.interview);
  const interviewRuntime = restored
    ? (local.interviewRuntime ?? retained.interviewRuntime)
    : (retained.interviewRuntime ?? local.interviewRuntime);
  const next: SessionMeta = {
    ...local,
    ...(activeProblemId ? { activeProblemId } : {}),
    ...(interview ? { interview } : {}),
    ...(sessionId ? { sessionId } : {}),
    ...(interviewRuntime ? { interviewRuntime } : {}),
  };
  return sameSessionMeta(local, next) ? local : next;
}

/** Shortest room code a join is allowed to attempt; the Join UI gates on it too. */
export const MIN_ROOM_CODE_LENGTH = 4;

/**
 * A collaboration board's room: the relay lets only signed-in accounts in.
 * Interview rooms are never joined this way; their candidates have no account.
 */
const BOARD_ROOM_CAPACITY = 10;
const COLLAB_ROOM = { capacity: BOARD_ROOM_CAPACITY, membersOnly: true } as const;

/** Invite auto-join only on studio and interview hosts. Leftover `room=` on
 *  hub routes (dashboard, memory-rooms, profile, …) must not reconnect. */
export function isCollabAutoJoinHost(pathname: string): boolean {
  const page = parsePageFromPathname(pathname);
  return page === 'workspace' || page === 'interview';
}

/**
 * Session lifecycle and interview facilitation: metadata mirroring, room
 * start/join/leave, timer and lock controls, and the degraded-backend banner.
 */
export function useSessionState({
  isHost,
  isCollaborating,
  role,
  room = null,
  sharedState,
  selfName,
  connect,
  disconnect,
  publishState,
  onRemoteSubDocs,
  sessionMetaRef,
  anonymousHost = false,
  serverClockOffset,
}: SessionOptions) {
  const [sessionMeta, setSessionMeta] = useState<SessionMeta>(() => defaultSession('solo'));
  // Read through a ref so the timer controls keep their identity.
  const roomClockOffset = useGameRoomOptional()?.serverClockOffset;
  const serverClockOffsetRef = useRef(serverClockOffset ?? roomClockOffset);
  serverClockOffsetRef.current = serverClockOffset ?? roomClockOffset;
  const readServerOffset = useCallback(() => serverClockOffsetRef.current?.() ?? null, []);
  // A freeform room's collab token and an interview session's row both need an
  // account. Read through a ref so the start callbacks keep their identity.
  const anonymousHostRef = useRef(anonymousHost);
  anonymousHostRef.current = anonymousHost;
  /**
   * Set while this tab is rejoining a room it hosts and the relay has not said
   * yet what the room still holds. 'restored' when the session came back from
   * this tab's stored copy, 'bare' when only the room marker survived.
   */
  const [hostRejoin, setHostRejoin] = useState<'restored' | 'bare' | null>(null);
  const [backendDegraded, setBackendDegraded] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  /** Guest-only local board lock from REST invite `canvasLocked` (host patchRuntime is denied). */
  const [guestLocalLocked, setGuestLocalLocked] = useState(false);
  const guestLocalLockedRef = useRef(false);
  guestLocalLockedRef.current = guestLocalLocked;
  const prevRemoteLockedRef = useRef<boolean | null>(null);

  // The relay subscription in the provider is set up once per players/role
  // change; reading sessionMeta through a ref keeps the host's guest-edit
  // permission check current (e.g. after the host locks the board) without
  // resubscribing on every meta change, which would churn the socket handler.
  sessionMetaRef.current = sessionMeta;

  // A returning host adopts the room's retained envelope before its first
  // publish. During render, not in an effect: the publish runs in a descendant's
  // effect, and those commit before this hook's own.
  if (hostRejoin && isCollaborating && role != null) {
    setHostRejoin(null);
    if (isHost) {
      const adopted = adoptRetainedHostSession(
        sessionMeta,
        // Retained from another tab or device: its timer end is read on this clock.
        localizeSharedTimer(extractSessionMeta(sharedState), readServerOffset()),
        hostRejoin === 'restored',
      );
      if (adopted !== sessionMeta) {
        sessionMetaRef.current = adopted;
        setSessionMeta(adopted);
      }
    }
  }

  // Keep this tab's copy of the session it hosts current, for the next reload.
  // An interview only where the room marker says this browser is the host: in
  // a room the relay does not hold for an owner it hands the host seat to the
  // next player when the host drops, and that player is not this interview's
  // host. A collab room has no owner, so whoever holds the seat hosts it.
  useEffect(() => {
    if (!isHost || !isCollaborating || !room) return;
    const { kind } = sessionMeta;
    if (kind === 'interview' ? !isPersistedInterviewHostRoom(room) : kind !== 'collab') return;
    saveHostInterviewSession(room, sessionMeta);
  }, [isHost, isCollaborating, room, sessionMeta]);

  // Guests mirror session metadata and sub-docs from the host envelope.
  // `role` is null between socket-open and the welcome message — a host in that
  // window must not be mirrored into a solo/guest session (it would wipe the
  // interview meta it just set).
  useEffect(() => {
    if (isHost || !isCollaborating || role == null || !isRoomEnvelope(sharedState)) return;
    const remote = extractSessionMeta(sharedState);
    const remoteLocked = remote.interviewRuntime?.locked;
    if (remote.interviewRuntime != null && typeof remoteLocked === 'boolean') {
      // The host's runtime is authoritative for the lock: a boolean in the
      // envelope replaces the invite probe's `canvasLocked`. It used to be
      // dropped only on `locked: true` or on a true→false flip this tab saw,
      // so a guest whose probe said locked and who then joined a room that was
      // already unlocked stayed read-only for the whole session.
      if (guestLocalLockedRef.current) {
        guestLocalLockedRef.current = false;
        setGuestLocalLocked(false);
      }
      prevRemoteLockedRef.current = remoteLocked;
    }
    const keepInviteLock =
      guestLocalLockedRef.current &&
      remote.kind === 'interview' &&
      remote.interviewRuntime?.locked !== true;
    const next: SessionMeta = keepInviteLock
      ? {
          ...remote,
          interviewRuntime: {
            ...(remote.interviewRuntime ?? defaultInterviewRuntime()),
            locked: true,
          },
        }
      : remote;
    // Every envelope is freshly parsed, and on the relay fallback the host
    // republishes it with each content change: keep the session's identity
    // unless it changed, or every collab consumer re-renders per publish.
    const serverOffset = readServerOffset();
    setSessionMeta((prev) => {
      const shown = localizeSharedTimer(next, serverOffset, prev);
      return sameSessionMeta(prev, shown) ? prev : shown;
    });
    onRemoteSubDocs(extractSubDocs(sharedState));
  }, [sharedState, isHost, isCollaborating, role, onRemoteSubDocs, readServerOffset]);

  const startInterviewSession = useCallback(
    async (
      problemId: string,
      name?: string,
      config?: InterviewLaunchConfig,
      board?: HostBoardOptions,
    ): Promise<string | null> => {
      // POST /api/interviews is a 401 for an anonymous profile: the sign-in
      // control is the answer, never an InterviewHostAuthorizationError toast.
      if (anonymousHostRef.current) {
        openGoLiveSignIn();
        return null;
      }
      setBannerDismissed(false);
      const code = await fetchHostRoomCode();
      // `/new` reserved `code` to this host. When the bootstrap throws, the
      // reservation is spent on nothing and the next click mints another one,
      // so a bootstrap that failed for a transient reason is tried once more on
      // the same code first. A 409 means the code is already bound elsewhere:
      // only a new mint can help there.
      let bootstrapped: Awaited<ReturnType<typeof bootstrapHostInterviewSession>>;
      try {
        bootstrapped = await bootstrapHostInterviewSession(problemId, code, config, board);
      } catch (firstErr) {
        if (
          firstErr instanceof InterviewRoomConflictError ||
          firstErr instanceof InterviewBoardLimitError
        )
          throw firstErr;
        try {
          bootstrapped = await bootstrapHostInterviewSession(problemId, code, config, board);
        } catch {
          throw firstErr;
        }
      }
      const { sessionMeta: hosted, backendDegraded: degraded } = bootstrapped;
      clearGuestInviteToken();
      clearGuestSessionContext();
      setBackendDegraded(degraded);
      setSessionMeta(hosted);
      connect(code, name?.trim() || selfName, { capacity: BOARD_ROOM_CAPACITY });
      return code;
    },
    [connect, selfName],
  );

  const startSession = useCallback(
    (name?: string) =>
      startInterviewSession('', name, undefined, {
        purpose: 'study',
        title: 'Study board',
      }),
    [startInterviewSession],
  );

  const resumeInterviewSession = useCallback(
    (row: InterviewSummary, name?: string) => {
      if (!row.roomCode) return;
      clearGuestInviteToken();
      clearGuestSessionContext();
      setSessionMeta(buildResumeInterviewSession(row));
      setHostRejoin('bare');
      persistInterviewHostRoom(row.roomCode);
      connect(row.roomCode, name?.trim() || selfName, { capacity: BOARD_ROOM_CAPACITY });
    },
    [connect, selfName],
  );

  const joinSession = useCallback(
    (
      code: string,
      name?: string,
      board?: { purpose?: 'interview' | 'study'; title?: string; sessionId?: string },
    ) => {
      const norm = normalizeRoomCode(code);
      if (norm.length < MIN_ROOM_CODE_LENGTH) return;
      const share = readShareFromUrl();
      const guestToken = inviteTokenForLink(share, norm) ?? undefined;
      // A reloaded host tab comes back through here too (the guest gate routes
      // it): rejoin as the session it was hosting, not as a new, anonymous one.
      const hostsRoom = !guestToken && isPersistedInterviewHostRoom(norm);
      const hosted = hostsRoom ? readHostInterviewSession(norm) : null;
      let collabRoom = false;
      if (hosted) {
        setSessionMeta(hosted);
        setHostRejoin('restored');
      } else if (share?.sessionKind === 'interview') {
        // The guest gate has usually taken the token out of the address bar by now;
        // the latch is what still has it.
        setSessionMeta(
          buildJoinInterviewSession(
            share.item ?? '',
            guestToken,
            board?.purpose,
            board?.title,
            board?.sessionId,
          ),
        );
        setHostRejoin(hostsRoom ? 'bare' : null);
      } else {
        // A collab room's host reloading comes back as what this tab hosted,
        // and whoever is seated as host adopts what the room still holds before
        // publishing, so the lock, follow and share policy are not reset to
        // the defaults. The room's envelope leads ('bare'): with no marker, any
        // player may have held the seat and changed them since this copy.
        const copy = guestToken ? null : readHostInterviewSession(norm, 'collab');
        setSessionMeta(copy ?? collabSession());
        setHostRejoin('bare');
        collabRoom = true;
      }
      connect(
        norm,
        name?.trim() || selfName,
        collabRoom ? COLLAB_ROOM : { capacity: BOARD_ROOM_CAPACITY },
      );
    },
    [connect, selfName],
  );

  // Auto-join when the URL carries a room code (invite links). Interview links
  // are handled by the guest name-gate instead, so skip them here. A freeform
  // room needs an account for its document token (the relay refuses an
  // anonymous mint), so a visitor without one is not joined either; the
  // effect runs again once identity settles. Hub/library pages may still have
  // a leftover `room=` from an older share rewrite — do not silently re-join a
  // session the learner already left.
  const autoJoinRef = useRef(false);
  useEffect(() => {
    if (autoJoinRef.current || isCollaborating) return;
    const share = readShareFromUrl();
    if (share?.sessionKind === 'interview') return;
    if (anonymousHost) return;
    if (typeof location !== 'undefined' && !isCollabAutoJoinHost(location.pathname)) return;
    if (share?.page === 'gallery' || share?.page === 'dashboard' || share?.page === 'plans') return;
    const code = readRoomFromUrl();
    if (!code || code.length < 4) return;
    autoJoinRef.current = true;
    joinSession(code);
  }, [anonymousHost, isCollaborating, joinSession]);

  const leaveSession = useCallback(() => {
    disconnect();
    setSessionMeta(defaultSession('solo'));
    setHostRejoin(null);
    setGuestLocalLocked(false);
    prevRemoteLockedRef.current = null;
    clearInterviewHostRoom();
    clearHostInterviewSessions();
    setBackendDegraded(false);
    setBannerDismissed(false);
    autoJoinRef.current = false;
    clearGuestSessionContext();
    clearGuestInviteToken();

    // Strip every session-scoped field from the URL so a refresh doesn't
    // re-join and the durable guest token isn't left behind in the address bar.
    const current = readShareFromUrl();
    if (current?.room || current?.guestToken || current?.variant) {
      const { room: _r, sessionKind: _s, guestToken: _g, variant: _v, ...rest } = current;
      writeShareToUrl(rest, { clearGuestTokenHash: true });
    }
  }, [disconnect]);

  // Settings and the runtime (lock, follow, share policy, board mode) ride the
  // envelope of any room, interview or collab: a solo board has no room to
  // publish them to.
  const updateInterviewSettings = useCallback(
    (patch: Partial<InterviewSettings>) => {
      if (!isHost) return;
      setSessionMeta((prev) => {
        if (prev.kind === 'solo') return prev;
        return {
          ...prev,
          interview: { ...(prev.interview ?? DEFAULT_INTERVIEW_SETTINGS), ...patch },
        };
      });
    },
    [isHost],
  );

  // Host-only runtime patch — reduces over interviewRuntime and re-publishes.
  const patchRuntime = useCallback(
    (reduce: (r: InterviewRuntime) => InterviewRuntime) => {
      if (!isHost) return;
      setSessionMeta((prev) => {
        if (prev.kind === 'solo') return prev;
        const current = prev.interviewRuntime ?? defaultInterviewRuntime();
        const next = reduce(current);
        // A reducer that keeps the same runtime (mode already published) must
        // not mint a new session, or every consumer re-renders in a loop.
        if (next === current) return prev;
        return { ...prev, interviewRuntime: next };
      });
    },
    [isHost],
  );

  const startTimer = useCallback(
    (durationMs: number) => {
      const ms = Math.max(0, Math.round(durationMs));
      const serverOffset = readServerOffset();
      patchRuntime((r) => ({
        ...r,
        timer: runningTimer(
          { durationMs: ms, running: true, endsAt: null, remainingMs: ms },
          ms,
          serverOffset,
        ),
      }));
    },
    [patchRuntime, readServerOffset],
  );

  const pauseTimer = useCallback(() => {
    patchRuntime((r) => {
      const remaining =
        r.timer.endsAt != null ? Math.max(0, r.timer.endsAt - Date.now()) : r.timer.remainingMs;
      const timer: ServerTimedTimer = {
        ...r.timer,
        running: false,
        endsAt: null,
        remainingMs: remaining,
        serverEndsAt: null,
      };
      return { ...r, timer };
    });
  }, [patchRuntime]);

  // Resume a paused timer WITHOUT shrinking its full duration (Reset still
  // restores the original length).
  const resumeTimer = useCallback(() => {
    const serverOffset = readServerOffset();
    patchRuntime((r) => {
      const ms = r.timer.remainingMs > 0 ? r.timer.remainingMs : r.timer.durationMs;
      if (ms <= 0) return r;
      return { ...r, timer: runningTimer(r.timer, ms, serverOffset) };
    });
  }, [patchRuntime, readServerOffset]);

  // Reset restores the configured length (paused at full), not a zeroed timer —
  // otherwise the next Play silently falls back to the 45-minute default.
  const resetTimer = useCallback(() => {
    patchRuntime((r) =>
      r.timer.durationMs > 0
        ? {
            ...r,
            timer: {
              durationMs: r.timer.durationMs,
              running: false,
              endsAt: null,
              remainingMs: r.timer.durationMs,
            },
          }
        : { ...r, timer: emptyTimerState() },
    );
  }, [patchRuntime]);

  const setLocked = useCallback(
    (locked: boolean) => {
      if (isHost) {
        patchRuntime((r) => ({ ...r, locked }));
        return;
      }
      // Guests: local-only lock from invite `canvasLocked` (host patchRuntime is denied).
      setGuestLocalLocked(locked);
      setSessionMeta((prev) => {
        if (prev.kind !== 'interview') return prev;
        const runtime = prev.interviewRuntime ?? defaultInterviewRuntime();
        if (runtime.locked === locked) return prev;
        return { ...prev, interviewRuntime: { ...runtime, locked } };
      });
    },
    [isHost, patchRuntime],
  );

  /**
   * The host's last word to the room: board locked, interview ended. Sent to the
   * socket in this call rather than left to the publish effect, because the End
   * flow leaves in the same tick and the effect would run on a closed socket.
   */
  const publishInterviewEnded = useCallback((): boolean => {
    const current = sessionMetaRef.current;
    if (!isHost || current.kind !== 'interview') return false;
    const final: SessionMeta = {
      ...current,
      interviewRuntime: {
        ...(current.interviewRuntime ?? defaultInterviewRuntime()),
        locked: true,
        ended: true,
      },
    };
    sessionMetaRef.current = final;
    setSessionMeta(final);
    return publishState?.(buildSessionRoomState(final)) ?? false;
  }, [isHost, publishState, sessionMetaRef]);

  const setHostFollow = useCallback(
    (on: boolean) => patchRuntime((r) => ({ ...r, hostFollow: on })),
    [patchRuntime],
  );

  const setHostFrameFollow = useCallback(
    (on: boolean) =>
      patchRuntime((r) => {
        if (on) return { ...r, hostFrameFollow: true };
        const { playback: _playback, ...rest } = { ...r, hostFrameFollow: false };
        return rest;
      }),
    [patchRuntime],
  );

  const dismissBackendBanner = useCallback(() => setBannerDismissed(true), []);

  const setSessionIdentity = useCallback((p: { sessionId?: string; guestToken?: string }) => {
    setSessionMeta((prev) => {
      if (prev.kind !== 'interview') return prev;
      return {
        ...prev,
        ...(p.sessionId !== undefined ? { sessionId: p.sessionId } : {}),
        ...(p.guestToken !== undefined ? { guestToken: p.guestToken } : {}),
      };
    });
  }, []);

  // The host's playback position rides the envelope (it is in `sessionMeta`, so
  // publishing and mirroring are unchanged) but not the session consumers read:
  // with it there, every scrubber step the host drove (up to 5 a second) gave
  // the session a new identity and re-rendered the whole canvas stage, every
  // panel interior and every comment pin on the host and on each guest, for a
  // value only the frame-follow hook reads. That hook reads this store instead.
  const [playbackStore] = useState(createPlaybackStore);
  const playback = sessionMeta.interviewRuntime?.playback;
  useEffect(() => {
    playbackStore.set(playback);
  }, [playbackStore, playback]);
  const getSessionMeta = useCallback(() => sessionMetaRef.current, [sessionMetaRef]);

  // OR invite local lock into the session guests read for permissions/UI.
  const consumerViewRef = useRef<SessionMeta | null>(null);
  const sessionForConsumers = useMemo(() => {
    let view = sessionMeta;
    if (guestLocalLocked && !isHost && view.kind === 'interview') {
      const runtime = view.interviewRuntime ?? defaultInterviewRuntime();
      if (!runtime.locked) view = { ...view, interviewRuntime: { ...runtime, locked: true } };
    }
    if (view.interviewRuntime?.playback) {
      const { playback: _playback, ...runtime } = view.interviewRuntime;
      view = { ...view, interviewRuntime: runtime };
      // Only the playback moved: the same session as before.
      const previous = consumerViewRef.current;
      if (previous && sameSessionMeta(previous, view)) view = previous;
    }
    consumerViewRef.current = view;
    return view;
  }, [sessionMeta, guestLocalLocked, isHost]);

  // Memoized so the provider's context value stays referentially stable.
  return useMemo(
    () => ({
      sessionMeta,
      sessionForConsumers,
      getSessionMeta,
      getPlayback: playbackStore.get,
      subscribePlayback: playbackStore.subscribe,
      backendDegraded,
      bannerDismissed,
      dismissBackendBanner,
      startSession,
      startInterviewSession,
      resumeInterviewSession,
      joinSession,
      leaveSession,
      updateInterviewSettings,
      patchInterviewRuntime: patchRuntime,
      startTimer,
      pauseTimer,
      resumeTimer,
      resetTimer,
      setLocked,
      publishInterviewEnded,
      setHostFollow,
      setHostFrameFollow,
      setSessionIdentity,
    }),
    [
      sessionMeta,
      sessionForConsumers,
      getSessionMeta,
      playbackStore,
      backendDegraded,
      bannerDismissed,
      dismissBackendBanner,
      startSession,
      startInterviewSession,
      resumeInterviewSession,
      joinSession,
      leaveSession,
      updateInterviewSettings,
      patchRuntime,
      startTimer,
      pauseTimer,
      resumeTimer,
      resetTimer,
      setLocked,
      publishInterviewEnded,
      setHostFollow,
      setHostFrameFollow,
      setSessionIdentity,
    ],
  );
}
