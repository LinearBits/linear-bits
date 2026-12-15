import type { RoomMode } from '../data/types';
import { stripNestedGameState } from '../net/nestedRoomState';

export interface RoomState {
  game?: string | null | undefined;
  mode?: RoomMode | undefined;
  locale?: string | undefined;
  started?: boolean | undefined;
  /** Host-authoritative wall-clock ms when the pre-match countdown ends / match mounts. */
  matchStartAt?: number | undefined;
  /** Host-aggregated suggestion votes: gameId → voter peer ids. */
  votes?: Record<string, string[]> | undefined;
  /** While set and in the future, every client plays the surprise roulette until this wall-clock ms. */
  spinRevealAt?: number | undefined;
  /** When set, this is a Tools room (not a game hub) — e.g. `'planning-poker'`. */
  tool?: string | null | undefined;
  /** Shared Timer: wall-clock ms when the countdown ends (null = idle / cleared). */
  timerEndsAt?: number | null | undefined;
  /** Shared Timer: last started duration in seconds (for progress ring). */
  timerDurationSec?: number | undefined;
}

/** Merge room metadata patches; clears nested game snapshots when game/started changes. */
export function patchRoomState(sharedState: unknown, patch: Partial<RoomState>) {
  const shouldClearNested = 'game' in patch || 'started' in patch;
  const base = shouldClearNested
    ? stripNestedGameState(sharedState)
    : { ...(sharedState as object | null) };
  return { ...base, ...patch };
}
