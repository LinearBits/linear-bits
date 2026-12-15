import { isAuthoredProblemDojoPluginId } from '../problem/authoredProblemDojos';
import { PROBLEM_ARCADE_ENGINES } from './_generated/problemArcadeIndex';
import { normalizeGamePluginId } from '../prefixedGameId';
import { PROBLEM_ARCADE_LEVEL_IDS, type ProblemArcadeEngineKind } from './problemArcadeEngines';
import { pluginIdFromProblemArcadeGameId } from './problemArcadeId';

/** The keyboard game this problem plays as, or undefined when it has none. */
export function problemArcadeEngineForPlugin(
  pluginId: string | null | undefined,
): ProblemArcadeEngineKind | undefined {
  const normalized = normalizeGamePluginId(pluginId);
  if (!normalized || !isAuthoredProblemDojoPluginId(normalized)) return undefined;
  return PROBLEM_ARCADE_ENGINES[normalized];
}

export function hasProblemArcadeGame(pluginId: string | null | undefined): boolean {
  return problemArcadeEngineForPlugin(pluginId) !== undefined;
}

/** Level ids for one problem's arcade instance; empty when it has no game. */
export function problemArcadeLevelIdsFor(gameId: string): readonly string[] {
  const pluginId = pluginIdFromProblemArcadeGameId(gameId);
  return hasProblemArcadeGame(pluginId) ? PROBLEM_ARCADE_LEVEL_IDS : [];
}
