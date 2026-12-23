import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  DEFAULT_INTERVIEW_SETTINGS,
  collabSession,
  defaultInterviewRuntime,
  defaultSession,
  emptyTimerState,
  type InterviewRuntime,
  type InterviewSettings,
  type SessionMeta,
} from '@/lib/session';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import type { Role } from '@/surfaces/collaboration/realtime';
import { normalizeRoomCode } from '@/surfaces/collaboration/realtime';
import { useGameRoomOptional } from '@linearbits/realtime';
import {
  buildSessionRoomState,
  extractSessionMeta,
  extractSubDocs,
  isRoomEnvelope,
} from '@/surfaces/collaboration/realtime/roomState';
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
import { localizeSharedTimer, runningTimer, type ServerTimedTimer } from './sessionTimerHelpers';
import {
  BOARD_ROOM_CAPACITY,
  COLLAB_ROOM,
  MIN_ROOM_CODE_LENGTH,
  adoptRetainedHostSession,
  createPlaybackStore,
  fetchHostRoomCode,
  isCollabAutoJoinHost,
  sameSessionMeta,
} from './sessionStateHelpers';

export { adoptRetainedHostSession, fetchHostRoomCode, isCollabAutoJoinHost, localizeSharedTimer };

interface SessionOptions {
  isHost: boolean;
  isCollaborating: boolean;
  role: Role | null;
  room?: string | null;
  sharedState: unknown;
  selfName: string;
  connect: (room: string, name: string, opts: { capacity: number }) => void;
  disconnect: () => void;
  publishState?: (state: unknown) => boolean;
  onRemoteSubDocs: (remote: Record<string, SubDocSnapshot>) => void;
  sessionMetaRef: MutableRefObject<SessionMeta>;
  anonymousHost?: boolean;
  serverClockOffset?: () => number | null;
}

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
  const appRuntime = useAppRuntime();
  const [sessionMeta, setSessionMeta] = useState<SessionMeta>(() => defaultSession('solo'));
  const roomClockOffset = useGameRoomOptional()?.serverClockOffset;
  const serverClockOffsetRef = useRef(serverClockOffset ?? roomClockOffset);
  serverClockOffsetRef.current = serverClockOffset ?? roomClockOffset;
  const readServerOffset = useCallback(() => serverClockOffsetRef.current?.() ?? null, []);
  const anonymousHostRef = useRef(anonymousHost);
  anonymousHostRef.current = anonymousHost;
  const [hostRejoin, setHostRejoin] = useState<'restored' | 'bare' | null>(null);
  const [backendDegraded, setBackendDegraded] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [guestLocalLocked, setGuestLocalLocked] = useState(false);
  const guestLocalLockedRef = useRef(false);
  guestLocalLockedRef.current = guestLocalLocked;
  const prevRemoteLockedRef = useRef<boolean | null>(null);

  sessionMetaRef.current = sessionMeta;

  if (hostRejoin && isCollaborating && role != null) {
    setHostRejoin(null);
    if (isHost) {
      const adopted = adoptRetainedHostSession(
        sessionMeta,
        localizeSharedTimer(extractSessionMeta(sharedState), readServerOffset()),
        hostRejoin === 'restored',
      );
      if (adopted !== sessionMeta) {
        sessionMetaRef.current = adopted;
        setSessionMeta(adopted);
      }
    }
  }

  useEffect(() => {
    if (!isHost || !isCollaborating || !room) return;
    const { kind } = sessionMeta;
    if (kind === 'interview' ? !isPersistedInterviewHostRoom(room) : kind !== 'collab') return;
    saveHostInterviewSession(room, sessionMeta);
  }, [isHost, isCollaborating, room, sessionMeta]);

  useEffect(() => {
    if (isHost || !isCollaborating || role == null || !isRoomEnvelope(sharedState)) return;
    const remote = extractSessionMeta(sharedState);
    const remoteLocked = remote.interviewRuntime?.locked;
    if (remote.interviewRuntime != null && typeof remoteLocked === 'boolean') {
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
      if (anonymousHostRef.current) {
        openGoLiveSignIn();
        return null;
      }
      setBannerDismissed(false);
      const code = await fetchHostRoomCode();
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
      clearGuestInviteToken(appRuntime);
      clearGuestSessionContext(appRuntime);
      setGuestLocalLocked(false);
      prevRemoteLockedRef.current = null;
      setBannerDismissed(false);
      setBackendDegraded(degraded);
      setSessionMeta(hosted);
      connect(code, name?.trim() || selfName, { capacity: BOARD_ROOM_CAPACITY });
      return code;
    },
    [appRuntime, connect, selfName],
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
      clearGuestInviteToken(appRuntime);
      clearGuestSessionContext(appRuntime);
      setGuestLocalLocked(false);
      prevRemoteLockedRef.current = null;
      setBackendDegraded(false);
      setBannerDismissed(false);
      setSessionMeta(buildResumeInterviewSession(row));
      setHostRejoin('bare');
      persistInterviewHostRoom(row.roomCode);
      connect(row.roomCode, name?.trim() || selfName, { capacity: BOARD_ROOM_CAPACITY });
    },
    [appRuntime, connect, selfName],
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
      const hostsRoom = !guestToken && isPersistedInterviewHostRoom(norm);
      const hosted = hostsRoom ? readHostInterviewSession(norm) : null;
      let collabRoom = false;
      if (hosted) {
        setSessionMeta(hosted);
        setHostRejoin('restored');
      } else if (share?.sessionKind === 'interview') {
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
        const copy = guestToken ? null : readHostInterviewSession(norm, 'collab');
        setSessionMeta(copy ?? collabSession());
        setHostRejoin('bare');
        collabRoom = true;
      }
      setGuestLocalLocked(false);
      prevRemoteLockedRef.current = null;
      setBackendDegraded(false);
      setBannerDismissed(false);
      connect(
        norm,
        name?.trim() || selfName,
        collabRoom ? COLLAB_ROOM : { capacity: BOARD_ROOM_CAPACITY },
      );
    },
    [connect, selfName],
  );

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
    clearGuestSessionContext(appRuntime);
    clearGuestInviteToken(appRuntime);

    const current = readShareFromUrl();
    if (current?.room || current?.guestToken || current?.variant) {
      const { room: _r, sessionKind: _s, guestToken: _g, variant: _v, ...rest } = current;
      writeShareToUrl(rest, { clearGuestTokenHash: true });
    }
  }, [appRuntime, disconnect]);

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

  const patchRuntime = useCallback(
    (reduce: (r: InterviewRuntime) => InterviewRuntime) => {
      if (!isHost) return;
      setSessionMeta((prev) => {
        if (prev.kind === 'solo') return prev;
        const current = prev.interviewRuntime ?? defaultInterviewRuntime();
        const next = reduce(current);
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

  const resumeTimer = useCallback(() => {
    const serverOffset = readServerOffset();
    patchRuntime((r) => {
      const ms = r.timer.remainingMs > 0 ? r.timer.remainingMs : r.timer.durationMs;
      if (ms <= 0) return r;
      return { ...r, timer: runningTimer(r.timer, ms, serverOffset) };
    });
  }, [patchRuntime, readServerOffset]);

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

  const [playbackStore] = useState(createPlaybackStore);
  const playback = sessionMeta.interviewRuntime?.playback;
  useEffect(() => {
    playbackStore.set(playback);
  }, [playbackStore, playback]);
  const getSessionMeta = useCallback(() => sessionMetaRef.current, [sessionMetaRef]);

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
      const previous = consumerViewRef.current;
      if (previous && sameSessionMeta(previous, view)) view = previous;
    }
    consumerViewRef.current = view;
    return view;
  }, [sessionMeta, guestLocalLocked, isHost]);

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
