import { useMemo } from 'react';
import type { Catalog } from '@/content/catalog';
import { useLiveCatalog } from '@/content/catalogStore';
import { DOJO_GAME_ID_BY_ARCADE_KIND } from '@/content/dojo/dojoRegistry';
import { problemArcadeEngineForPlugin } from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import { useLastItemId } from '@/store/workspace/lastItemId';

/**
 * The hub game that drills the pattern of a problem: its arcade family's
 * catalog game (Two Sum II → Two Pointers). Null for an unknown id or a
 * problem whose family has no hub game.
 */
export function patternGameIdForItem(
  catalog: Pick<Catalog, 'getItem'>,
  itemId: string | null | undefined,
): string | null {
  const id = itemId?.trim();
  if (!id) return null;
  const item = catalog.getItem(id);
  const kind = problemArcadeEngineForPlugin(item?.pluginId || item?.id || id);
  return (kind && DOJO_GAME_ID_BY_ARCADE_KIND[kind]) || null;
}

/** The learner's current pattern: the hub game behind the problem they last opened. */
export function useCurrentPatternGameId(): string | null {
  const lastItemId = useLastItemId();
  const catalog = useLiveCatalog();
  return useMemo(() => patternGameIdForItem(catalog, lastItemId), [catalog, lastItemId]);
}
