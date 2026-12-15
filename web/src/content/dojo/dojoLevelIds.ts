import { hasOwn } from '@/lib/runtime/hasOwn';
import { DOJO_GAME_DEFINITIONS } from './dojoRegistry';
import { problemArcadeLevelIdsFor } from '@/content/dojo/problem-arcade/problemArcadeCatalog';

/** Canonical level ids, derived from the single Dojo definition registry. */
export const DOJO_LEVEL_IDS: Record<string, readonly string[]> = Object.fromEntries(
  DOJO_GAME_DEFINITIONS.map((game) => [game.id, game.levelIds]),
);

export function dojoLevelIdsFor(gameId: string): readonly string[] {
  // Own keys only: the id arrives from the `#g/{id}` hash, and `constructor`
  // would otherwise hand back the Object function as a level list.
  if (hasOwn(DOJO_LEVEL_IDS, gameId)) return DOJO_LEVEL_IDS[gameId] ?? [];
  return problemArcadeLevelIdsFor(gameId);
}
