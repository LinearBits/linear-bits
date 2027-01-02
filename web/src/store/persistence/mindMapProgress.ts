import { createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export interface MindMapProgressEntry {
  readonly recallCompletedAt?: number;
  readonly puzzleCompletedAt?: number;
  readonly bestRevealedPct: number;
}

export interface MindMapProgressData {
  readonly maps: Readonly<Record<string, MindMapProgressEntry>>;
}

const KEY = STORAGE_KEYS.MIND_MAP_PROGRESS;
const EMPTY: MindMapProgressData = { maps: {} };

function isProgressData(value: unknown): value is MindMapProgressData {
  if (!value || typeof value !== 'object') return false;
  const maps = (value as MindMapProgressData).maps;
  return Boolean(maps && typeof maps === 'object' && !Array.isArray(maps));
}

function load(): MindMapProgressData {
  const raw = readStorageJson<MindMapProgressData>(KEY, EMPTY, isProgressData);
  const cleaned: Record<string, MindMapProgressEntry> = {};
  for (const [id, entry] of Object.entries(raw.maps)) {
    if (!id || !entry || typeof entry !== 'object') continue;
    cleaned[id] = {
      ...(typeof entry.recallCompletedAt === 'number'
        ? { recallCompletedAt: entry.recallCompletedAt }
        : {}),
      ...(typeof entry.puzzleCompletedAt === 'number'
        ? { puzzleCompletedAt: entry.puzzleCompletedAt }
        : {}),
      bestRevealedPct:
        typeof entry.bestRevealedPct === 'number' && Number.isFinite(entry.bestRevealedPct)
          ? Math.max(0, Math.min(100, Math.round(entry.bestRevealedPct)))
          : 0,
    };
  }
  return { maps: cleaned };
}

const store = createSyncStore<MindMapProgressData>(KEY, load);

export function useMindMapProgress(): Readonly<Record<string, MindMapProgressEntry>> {
  return store.use().maps;
}

export function recordMindMapRecall(mapId: string, revealedPct: number): void {
  if (!mapId) return;
  const pct = Math.max(0, Math.min(100, Math.round(revealedPct)));
  store.update((prev) => {
    const existing = prev.maps[mapId];
    const best = Math.max(existing?.bestRevealedPct ?? 0, pct);
    const completed = pct >= 100 ? Date.now() : existing?.recallCompletedAt;
    return {
      maps: {
        ...prev.maps,
        [mapId]: {
          ...existing,
          bestRevealedPct: best,
          ...(completed !== undefined ? { recallCompletedAt: completed } : {}),
        },
      },
    };
  });
}

export function recordMindMapPuzzleComplete(mapId: string): void {
  if (!mapId) return;
  store.update((prev) => {
    const existing = prev.maps[mapId];
    return {
      maps: {
        ...prev.maps,
        [mapId]: {
          bestRevealedPct: Math.max(existing?.bestRevealedPct ?? 0, 100),
          ...(existing?.recallCompletedAt !== undefined
            ? { recallCompletedAt: existing.recallCompletedAt }
            : {}),
          puzzleCompletedAt: Date.now(),
        },
      },
    };
  });
}
