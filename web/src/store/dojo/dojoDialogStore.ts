import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

type DojoDialogMode = 'hub' | 'game';

export interface DojoDialogIdentity {
  title: string;
  concept?: string;
  c1?: string;
  c2?: string;
}

export interface DojoDialogState {
  open: boolean;
  mode: DojoDialogMode;
  gameId?: string;
  levelId?: string;
  identity?: DojoDialogIdentity;
}

const INITIAL: DojoDialogState = { open: false, mode: 'hub' };

interface DojoDialogStoreRecord {
  state: DojoDialogState;
  readonly listeners: Set<() => void>;
  /**
   * The game a `dojo_started` is still owed for. Opening a game (or switching the
   * open dialog to another) arms it; the game's first mount past its plan and
   * catalog gates spends it, so a walled game never counts and a game that
   * remounts inside one open counts once.
   */
  unstartedGameId: string | undefined;
}

const DOJO_DIALOG_TOKEN = createRuntimeToken<DojoDialogStoreRecord>('store/dojo/dojoDialogStore');

function emit(record: DojoDialogStoreRecord): void {
  for (const listener of [...record.listeners]) listener();
}

function recordOf(runtime: AppRuntime): DojoDialogStoreRecord {
  return runtime.get(DOJO_DIALOG_TOKEN, (rt) => {
    const record: DojoDialogStoreRecord = {
      state: INITIAL,
      listeners: new Set(),
      unstartedGameId: undefined,
    };
    onAccountDeparture(rt, () => {
      if (!record.state.open && record.unstartedGameId === undefined) return;
      record.state = INITIAL;
      record.unstartedGameId = undefined;
      emit(record);
    });
    return record;
  });
}

function setState(record: DojoDialogStoreRecord, next: DojoDialogState): void {
  const state = record.state;
  const same =
    state.open === next.open &&
    state.mode === next.mode &&
    state.gameId === next.gameId &&
    state.levelId === next.levelId &&
    state.identity?.title === next.identity?.title &&
    state.identity?.concept === next.identity?.concept &&
    state.identity?.c1 === next.identity?.c1 &&
    state.identity?.c2 === next.identity?.c2;
  if (same) return;
  if (!next.open) {
    record.unstartedGameId = undefined;
  } else if (next.mode === 'game' && next.gameId && (!state.open || state.gameId !== next.gameId)) {
    record.unstartedGameId = next.gameId;
  }
  record.state = next;
  emit(record);
}

/**
 * Record `dojo_started` for the open game, once per open. Called by the game
 * itself when it mounts past every gate, so it counts plays, not dialog opens
 * that end on a plan or catalog wall.
 */
export function markDojoGameStarted(
  gameId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const record = recordOf(runtime);
  if (!record.state.open || record.state.mode !== 'game' || record.state.gameId !== gameId) return;
  if (record.unstartedGameId !== gameId) return;
  record.unstartedGameId = undefined;
  void import('@/lib/analytics/engagement')
    .then(({ recordEngagement }) =>
      recordEngagement('dojo_started', { section: 'dojo', feature: 'dojo', contentId: gameId }),
    )
    .catch(() => undefined);
}

export function getDojoDialogState(runtime: AppRuntime = currentAppRuntime()): DojoDialogState {
  return recordOf(runtime).state;
}

export function isDojoDialogOpen(runtime: AppRuntime = currentAppRuntime()): boolean {
  return recordOf(runtime).state.open;
}

/** True while a game is playing inside the dialog (level sync should prefer this). */
export function isDojoDialogGameSession(
  gameId?: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const state = recordOf(runtime).state;
  if (!state.open || state.mode !== 'game' || !state.gameId) return false;
  if (gameId !== undefined) return state.gameId === gameId;
  return true;
}

export function subscribeDojoDialog(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const record = recordOf(runtime);
  record.listeners.add(listener);
  return () => {
    record.listeners.delete(listener);
  };
}

function normalizeIdentity(
  identity: DojoDialogIdentity | undefined,
): DojoDialogIdentity | undefined {
  const title = identity?.title.trim();
  if (!title) return undefined;
  const concept = identity?.concept?.trim() || undefined;
  const c1 = identity?.c1?.trim() || undefined;
  const c2 = identity?.c2?.trim() || undefined;
  return {
    title,
    ...(concept ? { concept } : {}),
    ...(c1 ? { c1 } : {}),
    ...(c2 ? { c2 } : {}),
  };
}

export function openDojo(
  opts?: {
    gameId?: string;
    levelId?: string;
    identity?: DojoDialogIdentity;
  },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const gameId = opts?.gameId?.trim() || undefined;
  const levelId = opts?.levelId?.trim() || undefined;
  const identity = normalizeIdentity(opts?.identity);
  if (!gameId) {
    // Hub picker is retired — openDojo requires a concrete game.
    return;
  }
  setState(recordOf(runtime), {
    open: true,
    mode: 'game',
    gameId,
    ...(levelId ? { levelId } : {}),
    ...(identity ? { identity } : {}),
  });
}

export function closeDojo(runtime: AppRuntime = currentAppRuntime()): void {
  setState(recordOf(runtime), { open: false, mode: 'hub' });
}

export function setDojoDialogGame(
  gameId: string,
  levelId?: string,
  identityInput?: DojoDialogIdentity,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const cleanGame = gameId.trim();
  if (!cleanGame) return;
  const cleanLevel = levelId?.trim() || undefined;
  const identity = normalizeIdentity(identityInput);
  setState(recordOf(runtime), {
    open: true,
    mode: 'game',
    gameId: cleanGame,
    ...(cleanLevel ? { levelId: cleanLevel } : {}),
    ...(identity ? { identity } : {}),
  });
}

export function setDojoDialogIdentity(
  identityInput: DojoDialogIdentity,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const record = recordOf(runtime);
  if (!record.state.open || record.state.mode !== 'game' || !record.state.gameId) return;
  const identity = normalizeIdentity(identityInput);
  if (!identity) return;
  setState(record, { ...record.state, identity });
}

export function setDojoDialogLevel(
  levelId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const record = recordOf(runtime);
  if (!record.state.open || record.state.mode !== 'game' || !record.state.gameId) return;
  const clean = levelId.trim();
  if (!clean || record.state.levelId === clean) return;
  setState(record, { ...record.state, levelId: clean });
}

export function useDojoDialog(): DojoDialogState {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeDojoDialog(listener, runtime),
    [runtime],
  );
  const read = useCallback(() => getDojoDialogState(runtime), [runtime]);
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * One field of the dialog state. The snapshot is compared with `Object.is`, so a
 * reader re-renders only when its field moves — not for every level a game plays.
 * Select a field as stored; a selector that builds a new object never settles.
 */
export function useDojoDialogSelector<T>(select: (dialog: DojoDialogState) => T): T {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeDojoDialog(listener, runtime),
    [runtime],
  );
  const snapshot = useCallback(() => select(getDojoDialogState(runtime)), [runtime, select]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * Just the open flag. Level and identity changes inside the dialog emit a new
 * state object, and readers behind the scrim (the hub, the host) should not
 * re-render for them.
 */
export function useDojoDialogOpen(): boolean {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeDojoDialog(listener, runtime),
    [runtime],
  );
  const read = useCallback(() => isDojoDialogOpen(runtime), [runtime]);
  return useSyncExternalStore(subscribe, read, read);
}

/** Test helper — resets dialog state on the given runtime. */
export function resetDojoDialogForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const record = recordOf(runtime);
  record.state = INITIAL;
  record.unstartedGameId = undefined;
  emit(record);
}
