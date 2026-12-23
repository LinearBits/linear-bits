import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { canonicalBrowseTrackId } from './browseTrackAliases';
import {
  CATEGORIES as STATIC_CATEGORIES,
  TRACKS as STATIC_TRACKS,
  type BrowseCategory,
  type BrowseTrack,
} from './taxonomy.data';

export type BrowseTaxonomyPayload = {
  tracks: BrowseTrack[];
  categories: BrowseCategory[];
};

interface TaxonomySnapshot {
  payload: BrowseTaxonomyPayload;
  categoriesById: ReadonlyMap<string, BrowseCategory>;
  tracksById: ReadonlyMap<string, BrowseTrack>;
}

function buildTaxonomySnapshot(
  tracks: BrowseTrack[],
  categories: BrowseCategory[],
): TaxonomySnapshot {
  return {
    payload: { tracks, categories },
    categoriesById: new Map(categories.map((category) => [category.id, category])),
    tracksById: new Map(tracks.map((track) => [track.id, track])),
  };
}

const STATIC_SNAPSHOT: TaxonomySnapshot = buildTaxonomySnapshot(
  STATIC_TRACKS.slice(),
  STATIC_CATEGORIES.slice(),
);

export interface TaxonomyLiveRecord {
  snapshot: TaxonomySnapshot;
  generation: number;
  readonly listeners: Set<() => void>;
}

export const TAXONOMY_LIVE_TOKEN = createRuntimeToken<TaxonomyLiveRecord>('content/taxonomyLive');

function recordOf(runtime: AppRuntime): TaxonomyLiveRecord {
  return runtime.get(TAXONOMY_LIVE_TOKEN, () => ({
    snapshot: STATIC_SNAPSHOT,
    generation: 0,
    listeners: new Set(),
  }));
}

function normalizeTaxonomy(payload: BrowseTaxonomyPayload | null | undefined): TaxonomySnapshot {
  if (!payload) return STATIC_SNAPSHOT;
  const tracks = payload.tracks
    .filter(({ id }) => canonicalBrowseTrackId(id) === id)
    .map((track) => ({ ...track, categoryIds: [...(track.categoryIds ?? [])] }));
  for (const track of payload.tracks) {
    const canonicalId = canonicalBrowseTrackId(track.id);
    if (canonicalId === track.id) continue;
    const canonical = tracks.find(({ id }) => id === canonicalId);
    if (canonical) {
      canonical.categoryIds = [
        ...new Set([...canonical.categoryIds, ...(track.categoryIds ?? [])]),
      ];
    }
  }
  const categories = payload.categories.map((c) => ({
    ...c,
    sources: (c.sources ?? []).map((s) => ({
      courseId: s.courseId,
      ...(s.topicIds?.length ? { topicIds: [...s.topicIds] } : {}),
    })),
  }));
  return buildTaxonomySnapshot(tracks, categories);
}

/** Swap in the authoritative API taxonomy on `runtime`; null restores the offline snapshot. */
export function setLiveTaxonomy(
  payload: BrowseTaxonomyPayload | null | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const record = recordOf(runtime);
  record.snapshot = normalizeTaxonomy(payload);
  record.generation += 1;
  for (const listener of [...record.listeners]) listener();
}

export function getLiveTracks(runtime: AppRuntime = currentAppRuntime()): BrowseTrack[] {
  return recordOf(runtime).snapshot.payload.tracks;
}

export function getLiveCategories(runtime: AppRuntime = currentAppRuntime()): BrowseCategory[] {
  return recordOf(runtime).snapshot.payload.categories;
}

export function getLiveTracksById(
  runtime: AppRuntime = currentAppRuntime(),
): ReadonlyMap<string, BrowseTrack> {
  return recordOf(runtime).snapshot.tracksById;
}

export function getLiveCategoriesById(
  runtime: AppRuntime = currentAppRuntime(),
): ReadonlyMap<string, BrowseCategory> {
  return recordOf(runtime).snapshot.categoriesById;
}

export function getTaxonomyGeneration(runtime: AppRuntime = currentAppRuntime()): number {
  return recordOf(runtime).generation;
}

export function subscribeTaxonomy(
  listener: () => void,
  runtime: AppRuntime = currentAppRuntime(),
): () => void {
  const record = recordOf(runtime);
  record.listeners.add(listener);
  return () => {
    record.listeners.delete(listener);
  };
}

/** Subscribe so React components re-render when browse taxonomy hydrates. */
export function useLiveTaxonomy(): BrowseTaxonomyPayload {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => subscribeTaxonomy(listener, runtime),
    [runtime],
  );
  const getSnapshot = useCallback(() => recordOf(runtime).snapshot.payload, [runtime]);
  // Stable between swaps, so callers can key memos on it.
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
