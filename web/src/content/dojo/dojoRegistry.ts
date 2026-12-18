import { DOJO_GAME_DEFS_PART_1 } from './dojoGameDefsPart1';
import { DOJO_GAME_DEFS_PART_2 } from './dojoGameDefsPart2';
import { DOJO_GAME_DEFS_PART_3 } from './dojoGameDefsPart3';
import type { DojoGameDefinition, DojoGameMeta } from './dojoRegistryTypes';

export type { DojoGameDefinition, DojoGameMeta } from './dojoRegistryTypes';

/**
 * The Dojo Hub catalog. Every game opens in the shared dialog at
 * `/learn/dojo#g/{id}`, with progress in getDojoProgressStore(id). Level count,
 * realm, order, and sheet size are all derived from these definitions.
 */
export const DOJO_GAME_DEFINITIONS: readonly DojoGameDefinition[] = [
  ...DOJO_GAME_DEFS_PART_1,
  ...DOJO_GAME_DEFS_PART_2,
  ...DOJO_GAME_DEFS_PART_3,
];

export const DOJO_GAMES: DojoGameMeta[] = DOJO_GAME_DEFINITIONS.map(
  ({
    levelIds,
    realm: _realm,
    sheetSize: _sheetSize,
    order: _order,
    arcadeKind: _arcadeKind,
    ...game
  }) => ({
    ...game,
    levelCount: levelIds.length,
  }),
);

/**
 * Engine kind → the catalog game a per-problem instance is a copy of, for its
 * name, tone, and sheet size. Derived, so a game can never disagree with the
 * kind it declares.
 */
export const DOJO_GAME_ID_BY_ARCADE_KIND: Readonly<Record<string, string>> = Object.fromEntries(
  DOJO_GAME_DEFINITIONS.flatMap((game) => (game.arcadeKind ? [[game.arcadeKind, game.id]] : [])),
);

// Indexed once: the hub calls these inside a per-game loop and the dialog
// chrome on every render, and each was a linear scan over the whole registry.
const DOJO_GAME_BY_ID: ReadonlyMap<string, DojoGameMeta> = new Map(
  DOJO_GAMES.map((game) => [game.id, game]),
);
const DOJO_GAME_DEFINITION_BY_ID: ReadonlyMap<string, DojoGameDefinition> = new Map(
  DOJO_GAME_DEFINITIONS.map((game) => [game.id, game]),
);

export function getDojoGame(id: string): DojoGameMeta | undefined {
  return DOJO_GAME_BY_ID.get(id);
}

export function getDojoGameDefinition(id: string): DojoGameDefinition | undefined {
  return DOJO_GAME_DEFINITION_BY_ID.get(id);
}

/** Dynamic problem Dojos are mobile-first; registered games declare exceptions explicitly. */
export function isDojoGameAvailableOnMobile(id: string): boolean {
  return getDojoGame(id)?.mobileSupport !== 'desktop-only';
}

/** The canonical catalog for the current viewport. */
export function dojoGamesForViewport(mobile: boolean): DojoGameMeta[] {
  return mobile ? DOJO_GAMES.filter((game) => game.mobileSupport === 'full') : DOJO_GAMES;
}
