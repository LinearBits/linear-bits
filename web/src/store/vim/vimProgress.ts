import { useMemo } from 'react';
import { isRecord } from '@/lib/utils/isRecord';
import {
  getDojoProgressStore,
  type DojoLevelProgress,
  type DojoProgress,
} from '@/store/dojo/dojoProgress';
import { trimToNull } from '@/lib/utils/trimToNull';

const vimStore = () => getDojoProgressStore('vim');

type LevelProgress = DojoLevelProgress;
export type VimProgress = DojoProgress;

function emptyProgress(): VimProgress {
  return { levels: {} };
}

function normalizeLevelId(levelId: string): string | null {
  return trimToNull(levelId);
}

function normalizeBestMoves(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.trunc(value)
    : null;
}

function normalizeStars(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(3, Math.max(0, Math.trunc(value)))
    : 0;
}

function normalizeProgress(value: unknown): VimProgress {
  if (!isRecord(value) || !isRecord(value.levels)) return emptyProgress();
  const levels: Record<string, LevelProgress> = {};
  for (const [rawId, rawProgress] of Object.entries(value.levels)) {
    const levelId = normalizeLevelId(rawId);
    if (!levelId || !isRecord(rawProgress)) continue;
    levels[levelId] = {
      completed: rawProgress.completed === true,
      bestMoves: normalizeBestMoves(rawProgress.bestMoves),
      stars: normalizeStars(rawProgress.stars),
    };
  }
  return { levels };
}

function normalizeLevelIds(levelIds: readonly string[]): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const rawId of levelIds) {
    const id = normalizeLevelId(rawId);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function readVimProgress(): VimProgress {
  return normalizeProgress(vimStore().read());
}

export function writeVimProgress(progress: VimProgress): void {
  vimStore().write(normalizeProgress(progress));
}

export function useVimProgress(): VimProgress {
  const progress = vimStore().use();
  return useMemo(() => normalizeProgress(progress), [progress]);
}

export function markLevelComplete(levelId: string, moves: number, stars: number): VimProgress {
  const id = normalizeLevelId(levelId);
  const moveCount = normalizeBestMoves(moves);
  if (!id || moveCount === null) return readVimProgress();
  const next = vimStore().markLevelComplete(id, moveCount, normalizeStars(stars));
  return next;
}

export function isLevelUnlocked(
  levelIds: readonly string[],
  index: number,
  progress: VimProgress,
): boolean {
  const ids = normalizeLevelIds(levelIds);
  if (!Number.isInteger(index) || index < 0 || index >= ids.length) return false;
  if (index === 0) return true;
  const prevId = ids[index - 1];
  return prevId ? normalizeProgress(progress).levels[prevId]?.completed === true : false;
}

export function firstIncompleteLevelId(
  levelIds: readonly string[],
  progress: VimProgress,
): string | null {
  const ids = normalizeLevelIds(levelIds);
  const normalized = normalizeProgress(progress);
  for (const id of ids) {
    if (!normalized.levels[id]?.completed) return id;
  }
  return ids[0] ?? null;
}
