import { DOJO_GAME_ID_BY_ARCADE_KIND, getDojoGame } from '@/content/dojo/dojoRegistry';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import {
  hasProblemArcadeGame,
  problemArcadeEngineForPlugin,
} from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import { tryProblemArcadeGameIdForPlugin } from '@/content/dojo/problem-arcade/problemArcadeId';
import { openDojo, type DojoDialogIdentity } from '@/store/dojo/dojoDialogStore';

export interface ProblemArcadeLaunch {
  pluginId?: string | undefined;
  title: string;
  difficulty?: string | undefined;
  pattern?: string | undefined;
}

export interface ProblemArcadeIdentity extends DojoDialogIdentity {
  c1: string;
  c2: string;
}

export function problemArcadeDialogIdentity(problem: ProblemArcadeLaunch): ProblemArcadeIdentity {
  const kind = problemArcadeEngineForPlugin(problem.pluginId);
  const catalogGameId = kind && DOJO_GAME_ID_BY_ARCADE_KIND[kind];
  const game = catalogGameId ? getDojoGame(catalogGameId) : undefined;
  return {
    title: problem.title,
    concept: ['Game Dojo', game?.title, problem.difficulty, problem.pattern]
      .filter(Boolean)
      .join(' · '),
    c1: game?.c1 ?? '#0ea5e9',
    c2: game?.c2 ?? '#7c3aed',
  };
}

/** This problem's own instance of a keyboard game, or null when it has none. */
export function problemArcadeGameIdForLaunch(problem: ProblemArcadeLaunch): string | null {
  const gameId = tryProblemArcadeGameIdForPlugin(problem.pluginId);
  return gameId && hasProblemArcadeGame(problem.pluginId) ? gameId : null;
}

export function openProblemArcadeDojo(
  problem: ProblemArcadeLaunch,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const gameId = problemArcadeGameIdForLaunch(problem);
  if (!gameId) return false;
  openDojo({ gameId, identity: problemArcadeDialogIdentity(problem) }, runtime);
  return true;
}
