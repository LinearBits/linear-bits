import { useCallback, useRef } from 'react';
import { loadLayouts, saveLayouts, type LayoutEntry, type SavedNode } from '@/store/canvas-layout';
import { migrateLayouts } from '../layout/layoutMigration';

/** Persisted node map for one plugin+mode canvas key. */
export type Saved = Record<string, SavedNode>;

/**
 * Per-(plugin, mode) canvas persistence, extracted from CanvasStage: dragged
 * positions/resizes plus which panels/edges the user trash-removed. Seeded from
 * localStorage (migrated from legacy formats) so a tweaked canvas survives reload (#73).
 */
export function useCanvasLayoutPersistence() {
  const refs = useRef<{
    layoutRef: { current: Record<string, Saved> };
    removedRef: { current: Record<string, Set<string>> };
    removedEdgesRef: { current: Record<string, Set<string>> };
    viewportRef: { current: Record<string, { x: number; y: number; zoom: number }> };
    /** Each key's entry as this tab loaded or last saved it, serialized. */
    savedRef: { current: Map<string, string> };
  } | null>(null);
  if (refs.current === null) {
    const persisted = migrateLayouts(loadLayouts());
    refs.current = {
      layoutRef: {
        current: Object.fromEntries(Object.entries(persisted).map(([k, v]) => [k, v.nodes])),
      },
      removedRef: {
        current: Object.fromEntries(
          Object.entries(persisted).map(([k, v]) => [k, new Set(v.removed)]),
        ),
      },
      removedEdgesRef: {
        current: Object.fromEntries(
          Object.entries(persisted).map(([k, v]) => [k, new Set(v.removedEdges ?? [])]),
        ),
      },
      viewportRef: {
        current: Object.fromEntries(
          Object.entries(persisted).flatMap(([k, v]) => (v.viewport ? [[k, v.viewport]] : [])),
        ),
      },
      savedRef: { current: new Map() },
    };
    const { layoutRef, removedRef, removedEdgesRef, viewportRef, savedRef } = refs.current;
    for (const k of Object.keys(persisted)) {
      savedRef.current.set(
        k,
        JSON.stringify(entryFor(k, layoutRef, removedRef, removedEdgesRef, viewportRef)),
      );
    }
  }
  const { layoutRef, removedRef, removedEdgesRef, viewportRef, savedRef } = refs.current;

  /**
   * Save the keys this tab changed, over what storage holds now. Writing every
   * key from refs loaded at mount put this tab's stale copy of every other
   * canvas back over what another tab had saved since.
   */
  const persist = useCallback(() => {
    const out: Record<string, LayoutEntry> = { ...migrateLayouts(loadLayouts()) };
    const keys = new Set([
      ...Object.keys(layoutRef.current),
      ...Object.keys(removedRef.current),
      ...Object.keys(removedEdgesRef.current),
      ...Object.keys(viewportRef.current),
    ]);
    for (const k of keys) {
      const entry = entryFor(k, layoutRef, removedRef, removedEdgesRef, viewportRef);
      const serialized = JSON.stringify(entry);
      if (savedRef.current.get(k) === serialized) continue;
      savedRef.current.set(k, serialized);
      out[k] = entry;
    }
    saveLayouts(out);
  }, [layoutRef, removedRef, removedEdgesRef, viewportRef, savedRef]);

  return { layoutRef, removedRef, removedEdgesRef, viewportRef, persist };
}

function entryFor(
  k: string,
  layoutRef: { current: Record<string, Saved> },
  removedRef: { current: Record<string, Set<string>> },
  removedEdgesRef: { current: Record<string, Set<string>> },
  viewportRef: { current: Record<string, { x: number; y: number; zoom: number }> },
): LayoutEntry {
  return {
    nodes: layoutRef.current[k] ?? {},
    removed: [...(removedRef.current[k] ?? [])],
    removedEdges: [...(removedEdgesRef.current[k] ?? [])],
    ...(viewportRef.current[k] ? { viewport: viewportRef.current[k] } : {}),
  };
}
