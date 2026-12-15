import { useSyncExternalStore } from 'react';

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

let state: DojoDialogState = INITIAL;
const listeners = new Set<() => void>();
/**
 * The game a `dojo_started` is still owed for. Opening a game (or switching the
 * open dialog to another) arms it; the game's first mount past its plan and
 * catalog gates spends it, so a walled game never counts and a game that
 * remounts inside one open counts once.
 */
let unstartedGameId: string | undefined;

function emit(): void {
  for (const listener of listeners) listener();
}

function setState(next: DojoDialogState): void {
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
    unstartedGameId = undefined;
  } else if (next.mode === 'game' && next.gameId && (!state.open || state.gameId !== next.gameId)) {
    unstartedGameId = next.gameId;
  }
  state = next;
  emit();
}

/**
 * Record `dojo_started` for the open game, once per open. Called by the game
 * itself when it mounts past every gate, so it counts plays, not dialog opens
 * that end on a plan or catalog wall.
 */
export function markDojoGameStarted(gameId: string): void {
  if (!state.open || state.mode !== 'game' || state.gameId !== gameId) return;
  if (unstartedGameId !== gameId) return;
  unstartedGameId = undefined;
  void import('@/lib/analytics/engagement')
    .then(({ recordEngagement }) =>
      recordEngagement('dojo_started', { section: 'dojo', feature: 'dojo', contentId: gameId }),
    )
    .catch(() => undefined);
}

export function getDojoDialogState(): DojoDialogState {
  return state;
}

export function isDojoDialogOpen(): boolean {
  return state.open;
}

/** True while a game is playing inside the dialog (level sync should prefer this). */
export function isDojoDialogGameSession(gameId?: string): boolean {
  if (!state.open || state.mode !== 'game' || !state.gameId) return false;
  if (gameId !== undefined) return state.gameId === gameId;
  return true;
}

export function subscribeDojoDialog(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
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

export function openDojo(opts?: {
  gameId?: string;
  levelId?: string;
  identity?: DojoDialogIdentity;
}): void {
  const gameId = opts?.gameId?.trim() || undefined;
  const levelId = opts?.levelId?.trim() || undefined;
  const identity = normalizeIdentity(opts?.identity);
  if (!gameId) {
    // Hub picker is retired — openDojo requires a concrete game.
    return;
  }
  setState({
    open: true,
    mode: 'game',
    gameId,
    ...(levelId ? { levelId } : {}),
    ...(identity ? { identity } : {}),
  });
}

export function closeDojo(): void {
  setState({ open: false, mode: 'hub' });
}

export function setDojoDialogGame(
  gameId: string,
  levelId?: string,
  identityInput?: DojoDialogIdentity,
): void {
  const cleanGame = gameId.trim();
  if (!cleanGame) return;
  const cleanLevel = levelId?.trim() || undefined;
  const identity = normalizeIdentity(identityInput);
  setState({
    open: true,
    mode: 'game',
    gameId: cleanGame,
    ...(cleanLevel ? { levelId: cleanLevel } : {}),
    ...(identity ? { identity } : {}),
  });
}

export function setDojoDialogIdentity(identityInput: DojoDialogIdentity): void {
  if (!state.open || state.mode !== 'game' || !state.gameId) return;
  const identity = normalizeIdentity(identityInput);
  if (!identity) return;
  setState({ ...state, identity });
}

export function setDojoDialogLevel(levelId: string): void {
  if (!state.open || state.mode !== 'game' || !state.gameId) return;
  const clean = levelId.trim();
  if (!clean || state.levelId === clean) return;
  setState({ ...state, levelId: clean });
}

export function useDojoDialog(): DojoDialogState {
  return useSyncExternalStore(subscribeDojoDialog, getDojoDialogState, getDojoDialogState);
}

/**
 * One field of the dialog state. The snapshot is compared with `Object.is`, so a
 * reader re-renders only when its field moves — not for every level a game plays.
 * Select a field as stored; a selector that builds a new object never settles.
 */
export function useDojoDialogSelector<T>(select: (dialog: DojoDialogState) => T): T {
  const snapshot = () => select(state);
  return useSyncExternalStore(subscribeDojoDialog, snapshot, snapshot);
}

/**
 * Just the open flag. Level and identity changes inside the dialog emit a new
 * state object, and readers behind the scrim (the hub, the host) should not
 * re-render for them.
 */
export function useDojoDialogOpen(): boolean {
  return useSyncExternalStore(subscribeDojoDialog, isDojoDialogOpen, isDojoDialogOpen);
}

/** Test helper — resets dialog state between cases. */
export function resetDojoDialogForTests(): void {
  state = INITIAL;
  unstartedGameId = undefined;
  emit();
}
