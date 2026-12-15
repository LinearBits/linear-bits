import {
  DOJO_GAME_ID_BY_ARCADE_KIND,
  getDojoGame,
  type DojoGameMeta,
} from '@/content/dojo/dojoRegistry';
import {
  problemArcadeEngineForPlugin,
  problemArcadeLevelIdsFor,
} from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import { problemArcadeGameIdForLaunch } from './openProblemArcadeDojo';

/** Which hands-on game a problem plays, and the level ids its progress counts. */
export interface ProblemHandsOnGame {
  gameId: string;
  kind: 'arcade';
  levelIds: readonly string[];
}

/**
 * The problem's own arcade instance where its family has a keyboard game, or null.
 *
 * Deliberately NOT gated on the bundled offline catalog the way Recall is: the
 * arcade rebuilds its seed at runtime from the plugin summary
 * (buildRuntimeProblemDojoSeed) and walls access on the LIVE catalog item, so
 * the offline snapshot — which only carries the free set — would hide the
 * game on every other problem.
 */
export function problemHandsOnGame(launch: {
  pluginId?: string | undefined;
  title: string;
}): ProblemHandsOnGame | null {
  if (!launch.pluginId) return null;
  const arcadeId = problemArcadeGameIdForLaunch(launch);
  if (!arcadeId) return null;
  return { gameId: arcadeId, kind: 'arcade', levelIds: problemArcadeLevelIdsFor(arcadeId) };
}

/** The catalog game a problem's arcade instance is built on, e.g. Letter Press. */
export function problemArcadeCatalogGame(
  pluginId: string | null | undefined,
): DojoGameMeta | undefined {
  const kind = problemArcadeEngineForPlugin(pluginId);
  const gameId = kind ? DOJO_GAME_ID_BY_ARCADE_KIND[kind] : undefined;
  return gameId ? getDojoGame(gameId) : undefined;
}
