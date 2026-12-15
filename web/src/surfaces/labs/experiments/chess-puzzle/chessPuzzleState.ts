import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { CHESS_PUZZLE_IDS, getChessPuzzleById, type ChessColor } from './chessPuzzleData';

const CHESS_PUZZLE_STATE_VERSION = 1 as const;

export type ChessPuzzleState = {
  version: typeof CHESS_PUZZLE_STATE_VERSION;
  activePuzzleId: string;
  completedPuzzleIds: string[];
  totalAttempts: number;
  totalMistakes: number;
  currentStreak: number;
  bestStreak: number;
  orientation: ChessColor;
};

const KEY = STORAGE_KEYS.CHESS_PUZZLE_STATE;
const MAX_COMPLETIONS = CHESS_PUZZLE_IDS.size;

function safeInteger(value: unknown, maximum = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(Math.trunc(value), maximum);
}

function validPuzzleId(value: unknown): string | null {
  return typeof value === 'string' && CHESS_PUZZLE_IDS.has(value) ? value : null;
}

function validOrientation(value: unknown): ChessColor {
  return value === 'black' ? 'black' : 'white';
}

function normalizeCompleted(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const completed: string[] = [];
  const seen = new Set<string>();
  for (const candidate of value) {
    const id = validPuzzleId(candidate);
    if (id && !seen.has(id)) {
      completed.push(id);
      seen.add(id);
    }
    if (completed.length >= MAX_COMPLETIONS) break;
  }
  return completed;
}

export function createEmptyChessPuzzleState(): ChessPuzzleState {
  return {
    version: CHESS_PUZZLE_STATE_VERSION,
    activePuzzleId: getChessPuzzleById(undefined).id,
    completedPuzzleIds: [],
    totalAttempts: 0,
    totalMistakes: 0,
    currentStreak: 0,
    bestStreak: 0,
    orientation: 'white',
  };
}

export function hydrateChessPuzzleState(value: unknown): ChessPuzzleState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return createEmptyChessPuzzleState();
  }
  const candidate = value as Record<string, unknown>;
  if (candidate.version !== CHESS_PUZZLE_STATE_VERSION) return createEmptyChessPuzzleState();

  const completedPuzzleIds = normalizeCompleted(candidate.completedPuzzleIds);
  const totalAttempts = safeInteger(candidate.totalAttempts);
  const totalMistakes = Math.min(safeInteger(candidate.totalMistakes), totalAttempts);
  const currentStreak = Math.min(safeInteger(candidate.currentStreak), MAX_COMPLETIONS);
  const bestStreak = Math.max(
    currentStreak,
    Math.min(safeInteger(candidate.bestStreak), MAX_COMPLETIONS),
  );

  return {
    version: CHESS_PUZZLE_STATE_VERSION,
    activePuzzleId: validPuzzleId(candidate.activePuzzleId) ?? getChessPuzzleById(undefined).id,
    completedPuzzleIds,
    totalAttempts,
    totalMistakes,
    currentStreak,
    bestStreak,
    orientation: validOrientation(candidate.orientation),
  };
}

function loadChessPuzzleState(): ChessPuzzleState {
  return hydrateChessPuzzleState(readStorageJson<unknown>(KEY, null));
}

const store = createSyncStore<ChessPuzzleState>(KEY, loadChessPuzzleState, (state) =>
  writeStorageJson(KEY, state),
);

export function readChessPuzzleState(): ChessPuzzleState {
  return store.get();
}

export function writeChessPuzzleState(value: unknown): ChessPuzzleState {
  const next = hydrateChessPuzzleState(value);
  store.set(next);
  return next;
}

export function useChessPuzzleState(): ChessPuzzleState {
  return store.use();
}

export function setActiveChessPuzzle(id: string): ChessPuzzleState {
  const activePuzzleId = validPuzzleId(id);
  const previous = store.get();
  if (!activePuzzleId || activePuzzleId === previous.activePuzzleId) return previous;
  const next = { ...previous, activePuzzleId };
  store.set(next);
  return next;
}

export function recordChessPuzzleAttempt(correct: boolean): ChessPuzzleState {
  const previous = store.get();
  const next = {
    ...previous,
    totalAttempts: previous.totalAttempts + 1,
    totalMistakes: previous.totalMistakes + (correct ? 0 : 1),
    // A miss ends the run; otherwise "Best run" is just the solved count.
    currentStreak: correct ? previous.currentStreak : 0,
  };
  store.set(next);
  return next;
}

export function completeChessPuzzle(id: string): ChessPuzzleState {
  const puzzleId = validPuzzleId(id);
  const previous = store.get();
  if (!puzzleId || previous.completedPuzzleIds.includes(puzzleId)) return previous;
  const currentStreak = Math.min(previous.currentStreak + 1, MAX_COMPLETIONS);
  const next = {
    ...previous,
    completedPuzzleIds: [...previous.completedPuzzleIds, puzzleId],
    currentStreak,
    bestStreak: Math.max(previous.bestStreak, currentStreak),
  };
  store.set(next);
  return next;
}

export function setChessPuzzleOrientation(orientation: ChessColor): ChessPuzzleState {
  const previous = store.get();
  if (orientation === previous.orientation) return previous;
  const next = { ...previous, orientation };
  store.set(next);
  return next;
}
