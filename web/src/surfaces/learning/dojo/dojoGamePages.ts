import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { isProblemArcadeGameId } from '@/content/dojo/problem-arcade/problemArcadeId';
import { DOJO_GAME_MODULES } from './games/dojoGameModules';

/**
 * Every Dojo page is lazy-loaded inside the shared dialog host, from the
 * single place each game names its modules.
 */
const DOJO_GAME_PAGES: Record<string, LazyExoticComponent<ComponentType>> = Object.fromEntries(
  Object.entries(DOJO_GAME_MODULES).map(([gameId, module]) => [gameId, lazy(module.page)]),
);

const PROBLEM_ARCADE_DOJO_PAGE = lazy(() =>
  import('./problem-arcade/ProblemArcadeDojoPage').then((module) => ({
    default: module.ProblemArcadeDojoPage,
  })),
);

/**
 * Resolve a shared pattern page or a problem's own arcade game.
 * `gameId` comes from the `#g/{id}` hash, so the page table is read by own key
 * only — `#g/constructor` must not hand back `Object` as a component.
 */
export function dojoGamePageFor(
  gameId: string | null | undefined,
): LazyExoticComponent<ComponentType> | undefined {
  if (!gameId) return undefined;
  if (hasOwn(DOJO_GAME_PAGES, gameId)) return DOJO_GAME_PAGES[gameId];
  return isProblemArcadeGameId(gameId) ? PROBLEM_ARCADE_DOJO_PAGE : undefined;
}
