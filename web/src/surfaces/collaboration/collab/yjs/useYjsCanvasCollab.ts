/**
 * Unified Yjs collab hook — shadow dual-write (Phase A/B) or transport (Phase D).
 * Hocuspocus provider is lazy-loaded so solo canvas sessions avoid the collab chunk.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import type { HocuspocusProvider, HocuspocusProviderWebsocket } from '@hocuspocus/provider';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { CanvasDoc } from '../protocol/collabProtocol';
import type { SubDocSnapshot } from '../protocol/subdocProtocol';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { writeCanvasGraph, type CanvasGraph } from './yjsCanvasBinding';
import {
  hocuspocusUrl,
  isYjsSubdocShadowEnabled,
  resolveYjsCollabMode,
  type YjsCollabStatus,
} from './yjsConfig';
import { seedYjsCanvasDoc } from './yjsCanvasDoc';
import { hasJoinedRoom, rememberJoinedRoom } from './joinedRooms';
import { seedYjsSubdocs } from './yjsSubdocBinding';
import {
  acceptOptionalCollabToken,
  collabJitteredRetryDelayMs,
  collabRetryDelayMs,
  persistenceSignalMessage,
  type MintRefusal,
} from './yjsCollabErrors';
import {
  ADMISSION_MAX_RETRIES,
  ADMISSION_RETRY_MS,
  HIDDEN_RETRY_GRACE_MS,
  LOCKED_MAX_RETRIES,
  LOCKED_RETRY_BASE_MS,
  LOCKED_RETRY_MAX_MS,
  MAX_VISIBLE_CONNECT_ATTEMPTS,
  RECOVERY_MAX_ATTEMPTS,
  RECOVERY_RETRY_BASE_MS,
  RECOVERY_RETRY_MAX_MS,
  RECOVERY_STABLE_MS,
  createCollabTokenMinter,
  type UseYjsCanvasCollabOptions,
  type UseYjsCanvasCollabResult,
} from './yjsCollabTokenMint';

export {
  acceptOptionalCollabToken,
  collabRetryDelayMs,
  type UseYjsCanvasCollabOptions,
  type UseYjsCanvasCollabResult,
};

export function useYjsCanvasCollab({
  roomId,
  isCollaborating,
  isHost,
  guestToken,
  locked = false,
}: UseYjsCanvasCollabOptions): UseYjsCanvasCollabResult {
  const runtime = useAppRuntime();
  const mode = resolveYjsCollabMode({ isCollaborating, isHost });
  const roomGenRef = useRef(0);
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
  const [syncedDoc, setSyncedDoc] = useState<Y.Doc | null>(null);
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
    if (mode === 'transport' && !wsUrl) {
      docRef.current = null;
      mirrorRef.current = () => {};
      writeRef.current = () => {};
      setDocState(null);
      setStatus('idle');
      return;
    }

    const roomGen = ++roomGenRef.current;
    const isStale = () => roomGenRef.current !== roomGen;
    const tokenKey = ['yjs-collab-token', mode, roomId, guestToken ?? null] as const;
    let provider: HocuspocusProvider | null = null;
    let socketProvider: HocuspocusProviderWebsocket | null = null;
    let remintTimer: ReturnType<typeof setTimeout> | null = null;
    let stableTimer: ReturnType<typeof setTimeout> | null = null;
    let hiddenRetryTimer: ReturnType<typeof setTimeout> | null = null;
    let retriesPausedForVisibility = false;
    let remintOnResume = false;
    let resumeConnection = () => connectSocket();
    let gaveUp = false;
    let wakeTransport = () => {};
    let removeUnloadGuard = () => {};
    const onOnline = () => wakeTransport();
    window.addEventListener('online', onOnline);
    const connectSocket = () => {
      const socket = socketProvider;
      if (!socket || isStale() || retriesPausedForVisibility) return;
      setStatus('connecting');
      void socket.connect().catch(() => undefined);
    };
    const onVisibilityChange = () => {
      if (hiddenRetryTimer) clearTimeout(hiddenRetryTimer);
      hiddenRetryTimer = null;
      if (document.visibilityState === 'hidden') {
        hiddenRetryTimer = setTimeout(() => {
          hiddenRetryTimer = null;
          if (document.visibilityState !== 'hidden' || isStale()) return;
          const socket = socketProvider;
          if (socket?.webSocket?.readyState === WebSocket.OPEN) return;
          retriesPausedForVisibility = true;
          socket?.disconnect();
        }, HIDDEN_RETRY_GRACE_MS);
        return;
      }
      if (isStale()) return;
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
      const detachDoc = () => {
        docRef.current = null;
        mirrorRef.current = () => {};
        writeRef.current = () => {};
        setDocState(null);
        setStatus('disconnected');
      };

      let pendingMint = false;
      const mintToken = () => {
        pendingMint = true;
        return runtime.queryClient
          .fetchQuery({
            queryKey: tokenKey,
            staleTime: 0,
            gcTime: 0,
            retry: false,
            queryFn: ({ signal }) =>
              createCollabTokenMinter({ roomId, guestToken, mode, signal }).mintToken(),
          })
          .finally(() => {
            pendingMint = false;
          });
      };
      const hasPendingMint = () => pendingMint;

      let admissionRetries = 0;
      let lockedRetries = 0;
      let recoveries = 0;
      let lockRefused = false;
      let terminalRefusal = false;
      let everSynced = false;
      let mintUnavailable = false;
      let isSocketSynced = false;
      let offlineEdits = false;
      const onDocUpdate = (_update: Uint8Array, origin: unknown) => {
        if (origin === provider || !everSynced || isSocketSynced) return;
        offlineEdits = true;
      };
      const onBeforeUnload = (event: BeforeUnloadEvent) => {
        if (mode !== 'transport') return;
        if (!offlineEdits && !provider?.hasUnsyncedChanges) return;
        event.preventDefault();
        event.returnValue = '';
      };
      doc.on('update', onDocUpdate);
      window.addEventListener('beforeunload', onBeforeUnload);
      removeUnloadGuard = () => {
        doc.off('update', onDocUpdate);
        window.removeEventListener('beforeunload', onBeforeUnload);
      };
      let transportGen = 0;

      const clearRemint = () => {
        if (remintTimer) clearTimeout(remintTimer);
        remintTimer = null;
      };
      const dropTransport = () => {
        transportGen += 1;
        isSocketSynced = false;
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

      const recover = () => {
        if (isStale()) return;
        dropTransport();
        if (recoveries >= RECOVERY_MAX_ATTEMPTS && !mintUnavailable) {
          setStatus('failed');
          return;
        }
        setStatus('disconnected');
        const delay =
          recoveries === 0
            ? 0
            : collabJitteredRetryDelayMs(
                recoveries - 1,
                RECOVERY_RETRY_BASE_MS,
                RECOVERY_RETRY_MAX_MS,
              );
        recoveries += 1;
        scheduleConnect(delay);
      };

      const onMintRefused = (collabAuth: { refusal?: MintRefusal; transient?: boolean }) => {
        if (everSynced) setStatus('disconnected');
        else detachDoc();
        lockRefused = collabAuth.refusal === 'locked';
        terminalRefusal = collabAuth.refusal === 'kicked' || collabAuth.refusal === 'ended';
        if (collabAuth.refusal === 'admission') {
          setKicked(false);
          if (admissionRetries < ADMISSION_MAX_RETRIES) {
            setAdmissionPending(true);
            admissionRetries += 1;
            scheduleConnect(Math.round(ADMISSION_RETRY_MS * (0.85 + Math.random() * 0.15)));
          } else {
            setAdmissionPending(false);
          }
        } else if (collabAuth.refusal === 'locked') {
          setAdmissionPending(false);
          setKicked(false);
          if (lockedRetries < LOCKED_MAX_RETRIES) {
            setLockPending(true);
            scheduleConnect(
              collabJitteredRetryDelayMs(lockedRetries, LOCKED_RETRY_BASE_MS, LOCKED_RETRY_MAX_MS),
            );
            lockedRetries += 1;
          } else {
            setLockPending(false);
          }
        } else if (collabAuth.refusal === 'kicked') {
          setAdmissionPending(false);
          setLockPending(false);
          setKicked(true);
        } else if (collabAuth.refusal === 'ended') {
          setAdmissionPending(false);
          setLockPending(false);
          setKicked(false);
          setEnded(true);
        } else if (
          everSynced
            ? collabAuth.transient || recoveries < RECOVERY_MAX_ATTEMPTS
            : collabAuth.transient && recoveries < RECOVERY_MAX_ATTEMPTS
        ) {
          scheduleConnect(
            collabJitteredRetryDelayMs(recoveries, RECOVERY_RETRY_BASE_MS, RECOVERY_RETRY_MAX_MS),
          );
          recoveries += 1;
        }
      };

      const connect = () => {
        if (isStale()) return;
        terminalRefusal = false;
        gaveUp = false;
        clearRemint();
        dropTransport();
        const gen = transportGen;
        const current = () => !isStale() && gen === transportGen;
        void Promise.all([import('@hocuspocus/provider'), mintToken()])
          .then(
            ([
              { HocuspocusProvider: Provider, HocuspocusProviderWebsocket: Socket },
              collabAuth,
            ]) => {
              if (!current()) return;
              mintUnavailable = !!collabAuth.transient;
              if (!collabAuth.token && !collabAuth.optional) {
                onMintRefused(collabAuth);
                return;
              }
              lockRefused = false;
              setAdmissionPending(false);
              setLockPending(false);
              setKicked(false);
              setEnded(false);
              attachDoc();
              setStatus('connecting');
              let firstToken = collabAuth.token;
              const socket = new Socket({
                url: wsUrl,
                autoConnect: false,
                maxAttempts: MAX_VISIBLE_CONNECT_ATTEMPTS,
              });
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
              const socketDown = () => {
                isSocketSynced = false;
                setStatus(gaveUp ? 'failed' : 'disconnected');
              };
              const next = new Provider({
                websocketProvider: socket,
                name: roomId,
                document: doc,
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
                  dropTransport();
                  onMintRefused(minted);
                  return '';
                },
                onConnect: () => {
                  if (!current()) return;
                  gaveUp = false;
                  setStatus('connecting');
                },
                onSynced: () => {
                  if (!current()) return;
                  everSynced = true;
                  isSocketSynced = true;
                  offlineEdits = false;
                  admissionRetries = 0;
                  lockedRetries = 0;
                  if (stableTimer) clearTimeout(stableTimer);
                  stableTimer = setTimeout(() => {
                    stableTimer = null;
                    recoveries = 0;
                  }, RECOVERY_STABLE_MS);
                  rememberJoinedRoom(roomId);
                  setSyncedDoc(doc);
                  setStatus('connected');
                },
                onClose: () => {
                  if (!current()) return;
                  if (socket.webSocket?.readyState === WebSocket.OPEN) recover();
                  else socketDown();
                },
                onDisconnect: () => {
                  if (current()) socketDown();
                },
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
          .catch((err) => {
            if (import.meta.env.DEV) {
              console.error('[yjs-collab] provider setup failed', err);
            }
            reportCrash(err, { where: 'yjs-collab-provider-setup', extra: { mode } });
            if (current()) {
              gaveUp = true;
              if (!everSynced) detachDoc();
              setStatus('failed');
            }
          });
      };

      retryRef.current = () => {
        if (isStale()) return;
        setPersistenceError(null);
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
        if (isStale() || !lockRefused) return;
        lockedRetries = 0;
        connect();
      };
      wakeTransport = () => {
        if (isStale() || retriesPausedForVisibility || hasPendingMint() || terminalRefusal) return;
        if (socketProvider?.webSocket?.readyState === WebSocket.OPEN) return;
        retryRef.current();
      };

      connect();
    } else {
      setStatus('idle');
    }

    return () => {
      roomGenRef.current += 1;
      void runtime.queryClient.cancelQueries({ queryKey: tokenKey });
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
  }, [runtime.queryClient, mode, roomId, guestToken]);

  useEffect(() => {
    if (!locked) unlockedRef.current();
  }, [locked]);

  const synced = syncedDoc !== null && syncedDoc === docState;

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
