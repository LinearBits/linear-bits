/**
 * Unified Yjs collab hook — shadow dual-write (Phase A/B) or transport (Phase D).
 * Hocuspocus provider is lazy-loaded so solo canvas sessions avoid the collab chunk.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import type { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider';
import type { CanvasDoc } from '../protocol/collabProtocol';
import type { SubDocSnapshot } from '../protocol/subdocProtocol';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { writeCanvasGraph, type CanvasGraph } from './yjsCanvasBinding';
import {
  hocuspocusUrl,
  isYjsSubdocShadowEnabled,
  resolveYjsCollabMode,
  type YjsCollabMode,
  type YjsCollabStatus,
} from './yjsConfig';
import { seedYjsCanvasDoc } from './yjsCanvasDoc';
import { hasJoinedRoom, rememberJoinedRoom } from './joinedRooms';
import { seedYjsSubdocs } from './yjsSubdocBinding';

/** Re-mint cadence while the host has not admitted the guest yet. */
const ADMISSION_RETRY_MS = 5000;
/** Bounded so a guest nobody admits stops asking (~30 minutes of waiting room). */
const ADMISSION_MAX_RETRIES = 360;
const HIDDEN_RETRY_GRACE_MS = 30_000;
const MAX_VISIBLE_CONNECT_ATTEMPTS = 5;
/**
 * Re-mint cadence while the host keeps the board locked. Short at first: the
 * unlock reaches this tab over the relay a moment before the stored flag the
 * mint reads is saved, so the first re-mint after an unlock can still be refused.
 */
const LOCKED_RETRY_BASE_MS = 1000;
const LOCKED_RETRY_MAX_MS = 30_000;
/** Bounded like the waiting room (~1 hour at the capped cadence). */
const LOCKED_MAX_RETRIES = 120;
/**
 * Rebuild cadence after the server closed the document or refused the handshake
 * on a socket that stayed open. Bounded: a server that keeps refusing a freshly
 * minted token is not going to stop, and Retry stays available.
 */
const RECOVERY_RETRY_BASE_MS = 500;
const RECOVERY_RETRY_MAX_MS = 15_000;
const RECOVERY_MAX_ATTEMPTS = 8;

/**
 * The mint itself was unavailable (network, 429, a 5xx), as opposed to refused.
 * An API outage looks like this for every room at once, and the relay closes
 * their sockets while it lasts; it ends on its own, so it is retried at the
 * capped cadence for as long as it lasts instead of within the bounded budget.
 */
function isTransientMintFailure(status: number): boolean {
  return status === 0 || status === 429 || status >= 500;
}
/** How long a rebuilt connection has to hold before its failures stop counting. */
const RECOVERY_STABLE_MS = 10_000;

/** 403 raised by the interview waiting room, as opposed to a locked canvas. */
function isAdmissionError(status: number, error: string): boolean {
  return status === 403 && /approval/i.test(error);
}

/** 403 raised while the host has the interview board locked. */
function isLockedError(status: number, error: string): boolean {
  return status === 403 && /locked/i.test(error);
}

/**
 * 403 raised once the host removed this guest. Terminal, unlike the waiting
 * room: the server answers it until the session ends, so re-minting only
 * promised an auto-join that never came.
 */
function isKickedError(status: number, error: string): boolean {
  return status === 403 && /removed/i.test(error);
}

/**
 * 404 from the mint for an interview document: the session no longer resolves
 * to a live document — an interview reviewed after it ended. Terminal and
 * expected: the board shows the saved state, and "sync is offline, retry"
 * would be the wrong story. A freeform room's 404 (an unknown or too-short
 * code) is no interview at all, and must not read "Interview ended".
 */
function isEndedError(status: number, roomId: string): boolean {
  return status === 404 && roomId.startsWith('interview:');
}

/** Capped exponential backoff; `attempt` counts from 0. */
export function collabRetryDelayMs(attempt: number, baseMs: number, maxMs: number): number {
  return Math.min(baseMs * 2 ** Math.min(Math.max(0, attempt), 20), maxMs);
}

type MintRefusal = 'admission' | 'locked' | 'kicked' | 'ended';

/**
 * The persistence banner for a relay stateless signal: its copy for
 * `persistence-error`, null (clear it) for `persistence-recovered`, undefined
 * for any other message. A board over the relay's size ceiling is not retried,
 * so it says what the people in the room have to do instead.
 */
function persistenceSignalMessage(signal: {
  type?: unknown;
  reason?: unknown;
}): string | null | undefined {
  if (signal.type === 'persistence-recovered') return null;
  if (signal.type !== 'persistence-error') return undefined;
  if (signal.reason === 'document-too-large') {
    return 'This board is too large to save. Remove some content (large pastes or panels) and saving resumes.';
  }
  return 'Cloud persistence is temporarily unavailable. Keep this room open while automatic retries continue.';
}

/** Empty collab tokens are a local-dev escape hatch only. Production must refuse. */
export function acceptOptionalCollabToken(
  optional: boolean | undefined,
  isDev = import.meta.env.DEV,
): boolean {
  return optional === true && isDev;
}

export interface UseYjsCanvasCollabOptions {
  roomId: string | null;
  isCollaborating: boolean;
  isHost: boolean;
  /** Interview invite token — required for guests, who are not the session owner. */
  guestToken?: string;
  /**
   * The host has the interview board locked (guests only). The server refuses a
   * locked guest a document token; the flag turning false is the cue to ask again.
   */
  locked?: boolean;
}

export interface UseYjsCanvasCollabResult {
  doc: Y.Doc | null;
  mode: YjsCollabMode;
  status: YjsCollabStatus;
  /**
   * The server's copy of this room has been merged into `doc` at least once.
   * Writing before that is what forks a document: a map created locally and the
   * one the server already holds under the same key do not merge — one replaces
   * the other. It stays true across a dropped connection, because edits made on
   * top of a synced document do merge when the connection returns.
   */
  synced: boolean;
  /**
   * This device synced this room's document before (a reload, a second tab):
   * boards wait for the room instead of staging on the device copy, which
   * only ever seeds a new room.
   */
  rejoin: boolean;
  /** Disconnected because the interview host has not admitted this guest yet. */
  admissionPending: boolean;
  /** Disconnected because the host has the board locked; reconnects on unlock. */
  lockPending: boolean;
  /** The host removed this guest from the interview. Nothing reconnects it. */
  kicked: boolean;
  /** The session has ended: there is no live document to join, only the saved board. */
  ended: boolean;
  /** Durable storage failed while the live CRDT room remains connected. */
  persistenceError: string | null;
  /** Restart a bounded transport connection attempt after automatic retries stop. */
  retry: () => void;
  mirrorSnapshots: (canvas: CanvasDoc, subDocs?: Record<string, SubDocSnapshot>) => void;
  writeGraph: (graph: CanvasGraph) => void;
}

export function useYjsCanvasCollab({
  roomId,
  isCollaborating,
  isHost,
  guestToken,
  locked = false,
}: UseYjsCanvasCollabOptions): UseYjsCanvasCollabResult {
  const mode = resolveYjsCollabMode({ isCollaborating, isHost });
  const docRef = useRef<Y.Doc | null>(null);
  const mirrorRef = useRef<(canvas: CanvasDoc, subDocs?: Record<string, SubDocSnapshot>) => void>(
    () => {},
  );
  const writeRef = useRef<(graph: CanvasGraph) => void>(() => {});
  const retryRef = useRef<() => void>(() => {});
  const unlockedRef = useRef<() => void>(() => {});
  const [status, setStatus] = useState<YjsCollabStatus>('idle');
  const [admissionPending, setAdmissionPending] = useState(false);
  const [lockPending, setLockPending] = useState(false);
  const [kicked, setKicked] = useState(false);
  const [ended, setEnded] = useState(false);
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [docState, setDocState] = useState<Y.Doc | null>(null);
  // Held as the document itself, so "synced" can never be read off one room's
  // document and applied to the next one's.
  const [syncedDoc, setSyncedDoc] = useState<Y.Doc | null>(null);
  // Read when the room is entered, before this visit's first sync records it.
  const rejoin = useMemo(() => mode === 'transport' && hasJoinedRoom(roomId), [mode, roomId]);

  useEffect(() => {
    setAdmissionPending(false);
    setLockPending(false);
    setKicked(false);
    setEnded(false);
    setPersistenceError(null);
    if (mode === 'off' || !roomId) {
      docRef.current = null;
      mirrorRef.current = () => {};
      writeRef.current = () => {};
      setDocState(null);
      setStatus('idle');
      return;
    }

    const wsUrl = hocuspocusUrl();
    // Transport without a WS URL is a misconfig — don't expose a live doc peers treat as wired.
    if (mode === 'transport' && !wsUrl) {
      docRef.current = null;
      mirrorRef.current = () => {};
      writeRef.current = () => {};
      setDocState(null);
      setStatus('idle');
      return;
    }

    let cancelled = false;
    const roomLifetime = new AbortController();
    let provider: HocuspocusProvider | null = null;
    let socketProvider: HocuspocusProviderWebsocket | null = null;
    let remintTimer: ReturnType<typeof setTimeout> | null = null;
    let stableTimer: ReturnType<typeof setTimeout> | null = null;
    let hiddenRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let retriesPausedForVisibility = false;
    /**
     * A re-mint (the admission or lock poll) that came due while the tab was
     * hidden. It runs when the tab is shown again instead of ticking a hidden
     * tab through the mint endpoint every few seconds.
     */
    let remintOnResume = false;
    /** What a tab coming back from hidden does; the transport block below replaces it. */
    let resumeConnection = () => connectSocket();
    /**
     * The socket spent its connect attempts and stopped: the room is offline
     * (`failed`), not reconnecting, until Retry, the network coming back or
     * this tab being shown again starts it once more.
     */
    let gaveUp = false;
    /** Starts a stopped transport again; the transport block below sets it. */
    let wakeTransport = () => {};
    /** Removes the leave-page guard the transport block installs. */
    let removeUnloadGuard = () => {};
    const onOnline = () => wakeTransport();
    window.addEventListener('online', onOnline);
    // A start that ran out of attempts is reported by the socket wrapper below.
    const connectSocket = () => {
      const socket = socketProvider;
      if (!socket || cancelled || retriesPausedForVisibility) return;
      setStatus('connecting');
      void socket.connect().catch(() => undefined);
    };
    const onVisibilityChange = () => {
      if (hiddenRetryTimer) clearTimeout(hiddenRetryTimer);
      hiddenRetryTimer = null;
      if (document.visibilityState === 'hidden') {
        hiddenRetryTimer = setTimeout(() => {
          hiddenRetryTimer = null;
          if (document.visibilityState !== 'hidden' || cancelled) return;
          const socket = socketProvider;
          if (socket?.webSocket?.readyState === WebSocket.OPEN) return;
          retriesPausedForVisibility = true;
          socket?.disconnect();
        }, HIDDEN_RETRY_GRACE_MS);
        return;
      }
      if (cancelled) return;
      if (retriesPausedForVisibility) {
        retriesPausedForVisibility = false;
        resumeConnection();
      } else if (gaveUp) {
        wakeTransport();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    onVisibilityChange();
    const doc = new Y.Doc();

    // Re-attachable: a guest waiting on host admission is detached below and has
    // to be wired back up when the re-mint finally succeeds.
    const attachDoc = () => {
      docRef.current = doc;
      mirrorRef.current = (canvas, subDocs) => {
        seedYjsCanvasDoc(doc, canvas);
        if (isYjsSubdocShadowEnabled() && subDocs) seedYjsSubdocs(doc, subDocs);
      };
      writeRef.current = (graph) => {
        writeCanvasGraph(doc, graph);
      };
      setDocState(doc);
    };

    attachDoc();
    setStatus('connecting');

    if (wsUrl) {
      // A doc with no transport looks live to every consumer (sub-docs, frame
      // comments), so they write into it instead of falling back to the relay
      // and the whole session's edits are lost at reload. Detach it instead.
      const detachDoc = () => {
        docRef.current = null;
        mirrorRef.current = () => {};
        writeRef.current = () => {};
        setDocState(null);
        setStatus('disconnected');
      };

      const requestToken = async (): Promise<{
        token?: string;
        optional: boolean;
        refusal?: MintRefusal;
        transient?: boolean;
      }> => {
        try {
          const { mintCollabToken } = await import('@/platform/api/learningApi');
          if (roomLifetime.signal.aborted) return { optional: false };
          const result = await mintCollabToken(roomId, guestToken, roomLifetime.signal);
          if (!result.ok) {
            const refusal: MintRefusal | undefined = isEndedError(result.status, roomId)
              ? 'ended'
              : isKickedError(result.status, result.error)
                ? 'kicked'
                : isAdmissionError(result.status, result.error)
                  ? 'admission'
                  : isLockedError(result.status, result.error)
                    ? 'locked'
                    : undefined;
            if (refusal) return { optional: false, refusal };
            return isTransientMintFailure(result.status)
              ? { optional: false, transient: true }
              : { optional: false };
          }
          const token = result.data?.token?.trim();
          return {
            ...(token ? { token } : {}),
            optional: acceptOptionalCollabToken(result.data?.optional),
          };
        } catch (err) {
          if (roomLifetime.signal.aborted) return { optional: false };
          if (import.meta.env.DEV) {
            console.error('[yjs-collab] collab token mint failed', err);
          }
          // The log above is DEV-only, so a mint that throws in production — the
          // API chunk 404ing on a stale deploy, or the network dropping — reads as
          // an ordinary `disconnected` session with nothing to explain it.
          reportCrash(err, { where: 'yjs-collab-token-mint', extra: { mode } });
          return { optional: false, transient: true };
        }
      };
      let pendingMint: ReturnType<typeof requestToken> | null = null;
      const mintToken = () => {
        if (pendingMint) return pendingMint;
        pendingMint = requestToken().finally(() => {
          pendingMint = null;
        });
        return pendingMint;
      };

      let admissionRetries = 0;
      let lockedRetries = 0;
      let recoveries = 0;
      /** The last mint was refused for the board lock (even once retries are spent). */
      let lockRefused = false;
      let terminalRefusal = false;
      /** Whether `doc` has ever held the server's state; it is never detached after that. */
      let everSynced = false;
      /** The latest mint was unavailable rather than refused (see isTransientMintFailure). */
      let mintUnavailable = false;
      /** The current transport has synced and not dropped since. */
      let live = false;
      /**
       * Edits made on the synced document while no transport carried them. They
       * exist only in this tab's memory until the next sync sends them, so
       * leaving the page asks first instead of dropping them without a word.
       */
      let offlineEdits = false;
      const onDocUpdate = (_update: Uint8Array, origin: unknown) => {
        if (origin === provider || !everSynced || live) return;
        offlineEdits = true;
      };
      const onBeforeUnload = (event: BeforeUnloadEvent) => {
        if (mode !== 'transport') return;
        if (!offlineEdits && !provider?.hasUnsyncedChanges) return;
        event.preventDefault();
        // Older browsers show the prompt only for a set returnValue.
        event.returnValue = '';
      };
      doc.on('update', onDocUpdate);
      window.addEventListener('beforeunload', onBeforeUnload);
      removeUnloadGuard = () => {
        doc.off('update', onDocUpdate);
        window.removeEventListener('beforeunload', onBeforeUnload);
      };
      /** Bumped whenever the transport is replaced, so a superseded one cannot report. */
      let transportGen = 0;

      const clearRemint = () => {
        if (remintTimer) clearTimeout(remintTimer);
        remintTimer = null;
      };
      // The provider and its socket only; `doc` outlives every transport of the room.
      const dropTransport = () => {
        transportGen += 1;
        live = false;
        if (stableTimer) clearTimeout(stableTimer);
        stableTimer = null;
        provider?.destroy();
        provider = null;
        socketProvider?.destroy();
        socketProvider = null;
      };
      const scheduleConnect = (delayMs: number) => {
        clearRemint();
        remintTimer = setTimeout(() => {
          remintTimer = null;
          if (retriesPausedForVisibility) {
            remintOnResume = true;
            return;
          }
          connect();
        }, delayMs);
      };
      resumeConnection = () => {
        if (remintOnResume) {
          remintOnResume = false;
          connect();
          return;
        }
        connectSocket();
      };

      /**
       * The server closed this document or refused its handshake while the
       * websocket stayed open (a board lock revokes a guest that way). The
       * provider never asks again on its own and `socket.connect()` returns at
       * once on an open socket, so the only way back is a new transport behind a
       * newly minted token. The document itself is kept: what it holds merges.
       */
      const recover = () => {
        if (cancelled) return;
        dropTransport();
        setStatus('disconnected');
        if (recoveries >= RECOVERY_MAX_ATTEMPTS && !mintUnavailable) return;
        const delay =
          recoveries === 0
            ? 0
            : collabRetryDelayMs(recoveries - 1, RECOVERY_RETRY_BASE_MS, RECOVERY_RETRY_MAX_MS);
        recoveries += 1;
        scheduleConnect(delay);
      };

      /**
       * A mint that yielded no token and was not told auth is optional. Shared
       * by the connect path and the provider's own token() callback, so a
       * refusal on a re-mint (the host locked the board while this socket was
       * reconnecting) lands in the same waiting state as one on a first mint
       * instead of being sent to the server as '' and burning a recovery.
       */
      const onMintRefused = (collabAuth: { refusal?: MintRefusal; transient?: boolean }) => {
        // A document that never synced goes with the transport (see
        // detachDoc). One that did stays: its consumers keep writing into
        // it, and those edits merge when a later mint succeeds.
        if (everSynced) setStatus('disconnected');
        else detachDoc();
        lockRefused = collabAuth.refusal === 'locked';
        terminalRefusal = collabAuth.refusal === 'kicked' || collabAuth.refusal === 'ended';
        // The interview waiting room and a locked board are the recoverable
        // refusals: the host admits or unlocks from a control this tab never
        // hears about directly, so re-mint on a slow, bounded schedule
        // instead of stranding the guest until they reload.
        if (collabAuth.refusal === 'admission') {
          setKicked(false);
          if (admissionRetries < ADMISSION_MAX_RETRIES) {
            setAdmissionPending(true);
            admissionRetries += 1;
            scheduleConnect(ADMISSION_RETRY_MS);
          } else {
            // Retries spent: no re-mint is scheduled anymore, so stop the
            // banner from promising auto-join — the generic sync-offline
            // copy ("reload to reconnect") is the honest state now.
            setAdmissionPending(false);
          }
        } else if (collabAuth.refusal === 'locked') {
          setAdmissionPending(false);
          setKicked(false);
          if (lockedRetries < LOCKED_MAX_RETRIES) {
            setLockPending(true);
            scheduleConnect(
              collabRetryDelayMs(lockedRetries, LOCKED_RETRY_BASE_MS, LOCKED_RETRY_MAX_MS),
            );
            lockedRetries += 1;
          } else {
            setLockPending(false);
          }
        } else if (collabAuth.refusal === 'kicked') {
          // Terminal: no poll, no auto-join promise. Retry stays wired for an
          // explicit click, which asks the server once more and lands here again.
          setAdmissionPending(false);
          setLockPending(false);
          setKicked(true);
        } else if (collabAuth.refusal === 'ended') {
          // Terminal and expected (debrief of an ended interview): nothing to
          // reconnect to, so no recovery is scheduled and no retry is offered.
          setAdmissionPending(false);
          setLockPending(false);
          setKicked(false);
          setEnded(true);
        } else if (
          everSynced
            ? collabAuth.transient || recoveries < RECOVERY_MAX_ATTEMPTS
            : collabAuth.transient && recoveries < RECOVERY_MAX_ATTEMPTS
        ) {
          // A live session whose re-mint failed (network, a 5xx): unlike a
          // refused first mint this one has unsent work behind it. An
          // unavailable API is waited out at the capped cadence, unbounded.
          // A first mint that failed the same way (an API blip as the
          // candidate joins) gets the bounded budget: nothing else asked
          // again, and the board never synced until someone pressed Retry.
          scheduleConnect(
            collabRetryDelayMs(recoveries, RECOVERY_RETRY_BASE_MS, RECOVERY_RETRY_MAX_MS),
          );
          recoveries += 1;
        }
      };

      const connect = () => {
        if (cancelled) return;
        terminalRefusal = false;
        gaveUp = false;
        clearRemint();
        dropTransport();
        const gen = transportGen;
        const current = () => !cancelled && gen === transportGen;
        void Promise.all([import('@hocuspocus/provider'), mintToken()])
          .then(
            ([
              { HocuspocusProvider: Provider, HocuspocusProviderWebsocket: Socket },
              collabAuth,
            ]) => {
              if (!current()) return;
              mintUnavailable = !!collabAuth.transient;
              // A failed mint used to fall through and connect anonymously: in
              // production, where HOCUSPOCUS_AUTH_SECRET is set, the server then fails
              // the handshake closed and the learner watched `connecting` flip to
              // `disconnected` with no reason. Only skip the token when the server
              // explicitly said auth is optional (local dev, secret unset).
              if (!collabAuth.token && !collabAuth.optional) {
                onMintRefused(collabAuth);
                return;
              }
              lockRefused = false;
              setAdmissionPending(false);
              setLockPending(false);
              setKicked(false);
              setEnded(false);
              // No-ops on the first attempt; after an admission wait they undo the detach.
              attachDoc();
              setStatus('connecting');
              // Handed over as a function, not a string: the provider re-sends the
              // token on every socket open, and collab tokens expire (~30min), so a
              // captured string authenticates a post-TTL reconnect with a dead
              // credential and the session desyncs for good. The first handshake
              // reuses the mint that gated the connect above; later ones re-mint.
              let firstToken = collabAuth.token;
              const socket = new Socket({
                url: wsUrl,
                autoConnect: false,
                maxAttempts: MAX_VISIBLE_CONNECT_ATTEMPTS,
              });
              // The socket restarts its own attempts after a drop and stops
              // after MAX_VISIBLE_CONNECT_ATTEMPTS, which only the start's
              // promise says. Every start, its own included, goes through
              // here, so a room that stopped reads as offline instead of
              // "reconnecting" forever. A start replaced by a newer one (or
              // aborted by a disconnect) settles without reporting.
              const startSocket = socket.connect.bind(socket);
              let starts = 0;
              socket.connect = () => {
                const start = ++starts;
                gaveUp = false;
                return startSocket().then(
                  () => undefined,
                  () => {
                    if (!current() || start !== starts || socketProvider !== socket) return;
                    gaveUp = true;
                    setStatus('failed');
                  },
                );
              };
              // A stopped socket's last close lands after the start gave up.
              const socketDown = () => {
                live = false;
                setStatus(gaveUp ? 'failed' : 'disconnected');
              };
              const next = new Provider({
                websocketProvider: socket,
                name: roomId,
                document: doc,
                // Presence rides the relay, so nothing reads Yjs awareness. Left
                // on, each transport ran its 3 s check timer, re-broadcast its
                // state every 15 s for the server to fan out to every peer, and
                // left a `destroy` listener on this long-lived document per
                // rebuild (recovery, admission, lock re-mints), keeping each
                // dead Awareness alive until the room was left.
                awareness: null,
                token: async () => {
                  const cached = firstToken;
                  firstToken = undefined;
                  if (cached) return cached;
                  const minted = await mintToken();
                  if (!current()) return '';
                  mintUnavailable = !!minted.transient;
                  if (minted.token) return minted.token;
                  if (minted.optional) return '';
                  // A refusal on a reconnect's re-mint: the board was locked or
                  // the seat removed while the socket was down. Sending '' made
                  // the server fail the handshake, which `recover` then rebuilt
                  // behind yet another refused mint — one bounded recovery spent
                  // per socket reopen. Drop this transport and go to the waiting
                  // state directly; the provider is destroyed, so the '' handed
                  // back is never sent.
                  dropTransport();
                  onMintRefused(minted);
                  return '';
                },
                // The socket reopened on its own after a drop: the handshake and
                // sync are under way again, so the room is no longer "offline".
                onConnect: () => {
                  if (!current()) return;
                  gaveUp = false;
                  setStatus('connecting');
                },
                onSynced: () => {
                  if (!current()) return;
                  everSynced = true;
                  live = true;
                  // The sync handshake sends what the server lacks, offline edits included.
                  offlineEdits = false;
                  admissionRetries = 0;
                  lockedRetries = 0;
                  // Not reset here: a server that syncs and then closes the
                  // document again would otherwise be rebuilt in a tight loop.
                  if (stableTimer) clearTimeout(stableTimer);
                  stableTimer = setTimeout(() => {
                    stableTimer = null;
                    recoveries = 0;
                  }, RECOVERY_STABLE_MS);
                  rememberJoinedRoom(roomId);
                  setSyncedDoc(doc);
                  setStatus('connected');
                },
                // Fires for a dropped websocket and for a document the server closed
                // on a websocket it kept. The socket reopens the first by itself.
                onClose: () => {
                  if (!current()) return;
                  if (socket.webSocket?.readyState === WebSocket.OPEN) recover();
                  else socketDown();
                },
                onDisconnect: () => {
                  if (current()) socketDown();
                },
                // The server answers a refused token on the open socket and then
                // waits; without this the room sat on `connecting` for good.
                onAuthenticationFailed: () => {
                  if (current()) recover();
                },
                onStateless: ({ payload }: { payload: string }) => {
                  if (!current()) return;
                  try {
                    const message = persistenceSignalMessage(
                      JSON.parse(payload) as { type?: unknown; reason?: unknown },
                    );
                    if (message !== undefined) setPersistenceError(message);
                  } catch {
                    // Other stateless room messages are outside this transport contract.
                  }
                },
              } as unknown as ConstructorParameters<typeof Provider>[0]);
              next.attach();
              provider = next;
              socketProvider = socket;
              if (retriesPausedForVisibility) socket.disconnect();
              else connectSocket();
            },
          )
          // Without this the provider chunk failing to load (offline, stale deploy,
          // blocked CDN) left the UI reporting `connecting` forever, with an
          // unhandled rejection as the only trace.
          .catch((err) => {
            if (import.meta.env.DEV) {
              console.error('[yjs-collab] provider setup failed', err);
            }
            // Same DEV-only blind spot: this catch is the whole reason a room
            // silently drops to solo, and nothing else records that it happened.
            reportCrash(err, { where: 'yjs-collab-provider-setup', extra: { mode } });
            if (current()) {
              gaveUp = true;
              if (!everSynced) detachDoc();
              // Distinct from a later socket drop so the room banner can name
              // "edits are not leaving this tab" instead of a generic disconnect.
              setStatus('failed');
            }
          });
      };

      // Retry is a real reconnect from every stopped state. A websocket that is
      // down only needs reopening — the provider authenticates again, with a new
      // token, when it opens. Everything else (a refused mint that left no
      // transport, or an open websocket whose document was closed or refused)
      // is rebuilt from a new mint.
      retryRef.current = () => {
        if (cancelled) return;
        admissionRetries = 0;
        lockedRetries = 0;
        recoveries = 0;
        if (retriesPausedForVisibility) {
          remintOnResume = true;
          return;
        }
        const socket = socketProvider;
        if (provider && socket && socket.webSocket?.readyState !== WebSocket.OPEN) {
          connectSocket();
          return;
        }
        connect();
      };
      unlockedRef.current = () => {
        if (cancelled || !lockRefused) return;
        lockedRetries = 0;
        connect();
      };
      // The socket gives up after a few attempts, and an outage longer than
      // that left the room offline for good — edits piling up in this tab —
      // until a reload or a Retry click, though the network came back. The
      // network returning, or a stopped room's tab being shown, tries again.
      wakeTransport = () => {
        if (cancelled || retriesPausedForVisibility || pendingMint || terminalRefusal) return;
        if (socketProvider?.webSocket?.readyState === WebSocket.OPEN) return;
        retryRef.current();
      };

      connect();
    } else {
      // Shadow mode can keep a local doc without a provider.
      setStatus('idle');
    }

    return () => {
      cancelled = true;
      roomLifetime.abort();
      if (remintTimer) clearTimeout(remintTimer);
      remintTimer = null;
      if (stableTimer) clearTimeout(stableTimer);
      stableTimer = null;
      if (hiddenRetryTimer) clearTimeout(hiddenRetryTimer);
      hiddenRetryTimer = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      removeUnloadGuard();
      provider?.destroy();
      provider = null;
      socketProvider?.destroy();
      socketProvider = null;
      retryRef.current = () => {};
      unlockedRef.current = () => {};
      doc.destroy();
      docRef.current = null;
      setDocState(null);
      setSyncedDoc(null);
      mirrorRef.current = () => {};
      writeRef.current = () => {};
      setStatus('idle');
    };
    // guestToken participates so a token arriving after mount retries the mint;
    // hosts never pass one, so their provider is not torn down by this.
  }, [mode, roomId, guestToken]);

  // Not an effect dependency above: the lock flipping must not rebuild the
  // document, only wake a guest the server last refused for it.
  useEffect(() => {
    if (!locked) unlockedRef.current();
  }, [locked]);

  const synced = syncedDoc !== null && syncedDoc === docState;

  // `kicked` is only known from a refused mint, so leaving the room clears it
  // with the rest of the transport state in the effect above.

  const mirrorSnapshots = useCallback(
    (canvas: CanvasDoc, subDocs?: Record<string, SubDocSnapshot>) => {
      mirrorRef.current(canvas, subDocs);
    },
    [],
  );

  const writeGraph = useCallback((graph: CanvasGraph) => {
    writeRef.current(graph);
  }, []);

  const retry = useCallback(() => retryRef.current(), []);

  // The context value: the bridge re-renders on every relay state frame, and a
  // fresh object here re-rendered every Yjs consumer with it.
  return useMemo(
    () => ({
      doc: docState,
      mode,
      status,
      synced,
      rejoin,
      admissionPending,
      lockPending,
      kicked,
      ended,
      persistenceError,
      retry,
      mirrorSnapshots,
      writeGraph,
    }),
    [
      docState,
      mode,
      status,
      synced,
      rejoin,
      admissionPending,
      lockPending,
      kicked,
      ended,
      persistenceError,
      retry,
      mirrorSnapshots,
      writeGraph,
    ],
  );
}
