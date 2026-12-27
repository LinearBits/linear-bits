import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { gameServerWsUrl, normalizeRoomCode } from './server';
import { parseServerMessage, type Peer } from './protocol';
import { createServerClock } from './serverClock';
import {
  CONNECTION_LOST_ERROR,
  FRAME_TOO_LARGE_ERROR,
  HIDDEN_RETRY_GRACE_MS,
  JOIN_TIMEOUT_MS,
  KICKED_ERROR,
  MAX_RECONNECT_ATTEMPTS,
  RECONNECT_STABLE_MS,
  ROOM_CLOSED_ERROR,
  SIGN_IN_REQUIRED_ERROR,
  THROTTLED_ERROR,
  bucketPeer,
  clearCachedRoomPids,
  detachAndCloseSocket,
  enqueueRelay,
  reclaimablePid,
  reconnectDelayMs,
  retryPausedForHiddenTab,
  roomFrame,
  sendBounded,
  withoutPeer,
  type ConnectOptions,
  type ConnectTarget,
  type GameRoomApi,
  type RelayHandler,
  type RelayOptions,
  type RoomStatus,
  type SeatRequest,
  type StateHandler,
} from './roomProtocol';

export {
  CONNECTION_LOST_ERROR,
  FRAME_TOO_LARGE_ERROR,
  HIDDEN_RETRY_GRACE_MS,
  KICKED_ERROR,
  MAX_RECONNECT_ATTEMPTS,
  RECONNECT_STABLE_MS,
  ROOM_CLOSED_ERROR,
  SIGN_IN_REQUIRED_ERROR,
  THROTTLED_ERROR,
  clearCachedRoomPids,
  reconnectDelayMs,
  retryPausedForHiddenTab,
  type ConnectOptions,
  type GameRoomApi,
  type RelayOptions,
  type RoomStatus,
};

const GameRoomContext = createContext<GameRoomApi | null>(null);

export function GameRoomProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<RoomStatus>('idle');
  const [room, setRoom] = useState<string | null>(null);
  const [self, setSelf] = useState<Peer | null>(null);
  const [players, setPlayers] = useState<Peer[]>([]);
  const [spectators, setSpectators] = useState<Peer[]>([]);
  const [capacity, setCapacity] = useState<number>(2);
  const [sharedState, setSharedState] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const [welcomeEpoch, setWelcomeEpoch] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const welcomedSocket = useRef<WebSocket | null>(null);
  const relayListeners = useRef(new Set<RelayHandler>());
  const stateListeners = useRef(new Set<StateHandler>());
  const targetRef = useRef<ConnectTarget | null>(null);
  const shouldReconnect = useRef(false);
  const retriesRef = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const joinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stableResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hiddenPauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hiddenSince = useRef<number | null>(
    typeof document !== 'undefined' && document.hidden ? Date.now() : null,
  );
  const retriesPausedForVisibility = useRef(false);
  const visibleFailures = useRef(0);
  const pendingRelay = useRef<string[]>([]);
  const pendingState = useRef<{ state: unknown; frame: string } | null>(null);
  const pendingSeat = useRef<SeatRequest | null>(null);
  const selfRef = useRef<Peer | null>(null);
  const [serverClock] = useState(createServerClock);

  const flushOutbound = useCallback((ws: WebSocket) => {
    const queued = pendingRelay.current;
    pendingRelay.current = [];
    for (let index = 0; index < queued.length; index += 1) {
      if (!sendBounded(ws, queued[index]!)) {
        pendingRelay.current = queued.slice(index);
        return;
      }
    }
    // Note: pendingState is NOT flushed here. It must wait for the 'welcome' message
    // to know our role (host vs guest) before publishing, avoiding clobbering.
    if (pendingSeat.current !== null) {
      if (sendBounded(ws, JSON.stringify({ t: 'seat', d: { want: pendingSeat.current } }))) {
        pendingSeat.current = null;
      }
    }
  }, []);

  const clearRoster = useCallback(() => {
    selfRef.current = null;
    setSelf(null);
    setPlayers([]);
    setSpectators([]);
  }, []);

  const clearRetryTimer = useCallback(() => {
    if (!retryTimer.current) return;
    clearTimeout(retryTimer.current);
    retryTimer.current = null;
  }, []);

  const clearJoinTimer = useCallback(() => {
    if (joinTimer.current === null) return;
    clearTimeout(joinTimer.current);
    joinTimer.current = null;
  }, []);

  const clearStableReset = useCallback(() => {
    if (!stableResetTimer.current) return;
    clearTimeout(stableResetTimer.current);
    stableResetTimer.current = null;
  }, []);

  /** Forgive earlier drops only after the welcome has actually held. */
  const armReconnectBudgetReset = useCallback(() => {
    clearStableReset();
    stableResetTimer.current = setTimeout(() => {
      stableResetTimer.current = null;
      retriesRef.current = 0;
      visibleFailures.current = 0;
    }, RECONNECT_STABLE_MS);
  }, [clearStableReset]);

  // Refs mirror the roster so the socket's message handler can re-bucket peers
  // without re-subscribing every render.
  const playersRef = useRef<Peer[]>([]);
  const spectatorsRef = useRef<Peer[]>([]);
  playersRef.current = players;
  spectatorsRef.current = spectators;

  const handleServerError = useCallback((reason: string) => {
    switch (reason) {
      case 'room-full':
        shouldReconnect.current = false;
        setStatus('full');
        setError('That room is full — even the spectator seats are taken.');
        break;
      case 'server-full':
        shouldReconnect.current = false;
        setStatus('error');
        setError('The game server is at capacity. Try again in a moment.');
        break;
      case 'replaced-by-reconnect':
        shouldReconnect.current = false;
        setStatus('closed');
        setError('You joined this room from another device or tab.');
        break;
      case 'kicked':
        // The hub sends this as it closes a seat the host removed (or an
        // interview admission that was revoked). Reconnecting only met the
        // admission check's "sign in" refusal, which told a signed-in guest
        // the wrong thing, and the raw reason showed in the meantime.
        shouldReconnect.current = false;
        setStatus('closed');
        setError(KICKED_ERROR);
        break;
      case 'sign-in-required':
        // Retrying cannot help until the person signs in.
        shouldReconnect.current = false;
        setStatus('error');
        setError(SIGN_IN_REQUIRED_ERROR);
        break;
      case 'seats-full':
        // A soft failure (a seat claim was rejected) — keep the session alive.
        setError('All player seats are taken right now.');
        break;
      case 'room-closed':
        // The board's owner closed it to everyone else; only they reopen it.
        shouldReconnect.current = false;
        setStatus('closed');
        setError(ROOM_CLOSED_ERROR);
        break;
      case 'too-many-rooms':
        shouldReconnect.current = false;
        setStatus('error');
        setError('Too many rooms are open from here. Close one and try again.');
        break;
      // Soft: the server dropped one of this tab's frames and said so.
      case 'throttled':
        setError(THROTTLED_ERROR);
        break;
      case 'frame-too-large':
        setError(FRAME_TOO_LARGE_ERROR);
        break;
      case 'state-too-large':
      case 'server-busy':
        setError('The room could not keep its latest state. Try again in a moment.');
        break;
      default:
        setError(reason);
    }
  }, []);

  const scheduleReconnect = useCallback(
    (dial: (target: ConnectTarget) => void) => {
      const hidden = typeof document !== 'undefined' && document.hidden;
      const hiddenLongEnough = retryPausedForHiddenTab(hidden, hiddenSince.current);
      if (shouldReconnect.current && hiddenLongEnough) {
        retriesPausedForVisibility.current = true;
        setStatus('connecting');
        return;
      }
      if (shouldReconnect.current && !hidden) {
        visibleFailures.current += 1;
      }
      if (shouldReconnect.current && visibleFailures.current < MAX_RECONNECT_ATTEMPTS) {
        retriesRef.current += 1;
        setStatus('connecting');
        const delay = reconnectDelayMs(retriesRef.current);
        retryTimer.current = setTimeout(() => {
          retryTimer.current = null;
          const t = targetRef.current;
          const pauseForHidden = retryPausedForHiddenTab(
            typeof document !== 'undefined' && document.hidden,
            hiddenSince.current,
          );
          if (pauseForHidden) {
            retriesPausedForVisibility.current = true;
            return;
          }
          if (t && shouldReconnect.current) dial(t);
        }, delay);
      } else if (shouldReconnect.current) {
        clearRoster();
        setStatus('error');
        setError(CONNECTION_LOST_ERROR);
      } else {
        clearRoster();
        setStatus((current) => (current === 'full' || current === 'error' ? current : 'closed'));
      }
    },
    [clearRoster],
  );

  const openSocket = useCallback(
    (target: {
      room: string;
      name: string;
      pid: string;
      asSpectator: boolean;
      capacity?: number;
      membersOnly?: boolean;
    }) => {
      // Tear down any previous socket without triggering its reconnect path.
      // Every handler is detached, not just `onclose`: `close()` is asynchronous,
      // so frames already in the receive queue would otherwise still run
      // `onmessage` and rewrite the roster of the socket replacing it.
      const previous = wsRef.current;
      clearJoinTimer();
      welcomedSocket.current = null;
      if (previous) {
        wsRef.current = null;
        detachAndCloseSocket(previous);
      }
      setStatus('connecting');
      setError(null);

      let ws: WebSocket;
      try {
        ws = new WebSocket(
          gameServerWsUrl(target.room, target.name, {
            pid: target.pid,
            asSpectator: target.asSpectator,
            capacity: target.capacity,
            membersOnly: target.membersOnly,
          }),
        );
      } catch {
        if (shouldReconnect.current) {
          setError('Could not reach the game server.');
          scheduleReconnect((next) => openSocket(next));
          return;
        }
        setStatus('error');
        setError('Could not reach the game server.');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        retriesPausedForVisibility.current = false;
        // Wait for `welcome` before flipping status to 'open' or flushing queued
        // relay frames so admission/capacity rejections cannot show false "Live".
      };

      ws.onmessage = (event) => {
        const msg = parseServerMessage(typeof event.data === 'string' ? event.data : '');
        if (!msg) return;
        switch (msg.t) {
          case 'welcome': {
            clearJoinTimer();
            // A bare open does not count: a relay that accepts and then drops
            // the socket before welcome would be redialled every half-second.
            // The welcome itself does not count either — two tabs replacing
            // each other are welcomed on every swap, and resetting there made
            // the attempt cap unreachable.
            armReconnectBudgetReset();
            // A new connection measures the clock afresh, before any state
            // listener below reads it.
            serverClock.reset();
            serverClock.sample(msg.now);
            // Mirror the role synchronously: a host publishing between this frame
            // and the next render otherwise still saw `selfRef === null`, parked
            // its state in pendingState after the welcome had already drained it,
            // and the opening state never reached the room.
            selfRef.current = msg.self;
            welcomedSocket.current = ws;
            setStatus('open');
            setSelf(msg.self);
            flushOutbound(ws);
            const nextPlayers = msg.players ?? [];
            const nextSpectators = msg.spectators ?? [];
            playersRef.current = nextPlayers;
            spectatorsRef.current = nextSpectators;
            setPlayers(nextPlayers);
            setSpectators(nextSpectators);
            setCapacity(msg.capacity ?? 2);
            setWelcomeEpoch((n) => n + 1);
            // A socket accepting a frame does not mean the room has it. Keep the
            // host's unconfirmed state across a reconnect and replay it if needed.
            const parked = pendingState.current;
            const publishParked = parked !== null && msg.self.role === 'host';
            const serverState = msg.state ?? null;
            if (
              publishParked &&
              (serverState === null || roomFrame('state', serverState) !== parked.frame)
            ) {
              sendBounded(ws, parked.frame);
            } else {
              pendingState.current = null;
            }
            const nextState = publishParked ? parked.state : serverState;
            setSharedState(nextState);
            stateListeners.current.forEach((fn) => {
              try {
                fn(nextState);
              } catch {
                /* isolate failing subscriber */
              }
            });
            break;
          }
          case 'peer-join': {
            const [nextPlayers, nextSpectators] = bucketPeer(
              playersRef.current,
              spectatorsRef.current,
              msg.peer,
            );
            playersRef.current = nextPlayers;
            spectatorsRef.current = nextSpectators;
            setPlayers(nextPlayers);
            setSpectators(nextSpectators);
            break;
          }
          case 'peer-leave': {
            const nextPlayers = withoutPeer(playersRef.current, msg.peer.id);
            const nextSpectators = withoutPeer(spectatorsRef.current, msg.peer.id);
            playersRef.current = nextPlayers;
            spectatorsRef.current = nextSpectators;
            setPlayers(nextPlayers);
            setSpectators(nextSpectators);
            break;
          }
          case 'role-change': {
            const [nextPlayers, nextSpectators] = bucketPeer(
              playersRef.current,
              spectatorsRef.current,
              msg.peer,
            );
            playersRef.current = nextPlayers;
            spectatorsRef.current = nextSpectators;
            setPlayers(nextPlayers);
            setSpectators(nextSpectators);
            if (selfRef.current?.id === msg.peer.id) {
              selfRef.current = { ...selfRef.current, role: msg.peer.role };
              if (msg.peer.role !== 'host') pendingState.current = null;
            }
            setSelf((cur) =>
              cur && cur.id === msg.peer.id ? { ...cur, role: msg.peer.role } : cur,
            );
            break;
          }
          case 'relay':
            relayListeners.current.forEach((fn) => {
              try {
                fn(msg.d, msg.from);
              } catch {
                /* isolate failing subscriber */
              }
            });
            break;
          case 'state': {
            serverClock.sample(msg.now);
            const state = msg.d ?? null;
            const pending = pendingState.current;
            if (pending && selfRef.current?.role === 'host') {
              if (
                roomFrame('state', state) !== pending.frame &&
                (state !== null || pending.state !== undefined)
              ) {
                break;
              }
              pendingState.current = null;
            }
            setSharedState(state);
            stateListeners.current.forEach((fn) => {
              try {
                fn(state);
              } catch {
                /* isolate failing subscriber */
              }
            });
            break;
          }
          case 'error':
            handleServerError(msg.msg);
            break;
        }
      };

      const onClosed = () => {
        if (wsRef.current !== ws) return; // superseded by a newer socket
        wsRef.current = null;
        welcomedSocket.current = null;
        clearJoinTimer();
        // A welcome that did not stick must not forgive the failures that led
        // here. The reset timer only counts a connection that stays up.
        clearStableReset();
        scheduleReconnect(openSocket);
      };
      ws.onclose = onClosed;

      ws.onerror = () => {
        // onclose runs right after and drives status; just surface a hint.
        setError((e) => e ?? 'Game server connection problem.');
      };
      joinTimer.current = setTimeout(() => {
        if (wsRef.current !== ws || welcomedSocket.current === ws) return;
        setError((current) => current ?? 'The room did not answer in time.');
        detachAndCloseSocket(ws);
        onClosed();
      }, JOIN_TIMEOUT_MS);
    },
    [
      flushOutbound,
      handleServerError,
      clearJoinTimer,
      clearStableReset,
      scheduleReconnect,
      armReconnectBudgetReset,
      serverClock,
    ],
  );

  const connect = useCallback(
    (roomCode: string, name: string, opts: ConnectOptions = {}) => {
      clearRetryTimer();
      clearStableReset();
      // Same normalization as gameServerWsUrl so UI room and WS ?room= match.
      const code = normalizeRoomCode(roomCode);
      if (!code) {
        setStatus('error');
        setError('Enter a room code to join.');
        return;
      }
      // Stable per-room pid (see reclaimablePid): reconnects AND reloads
      // reclaim the same seat/role from the server.
      const pid = reclaimablePid(code);
      // Switching rooms must not carry the old room's roster, role or shared
      // state into the new one: until its `welcome` lands, publishState would
      // treat us as the previous room's host and paint its board locally.
      if (targetRef.current?.room !== code) {
        serverClock.reset();
        setWelcomeEpoch(0);
        clearRoster();
        setCapacity(2);
        setSharedState(null);
      }
      const target = {
        room: code,
        name: name.trim() || 'Player',
        pid,
        asSpectator: opts.asSpectator ?? false,
        ...(opts.capacity ? { capacity: opts.capacity } : {}),
        ...(opts.membersOnly ? { membersOnly: true } : {}),
      } satisfies ConnectTarget;
      targetRef.current = target;
      shouldReconnect.current = true;
      retriesRef.current = 0;
      visibleFailures.current = 0;
      retriesPausedForVisibility.current = false;
      pendingRelay.current = [];
      pendingState.current = null;
      pendingSeat.current = null;
      setRoom(code);
      openSocket(target);
    },
    [clearRetryTimer, clearStableReset, clearRoster, openSocket, serverClock],
  );

  /**
   * Manual escape hatch once the automatic attempts are spent. Without it the
   * only way back into a room whose relay outlasted the backoff budget was a
   * full page reload, which also throws away the local board.
   */
  const retry = useCallback(() => {
    const target = targetRef.current;
    if (!target) return;
    clearRetryTimer();
    clearStableReset();
    shouldReconnect.current = true;
    retriesRef.current = 0;
    visibleFailures.current = 0;
    retriesPausedForVisibility.current = false;
    openSocket(target);
  }, [clearRetryTimer, clearStableReset, openSocket]);

  const disconnect = useCallback(() => {
    shouldReconnect.current = false;
    targetRef.current = null;
    pendingRelay.current = [];
    pendingState.current = null;
    pendingSeat.current = null;
    clearRetryTimer();
    clearJoinTimer();
    clearStableReset();
    if (hiddenPauseTimer.current) clearTimeout(hiddenPauseTimer.current);
    hiddenPauseTimer.current = null;
    retriesPausedForVisibility.current = false;
    const socket = wsRef.current;
    wsRef.current = null;
    welcomedSocket.current = null;
    if (socket) detachAndCloseSocket(socket);
    setStatus('idle');
    setRoom(null);
    serverClock.reset();
    setWelcomeEpoch(0);
    clearRoster();
    setCapacity(2);
    setSharedState(null);
    setError(null);
  }, [clearRetryTimer, clearJoinTimer, clearStableReset, clearRoster, serverClock]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        hiddenSince.current = Date.now();
        if (hiddenPauseTimer.current) clearTimeout(hiddenPauseTimer.current);
        hiddenPauseTimer.current = setTimeout(() => {
          hiddenPauseTimer.current = null;
          if (!document.hidden || !shouldReconnect.current) return;
          clearRetryTimer();
          const socket = wsRef.current;
          if (socket && socket.readyState !== WebSocket.OPEN) {
            retriesPausedForVisibility.current = true;
            socket.close();
          } else if (!socket) {
            retriesPausedForVisibility.current = true;
          }
        }, HIDDEN_RETRY_GRACE_MS);
        return;
      }

      hiddenSince.current = null;
      if (hiddenPauseTimer.current) clearTimeout(hiddenPauseTimer.current);
      hiddenPauseTimer.current = null;
      if (!retriesPausedForVisibility.current) return;
      retriesPausedForVisibility.current = false;
      const target = targetRef.current;
      if (target && shouldReconnect.current) openSocket(target);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (hiddenPauseTimer.current) clearTimeout(hiddenPauseTimer.current);
      hiddenPauseTimer.current = null;
    };
  }, [clearRetryTimer, openSocket]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => {
      if (!shouldReconnect.current) return;
      const target = targetRef.current;
      if (!target) return;
      const socket = wsRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        if (
          retryPausedForHiddenTab(
            typeof document !== 'undefined' && document.hidden,
            hiddenSince.current,
          )
        ) {
          clearRetryTimer();
          retriesPausedForVisibility.current = true;
          return;
        }
        clearRetryTimer();
        retriesRef.current = 0;
        visibleFailures.current = 0;
        retriesPausedForVisibility.current = false;
        openSocket(target);
      }
    };
    window.addEventListener('online', onOnline);
    const onOffline = () => {
      if (!shouldReconnect.current) return;
      clearRetryTimer();
    };
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [clearRetryTimer, openSocket]);

  const send = useCallback((data: unknown, options?: RelayOptions) => {
    const ws = wsRef.current;
    const ready = ws?.readyState === WebSocket.OPEN && welcomedSocket.current === ws;
    if (!ready && !(shouldReconnect.current && targetRef.current)) return;
    const frame = roomFrame('relay', data, options?.to);
    if (frame === null) return;
    if (ready) {
      if (!sendBounded(ws, frame)) enqueueRelay(pendingRelay.current, frame);
      return;
    }
    enqueueRelay(pendingRelay.current, frame);
  }, []);

  const publishState = useCallback((state: unknown): boolean => {
    const ws = wsRef.current;
    const roleKnown = selfRef.current !== null;
    const isHost = selfRef.current?.role === 'host';
    if (roleKnown && !isHost) return false;
    if (!isHost && (!shouldReconnect.current || !targetRef.current)) return false;
    const frame = roomFrame('state', state);
    if (frame === null) {
      setError('Room state is too large to send.');
      return false;
    }
    // Reconnect retains the old roster for display. Only this socket's welcome
    // can confirm whether the caller may send a state on the new connection.
    const pending = { state, frame };
    pendingState.current = pending;
    const delivered = Boolean(
      ws && welcomedSocket.current === ws && isHost && sendBounded(ws, frame),
    );
    if (isHost) {
      setSharedState(state);
      stateListeners.current.forEach((fn) => {
        try {
          fn(state);
        } catch {
          // A failing listener must not break state delivery to other subscribers.
        }
      });
    }
    return delivered;
  }, []);

  const requestSeat = useCallback((want: SeatRequest) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN && welcomedSocket.current === ws) {
      if (!sendBounded(ws, JSON.stringify({ t: 'seat', d: { want } }))) {
        pendingSeat.current = want;
      }
    } else if (shouldReconnect.current && targetRef.current) {
      pendingSeat.current = want;
    }
  }, []);

  const subscribe = useCallback((fn: RelayHandler) => {
    relayListeners.current.add(fn);
    return () => {
      relayListeners.current.delete(fn);
    };
  }, []);

  const serverClockOffset = useCallback(() => serverClock.offset(), [serverClock]);

  const subscribeState = useCallback((fn: StateHandler) => {
    stateListeners.current.add(fn);
    return () => {
      stateListeners.current.delete(fn);
    };
  }, []);

  // Clean up on unmount.
  useEffect(() => {
    return () => {
      shouldReconnect.current = false;
      clearRetryTimer();
      clearJoinTimer();
      clearStableReset();
      if (hiddenPauseTimer.current) clearTimeout(hiddenPauseTimer.current);
      hiddenPauseTimer.current = null;
      const socket = wsRef.current;
      wsRef.current = null;
      welcomedSocket.current = null;
      if (socket) detachAndCloseSocket(socket);
    };
  }, [clearRetryTimer, clearJoinTimer, clearStableReset]);

  const role = self?.role ?? null;
  const otherPlayers = useMemo(() => players.filter((p) => p.id !== self?.id), [players, self?.id]);

  const value = useMemo<GameRoomApi>(
    () => ({
      status,
      room,
      self,
      players,
      spectators,
      role,
      isSpectator: role === 'spectator',
      capacity,
      playerCount: players.length,
      spectatorCount: spectators.length,
      connected: status === 'open',
      waiting: status === 'open' && otherPlayers.length === 0,
      reconnecting: status === 'connecting' && self !== null,
      error,
      sharedState,
      connect,
      disconnect,
      retry,
      send,
      publishState,
      requestSeat,
      subscribe,
      subscribeState,
      serverClockOffset,
      welcomeEpoch,
    }),
    [
      status,
      room,
      self,
      players,
      spectators,
      role,
      otherPlayers.length,
      capacity,
      error,
      sharedState,
      connect,
      disconnect,
      retry,
      send,
      publishState,
      requestSeat,
      subscribe,
      subscribeState,
      serverClockOffset,
      welcomeEpoch,
    ],
  );

  return <GameRoomContext.Provider value={value}>{children}</GameRoomContext.Provider>;
}

export function useGameRoomOptional(): GameRoomApi | null {
  return useContext(GameRoomContext);
}

export function useGameRoom(): GameRoomApi {
  const ctx = useContext(GameRoomContext);
  if (!ctx) throw new Error('useGameRoom must be used within a GameRoomProvider');
  return ctx;
}

/** Alias for {@link useGameRoom} — preferred in new canvas/collab code. */
export const useRoom = useGameRoom;

export type RoomApi = GameRoomApi;
