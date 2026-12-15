import { useSyncExternalStore } from 'react';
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

let liveTracks: BrowseTrack[] = STATIC_TRACKS.slice();
let liveCategories: BrowseCategory[] = STATIC_CATEGORIES.slice();
let taxonomyGeneration = 0;
let snapshot: BrowseTaxonomyPayload = { tracks: liveTracks, categories: liveCategories };
const listeners = new Set<() => void>();

function notify() {
  taxonomyGeneration += 1;
  snapshot = { tracks: liveTracks, categories: liveCategories };
  for (const listener of listeners) listener();
}

/** Swap in the authoritative API taxonomy; null restores the offline snapshot. */
export function setLiveTaxonomy(payload: BrowseTaxonomyPayload | null | undefined): void {
  if (!payload) {
    liveTracks = STATIC_TRACKS.slice();
    liveCategories = STATIC_CATEGORIES.slice();
  } else {
    liveTracks = payload.tracks
      .filter(({ id }) => canonicalBrowseTrackId(id) === id)
      .map((track) => ({ ...track, categoryIds: [...(track.categoryIds ?? [])] }));
    for (const track of payload.tracks) {
      const canonicalId = canonicalBrowseTrackId(track.id);
      if (canonicalId === track.id) continue;
      const canonical = liveTracks.find(({ id }) => id === canonicalId);
      if (canonical) {
        canonical.categoryIds = [
          ...new Set([...canonical.categoryIds, ...(track.categoryIds ?? [])]),
        ];
      }
    }
    liveCategories = payload.categories.map((c) => ({
      ...c,
      sources: (c.sources ?? []).map((s) => ({
        courseId: s.courseId,
        ...(s.topicIds?.length ? { topicIds: [...s.topicIds] } : {}),
      })),
    }));
  }
  notify();
}

export function getLiveTracks(): BrowseTrack[] {
  return liveTracks;
}

export function getLiveCategories(): BrowseCategory[] {
  return liveCategories;
}

function getTaxonomyGeneration(): number {
  return taxonomyGeneration;
}

function subscribeTaxonomy(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Subscribe so React components re-render when browse taxonomy hydrates. */
export function useLiveTaxonomy(): BrowseTaxonomyPayload {
  useSyncExternalStore(subscribeTaxonomy, getTaxonomyGeneration, getTaxonomyGeneration);
  // Stable between swaps, so callers can key memos on it.
  return snapshot;
}
