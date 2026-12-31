import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { LIVE_QUERY } from '@/platform/api/query/liveQuery';
import { requestInterviewAdmission, type BoardPurpose } from '@/platform/api/interviewApi';
import { consumeGuestTokenFromUrl, readShareFromUrl } from '@/store/navigation/shareState';
import { useAuthOptional } from '@/platform/session/authContext';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { probePublicInterviewSession } from './guestGateProbe';
import {
  bindGuestInviteRoom,
  inviteTokenForLink,
  useGuestInviteToken,
} from '@/store/session/guestInviteToken';
import { rememberGuestName, setGuestSessionContext } from '@/store/session/guestSessionStore';
import { isPersistedInterviewHostRoom } from '@/store/interview/hostRoom';
import { useHostRoomRejoin, type GuestGatePhase } from './useHostRoomRejoin';

/** How often the waiting room first asks the server whether it is still waiting. */
export const WAITING_ROOM_POLL_MS = 5_000;
/** Where the poll settles while the answer stays the same (×1.5 per probe). */
export const WAITING_ROOM_MAX_POLL_MS = 30_000;
const WAITING_ROOM_BACKOFF = 1.5;

export interface InterviewGuestGate {
  phase: GuestGatePhase;
  title: string;
  /** null until the server has described the session (a link closed before then). */
  purpose: BoardPurpose | null;
  /** Join the room with the chosen display name. */
  submit: (name: string) => void;
  /** The admission POST is in flight — the Join control must stay disabled. */
  submitting: boolean;
  /** Admission failed; the gate stays open so the guest can try again. */
  submitError: string | null;
  /** Re-run invite validation after a connectivity failure. */
  retry: () => void;
  admitted: boolean;
  connectionSlow: boolean;
  waitingCheckFailed: boolean;
  retryConnection: () => void;
  restoringHost: boolean;
}

/**
 * Drives interview guest onboarding. Token invites validate the durable session
 * (with bounded retry — a flaky backend shows a retryable error, never a false
 * "closed") and apply canvasLocked. Durable interview URL indicators
 * (sessionKind=interview or a token) require a guest token — room code alone cannot
 * rejoin an ended/disabled session. Ephemeral collab rooms without those
 * indicators never enter this gate.
 *
 * The host's prepared board is not part of the probe response; it reaches the
 * guest over the collab document, seeded by the host on connect.
 */
export function useInterviewGuestGate(): InterviewGuestGate {
  const runtime = useAppRuntime();
  const {
    joinSession,
    resumeInterviewSession,
    setSessionIdentity,
    isCollaborating,
    status,
    seatReplaced,
    setLocked,
    ended,
    session,
    retry: retryRoom,
  } = useCanvasCollab();
  const auth = useAuthOptional();
  const ensureSignedIn = auth?.ensureSignedIn;
  const ensureSignedInRef = useRef(ensureSignedIn);
  ensureSignedInRef.current = ensureSignedIn;
  const share = readShareFromUrl();
  const linkRoom = share?.room ?? null;
  // The token leaves the address bar once the invite checks out (below), and this
  // hook runs again afterwards: it must keep working from the latched token, not
  // from a URL it has just rewritten — that read as a link without a token, i.e.
  // a closed interview.
  const urlToken = share?.guestToken ?? null;
  useGuestInviteToken(urlToken);
  // An interview invite opened earlier in this tab left its token latched; it
  // must not turn a collab room link, or a plain link to another room, into
  // "Interview closed" (see inviteTokenForLink).
  const guestToken = urlToken ?? inviteTokenForLink(share);
  const liveTokenRef = useRef(guestToken);
  if (guestToken) liveTokenRef.current = guestToken;
  // Durable interview indicators: `sessionKind=interview` or an invite token.
  // `variant=interview` is not one — the board's URL sync writes it onto every
  // canvas URL (it is the standalone layout), so it marked every copied room
  // link, collab and Video Creatives ones included, as a closed interview.
  const durableInterview = share?.sessionKind === 'interview' || !!guestToken;
  const isInterviewLink = durableInterview && (!!linkRoom || !!guestToken);

  // A copied invite is explicit guest intent. A stale host marker can survive
  // an account switch in the same browser, so it must not bypass admission.
  const hostReturning =
    isInterviewLink && !!linkRoom && !guestToken && isPersistedInterviewHostRoom(linkRoom);
  const [phase, setPhase] = useState<GuestGatePhase>(
    isInterviewLink && !hostReturning ? 'loading' : 'inactive',
  );
  const [attempt, setAttempt] = useState(0);
  const [room, setRoom] = useState<string | null>(linkRoom);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [title, setTitle] = useState('Interview');
  // Unknown until the server describes the session: interview and study invites
  // share one link shape, so a link closed before that names neither.
  const [purpose, setPurpose] = useState<BoardPurpose | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const submitGenRef = useRef(0);
  const mountedRef = useRef(true);
  const prevTokenRef = useRef(liveTokenRef.current);
  if (prevTokenRef.current !== liveTokenRef.current) {
    prevTokenRef.current = liveTokenRef.current;
    submitGenRef.current += 1;
    submittingRef.current = false;
  }
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      submitGenRef.current += 1;
      submittingRef.current = false;
    };
  }, []);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [admitted, setAdmitted] = useState(false);
  const [connectionSlow, setConnectionSlow] = useState(false);
  const [waitingCheckFailed, setWaitingCheckFailed] = useState(false);
  const pendingLock = useRef(false);
  // Once the guest has been in the room, a relay blip (status back to
  // 'connecting') must not raise the Join dialog again over the board — the
  // relay retries with the seat it held, and the modal would trap focus on top
  // of the end-of-session summary when the host closes the room.
  const joinedRef = useRef(false);
  if (isCollaborating) joinedRef.current = true;
  // The name the waiting room was entered with; the re-probe below re-sends it.
  const submittedNameRef = useRef('');

  useHostRoomRejoin({
    enabled: hostReturning,
    linkRoom,
    isCollaborating,
    status,
    seatReplaced,
    authLoading: !!auth?.loading,
    attempt,
    api: { joinSession, resumeInterviewSession, setSessionIdentity, setPhase, setPurpose },
  });

  const probeQuery = useQuery(
    {
      queryKey: ['guest-interview-probe', guestToken, attempt],
      enabled: Boolean(isInterviewLink && !hostReturning && guestToken),
      ...LIVE_QUERY,
      queryFn: async () => {
        // Mint the guest identity before the name form, not after it: the collab
        // tree is keyed on the identity epoch, so a profile appearing mid-join
        // remounted the room and the candidate's typed name with it. A failed mint
        // falls through to the probe — the admission POST retries it below.
        await Promise.resolve()
          .then(() => ensureSignedInRef.current?.())
          .catch(() => null);
        return probePublicInterviewSession(guestToken!);
      },
    },
    runtime.queryClient,
  );

  useEffect(() => {
    if (!isInterviewLink || hostReturning) return;
    if (!guestToken) {
      // Durable interview sessions require a guest token so ended/disabled
      // rooms cannot be rejoined via room code alone. Ephemeral collab rooms
      // (no sessionKind=interview, no token) never reach this gate.
      setPhase('closed');
      return;
    }
    if (probeQuery.isFetching) {
      setPhase('loading');
      return;
    }
    if (probeQuery.isError) {
      setPhase('error');
      return;
    }
    const probe = probeQuery.data;
    if (!probe) return;
    if (probe.kind === 'unreachable') {
      setPhase('error');
      return;
    }
    if (probe.kind === 'closed') {
      setPhase('closed');
      return;
    }
    const s = probe.session;
    setRoom(s.roomCode ?? linkRoom);
    setSessionId(s.id);
    setTitle(s.title || 'Interview');
    setPurpose(s.purpose === 'study' ? 'study' : 'interview');
    setGuestSessionContext(
      {
        title: s.title || null,
        roomCode: s.roomCode ?? linkRoom,
        sessionId: s.id,
      },
      runtime,
    );
    pendingLock.current = !!s.canvasLocked;
    // The latch now belongs to this room: a plain link to another room
    // later in this tab is not this invite.
    bindGuestInviteRoom(s.roomCode ?? linkRoom, runtime);
    // Already latched by useGuestInviteToken, so it can leave the address bar.
    consumeGuestTokenFromUrl();
    setPhase(s.roomCode || linkRoom ? 'name' : 'closed');
  }, [
    isInterviewLink,
    hostReturning,
    guestToken,
    linkRoom,
    probeQuery.data,
    probeQuery.dataUpdatedAt,
    probeQuery.isError,
    probeQuery.isFetching,
    runtime,
  ]);

  useEffect(() => {
    if (!isCollaborating || !pendingLock.current) return;
    pendingLock.current = false;
    setLocked(true);
  }, [isCollaborating, setLocked]);

  const sessionEnded = Boolean(ended || session?.interviewRuntime?.ended);
  useEffect(() => {
    if (joinedRef.current && sessionEnded && phase === 'waiting') {
      setPhase('inactive');
    }
  }, [sessionEnded, phase]);

  const submit = (name: string) => {
    if (!room || submitting || submittingRef.current) return;
    // A reload brings the guest back to this form: it offers the same name.
    rememberGuestName(name);
    // The collab document only admits a guest with an approved participant row,
    // and this is the one call that creates the pending one. It used to be
    // fire-and-forget: a failed POST still joined the room, so the candidate sat
    // behind "waiting for the host" forever against an admit roster that never
    // had a row to show. Join only once the row exists.
    const token = liveTokenRef.current;
    const board = { purpose: purpose ?? 'interview', title, ...(sessionId ? { sessionId } : {}) };
    if (!token) {
      joinSession(room, name, board);
      return;
    }
    submittingRef.current = true;
    const submitGen = ++submitGenRef.current;
    const isActive = () =>
      mountedRef.current && submitGenRef.current === submitGen && liveTokenRef.current === token;
    setSubmitting(true);
    setSubmitError(null);
    setAdmitted(false);
    setConnectionSlow(false);
    setWaitingCheckFailed(false);
    submittedNameRef.current = name;
    // The participant row belongs to a profile, and a first-time visitor who
    // followed the link has none yet: the admission POST answered 401 and the
    // candidate read "couldn't reach the interviewer" with the server up. Mint
    // the guest identity first; a 401 after that is a session that expired
    // between the two calls, so one re-mint and retry covers it.
    const admit = async () => {
      await ensureSignedIn?.();
      if (!isActive()) return null;
      let res = await requestInterviewAdmission(token, name);
      if (!isActive()) return null;
      if (!res.ok && res.status === 401 && ensureSignedIn) {
        await ensureSignedIn();
        if (!isActive()) return null;
        res = await requestInterviewAdmission(token, name);
      }
      return res;
    };
    void admit()
      .then((res) => {
        if (submitGenRef.current === submitGen) submittingRef.current = false;
        if (!isActive() || !res) return;
        setSubmitting(false);
        if (res.ok && res.data?.admissionStatus === 'kicked') {
          setPhase('denied');
          return;
        }
        if (res.ok) {
          // The hub refuses the socket until the host admits the row that was
          // just created, so the join is not over: say so instead of handing
          // the same form back with nothing changed.
          setAdmitted(res.data?.admissionStatus === 'approved');
          joinSession(room, name, board);
          setPhase('waiting');
          return;
        }
        // The link ended or was disabled between the probe and this submit.
        if (res.status === 404) {
          setPhase('closed');
          return;
        }
        // The waiting room holds a bounded number of guests (and the invite
        // routes are rate limited): a seat opens as the host admits people.
        if (res.status === 429) {
          setSubmitError(
            'The waiting room is full right now — try again in a minute, or ask the host to let people in.',
          );
          return;
        }
        if (res.status === 401 || res.status === 403) {
          setSubmitError('This invite could not be verified — ask the host for a fresh link.');
          return;
        }
        setSubmitError('Couldn’t reach the host — try again.');
      })
      .catch(() => {
        if (submitGenRef.current === submitGen) submittingRef.current = false;
        if (!isActive()) return;
        setSubmitting(false);
        setSubmitError('Couldn’t reach the host — try again.');
      });
  };

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // While the host decides, the relay's own reconnects run out (the server
  // answers 403 until approval). Keep asking every few seconds, so admission
  // minutes later still opens the board without a reload.
  const retryRoomRef = useRef(retryRoom);
  retryRoomRef.current = retryRoom;
  const retryConnection = () => retryRoomRef.current?.();
  useEffect(() => {
    if (phase !== 'waiting' || !admitted || isCollaborating) return;
    const timer = window.setTimeout(() => setConnectionSlow(true), 15_000);
    return () => window.clearTimeout(timer);
  }, [phase, admitted, isCollaborating]);
  // `retry` gives the relay a fresh reconnect budget, which is what a relay that
  // gave up needs — but not from a hidden tab nobody is watching, and not for a
  // seat a newer tab took: that tab is evicted in turn, its own gate retries,
  // and the two trade the seat every few seconds.
  useEffect(() => {
    if (phase !== 'waiting' || isCollaborating || seatReplaced) return;
    if (status !== 'error' && status !== 'closed') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') retryRoomRef.current?.();
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [phase, status, isCollaborating, seatReplaced]);

  // The relay only ever says "not yet" (403) while the host decides, so a guest
  // kicked from the waiting room, or whose interview ended, sat on "waiting for
  // the host" forever. Re-ask the server: the same join-request answers kicked
  // (→ access removed) and 404 once the session has ended (→ closed). Both
  // stop this loop and the relay retry above, since the phase leaves 'waiting'.
  //
  // It used to ask every 5 s, hidden or not. Now it backs off to one probe per
  // 30 s while the answer stays the same, and a hidden tab skips the probe and
  // sends it on return. It does not give up: the host can still admit the guest
  // an hour in, and the same probe is what notices a kick after joining.
  const waitingPollStateRef = useRef<{
    failures: number;
    delay: number;
    lastAnswer: string | undefined;
    dueWhileHidden: boolean;
    inFlight: boolean;
  }>({
    failures: 0,
    delay: WAITING_ROOM_POLL_MS,
    lastAnswer: undefined,
    dueWhileHidden: false,
    inFlight: false,
  });
  const waitingPollEnabled = Boolean(
    phase === 'waiting' && !isCollaborating && liveTokenRef.current && submittedNameRef.current,
  );
  const waitingPollGenRef = useRef(0);
  const queryClient = runtime.queryClient;

  useEffect(() => {
    if (!waitingPollEnabled) {
      waitingPollStateRef.current = {
        failures: 0,
        delay: WAITING_ROOM_POLL_MS,
        lastAnswer: undefined,
        dueWhileHidden: false,
        inFlight: false,
      };
      return;
    }
    const token = liveTokenRef.current!;
    const name = submittedNameRef.current;
    const pollKey = ['guest-admission-poll', token, name] as const;
    const pollGen = ++waitingPollGenRef.current;
    const isCurrent = () => waitingPollGenRef.current === pollGen;
    let timer: number | undefined;
    const schedule = () => {
      if (!isCurrent()) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        if (!isCurrent()) return;
        if (document.visibilityState === 'hidden') {
          waitingPollStateRef.current.dueWhileHidden = true;
          return;
        }
        probe();
      }, waitingPollStateRef.current.delay);
    };
    const next = (answer?: string) => {
      const state = waitingPollStateRef.current;
      state.delay =
        answer !== undefined && state.lastAnswer !== undefined && answer !== state.lastAnswer
          ? WAITING_ROOM_POLL_MS
          : Math.min(Math.round(state.delay * WAITING_ROOM_BACKOFF), WAITING_ROOM_MAX_POLL_MS);
      if (answer !== undefined) state.lastAnswer = answer;
      schedule();
    };
    const probe = () => {
      const state = waitingPollStateRef.current;
      if (state.inFlight || !isCurrent()) return;
      state.inFlight = true;
      void queryClient
        .fetchQuery({
          queryKey: pollKey,
          staleTime: 0,
          gcTime: 0,
          retry: false,
          queryFn: () => requestInterviewAdmission(token, name),
        })
        .then(
          (res) => {
            state.inFlight = false;
            if (!isCurrent()) return;
            if (res.ok) {
              state.failures = 0;
              setWaitingCheckFailed(false);
              if (res.data?.admissionStatus === 'approved') setAdmitted(true);
            } else if (res.status !== 404) {
              state.failures += 1;
              if (state.failures >= 2) setWaitingCheckFailed(true);
            }
            if (res.ok && res.data?.admissionStatus === 'kicked') {
              setPhase('denied');
              return;
            }
            // A guest who was already in the room gets the end-of-session
            // summary when the host closes it; the gate must not stack a
            // "closed" card on top of that, and must stop polling/reconnecting.
            if (!res.ok && res.status === 404) {
              setPhase(joinedRef.current ? 'inactive' : 'closed');
              return;
            }
            next(res.ok ? (res.data?.admissionStatus ?? 'ok') : undefined);
          },
          () => {
            state.inFlight = false;
            if (!isCurrent()) return;
            state.failures += 1;
            if (state.failures >= 2) setWaitingCheckFailed(true);
            next();
          },
        );
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' || !waitingPollStateRef.current.dueWhileHidden) {
        return;
      }
      waitingPollStateRef.current.dueWhileHidden = false;
      probe();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    schedule();
    return () => {
      waitingPollGenRef.current += 1;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void queryClient.cancelQueries({ queryKey: pollKey });
    };
  }, [waitingPollEnabled, queryClient]);

  // Once in the room the gate stays out of the way through relay blips — except
  // for a kick: the hub drops the seat, the relay retries 403 forever, and the
  // guest used to be left on an empty prep board with a "Connecting…" pill.
  if ((isCollaborating || joinedRef.current) && phase !== 'inactive' && phase !== 'denied') {
    return {
      phase: 'inactive',
      title,
      purpose,
      submit,
      submitting,
      submitError,
      retry,
      admitted,
      connectionSlow,
      waitingCheckFailed,
      retryConnection,
      restoringHost: hostReturning,
    };
  }

  return {
    phase,
    title,
    purpose,
    submit,
    submitting,
    submitError,
    retry,
    admitted,
    connectionSlow,
    waitingCheckFailed,
    retryConnection,
    restoringHost: hostReturning,
  };
}
