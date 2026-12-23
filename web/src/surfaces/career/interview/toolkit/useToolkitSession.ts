/**
 * Going live, joining and leaving the toolkit's room — one way for every
 * control that offers it: the Tools view's session button, the board rail's
 * panel and strip, and the board's auto-live bridge.
 *
 * - One room start at a time for the whole tab, so two controls (or a control
 *   and the auto-live bridge) never open two rooms.
 * - The live room is remembered for this tab, so a reload lands straight back
 *   in it (the realtime pid is per tab too, so a host keeps its seat). Leaving
 *   on purpose forgets it.
 * - A room that refuses (full, or an error) says so through `error`.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  fetchNewRoomCode,
  normalizeRoomCode,
  useGameRoomOptional,
} from '@/surfaces/collaboration/realtime';
import { readPlayerName, subscribePlayerName, writePlayerName } from '../planning-poker/playerName';
import { TOOLKIT_CAPACITY } from './toolkitRoom';

const LAST_ROOM_KEY = 'lp-toolkit-room';
const START_ERROR = 'Couldn’t go live — try again';

export function readRememberedRoom(): string | null {
  try {
    return sessionStorage.getItem(LAST_ROOM_KEY);
  } catch {
    return null;
  }
}

function rememberRoom(code: string | null): void {
  try {
    if (code) sessionStorage.setItem(LAST_ROOM_KEY, code);
    else sessionStorage.removeItem(LAST_ROOM_KEY);
  } catch {
    // best-effort
  }
}

type Connect = (code: string, name: string, options: { capacity: number }) => void;

interface ToolkitSessionStore {
  starting: Promise<boolean> | null;
  startingListeners: Set<() => void>;
  joining: Set<string>;
  goLiveOverride: (() => Promise<boolean>) | null;
}

const TOOLKIT_SESSION_TOKEN = createRuntimeToken<ToolkitSessionStore>('career/toolkit-session');

function sessionStoreOf(runtime: AppRuntime): ToolkitSessionStore {
  return runtime.get(TOOLKIT_SESSION_TOKEN, (rt) => {
    const store: ToolkitSessionStore = {
      starting: null,
      startingListeners: new Set(),
      joining: new Set(),
      goLiveOverride: null,
    };
    rt.onAccountReset(() => {
      store.starting = null;
      store.joining.clear();
      store.goLiveOverride = null;
      for (const listener of store.startingListeners) listener();
    });
    return store;
  });
}

function setStarting(store: ToolkitSessionStore, next: Promise<boolean> | null): void {
  store.starting = next;
  for (const listener of store.startingListeners) listener();
}

/**
 * Claim joining `code` now: false when another control already did in this
 * tick (they all run their effects in one commit), so the tab connects once.
 * The claim lapses after the tick; an effect that claimed also releases it in
 * its cleanup ({@link releaseToolkitJoin}), so React's dev double-mount, which
 * tears the first socket down and re-runs the effect in the same tick, still
 * rejoins.
 */
export function claimToolkitJoin(code: string, runtime: AppRuntime = currentAppRuntime()): boolean {
  const { joining } = sessionStoreOf(runtime);
  if (joining.has(code)) return false;
  joining.add(code);
  queueMicrotask(() => joining.delete(code));
  return true;
}

function releaseToolkitJoin(code: string, runtime: AppRuntime = currentAppRuntime()): void {
  sessionStoreOf(runtime).joining.delete(code);
}

/** A room is being created for this tab right now. */
export function isToolkitRoomStarting(runtime: AppRuntime = currentAppRuntime()): boolean {
  return sessionStoreOf(runtime).starting !== null;
}

/**
 * Create a room and connect to it, unless one is already being created
 * (then resolves false without starting a second). Rejects when no room code
 * could be had. `canConnect` is asked once the code is in: false (the tab
 * joined a room meanwhile) resolves false without connecting.
 */
export function startToolkitRoom(
  connect: Connect,
  name: string,
  canConnect?: () => boolean,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  const store = sessionStoreOf(runtime);
  if (store?.starting)
    return store.starting.then(
      () => false,
      () => false,
    );
  const run = fetchNewRoomCode().then((code) => {
    if (canConnect && !canConnect()) return false;
    connect(code, name, { capacity: TOOLKIT_CAPACITY });
    return true;
  });
  if (store) {
    setStarting(store, run);
    const done = () => {
      if (store.starting === run) setStarting(store, null);
    };
    void run.then(done, done);
  }
  return run;
}

/**
 * A board whose own live session carries the tools (a problem's study
 * canvas): "Go live" on any tool starts that session instead of a bare
 * toolkit room, and the toolkit follows it (BoardToolkitAutoLive).
 */
export function setToolkitGoLiveOverride(
  start: () => Promise<boolean>,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const store = sessionStoreOf(runtime);
  store.goLiveOverride = start;
  return () => {
    if (store.goLiveOverride === start) store.goLiveOverride = null;
  };
}

export interface ToolkitSession {
  /** Seated in the toolkit room. */
  live: boolean;
  roomCode: string | null;
  connecting: boolean;
  /** Why going live or joining failed (a full room, a dead code, no server). */
  error: string | null;
  name: string;
  setName: (name: string) => void;
  nameOk: boolean;
  /** Go live in a new room; false when it did not start one (no name, busy, failed). */
  start: () => Promise<boolean>;
  join: (code: string) => boolean;
  leave: () => void;
}

export function useToolkitSession({
  fallbackName = '',
  rejoin = null,
}: {
  /** The name to use when none was ever typed (the board's own display name). */
  fallbackName?: string;
  /** After a reload, connect again to this code when it is the room this tab was in. */
  rejoin?: string | null;
} = {}): ToolkitSession {
  const gameRoom = useGameRoomOptional();
  const status = gameRoom?.status ?? 'idle';
  const room = gameRoom?.room ?? null;
  const connect = gameRoom?.connect;
  const disconnect = gameRoom?.disconnect;
  const roomError = gameRoom?.error ?? null;
  const accountName = useAuthOptional()?.profile?.display_name?.trim() ?? '';
  const [typed, setTyped] = useState(readPlayerName);
  const [createError, setCreateError] = useState<string | null>(null);
  useEffect(() => subscribePlayerName(() => setTyped(readPlayerName())), []);

  // A signed-in person starts with their account name.
  useEffect(() => {
    if (readPlayerName() || !accountName) return;
    writePlayerName(accountName.slice(0, 24));
  }, [accountName]);

  const runtime = useAppRuntime();
  const live = status === 'open' && room != null;
  // A room code on its way counts as connecting, so Join waits for it.
  const subscribeStarting = useCallback(
    (listener: () => void) => {
      const { startingListeners } = sessionStoreOf(runtime);
      startingListeners.add(listener);
      return () => {
        startingListeners.delete(listener);
      };
    },
    [runtime],
  );
  const readStarting = useCallback(() => isToolkitRoomStarting(runtime), [runtime]);
  const roomStarting = useSyncExternalStore(subscribeStarting, readStarting, () => false);
  const connecting = status === 'connecting' || roomStarting;
  const name = typed || fallbackName.trim().slice(0, 24);
  // Connecting to (or in) a room: a room code fetched meanwhile must not pull
  // the tab out of it. Set at once on a join, before the status catches up.
  const busy = useRef(false);
  useEffect(() => {
    busy.current = status === 'connecting' || status === 'open';
  }, [status]);
  const canConnect = useCallback(() => !busy.current, []);

  useEffect(() => {
    if (live && room) rememberRoom(room);
  }, [live, room]);

  // Keyed on `status` rather than a "done" flag: React's dev double-mount tears
  // the first socket down with the provider, and a flag would stop the retry.
  useEffect(() => {
    if (status !== 'idle' || !connect || !rejoin) return;
    const code = normalizeRoomCode(rejoin);
    const playerName = readPlayerName();
    if (code.length < 4 || readRememberedRoom() !== code || !playerName) return;
    if (!claimToolkitJoin(code, runtime)) return;
    busy.current = true;
    connect(code, playerName, { capacity: TOOLKIT_CAPACITY });
    // React's dev double-mount runs this cleanup (and the provider's, which
    // drops the socket) before the second pass in the same tick: let it rejoin.
    return () => releaseToolkitJoin(code, runtime);
  }, [status, connect, rejoin, runtime]);

  const setName = useCallback((value: string) => {
    const next = value.slice(0, 24);
    setTyped(next);
    writePlayerName(next);
  }, []);

  const start = useCallback(async () => {
    const override = sessionStoreOf(runtime).goLiveOverride;
    if (override && !live) return override();
    const clean = name.trim();
    if (!clean || !connect || connecting || live) return false;
    setCreateError(null);
    writePlayerName(clean);
    try {
      return await startToolkitRoom(connect, clean, canConnect, runtime);
    } catch (caught) {
      setCreateError(
        caught instanceof Error && !(caught instanceof TypeError) && caught.message
          ? caught.message
          : START_ERROR,
      );
      return false;
    }
  }, [name, connect, connecting, live, canConnect, runtime]);

  const join = useCallback(
    (raw: string) => {
      const code = normalizeRoomCode(raw);
      const clean = name.trim();
      if (code.length < 4 || !clean || !connect || connecting) return false;
      setCreateError(null);
      writePlayerName(clean);
      busy.current = true;
      connect(code, clean, { capacity: TOOLKIT_CAPACITY });
      return true;
    },
    [name, connect, connecting],
  );

  const leave = useCallback(() => {
    rememberRoom(null);
    disconnect?.();
  }, [disconnect]);

  return {
    live,
    roomCode: live ? room : null,
    connecting,
    error: createError ?? (status === 'error' || status === 'full' ? roomError : null),
    name,
    setName,
    nameOk: name.trim().length > 0,
    start,
    join,
    leave,
  };
}
