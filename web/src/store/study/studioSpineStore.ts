import { createMemoryStore } from '@/store/createSyncStore';

/**
 * Bridges the problem canvas stage to keyboard / carry helpers and footer stage
 * nav. Canvas registers available steps + select handler while mounted.
 */

export interface StudioSpineApi {
  presentNodeIds: ReadonlySet<string>;
  activeNodeId: string | null;
  completedNodeIds: ReadonlySet<string>;
  recommendedNodeId?: string | undefined;
  onSelect: (nodeId: string) => void;
}

const store = createMemoryStore<StudioSpineApi | null>(null);

export function setStudioSpineApi(next: StudioSpineApi | null): void {
  store.set(next);
}

/** Drop the spine only while `onSelect` is still the one that published it. */
export function releaseStudioSpineApi(onSelect: StudioSpineApi['onSelect']): void {
  if (store.get()?.onSelect === onSelect) store.set(null);
}

export function getStudioSpineApi(): StudioSpineApi | null {
  return store.get();
}

export function useStudioSpineApi(): StudioSpineApi | null {
  return store.use();
}
