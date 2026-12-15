import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import type { MemoryRoomSceneSpec } from './decoder/types';
import {
  DEPTH_SCENE_TITLE,
  type DepthRoomCard,
  type DepthRoomLookup,
  type DepthSceneOverlay,
} from './depthRoomTypes';
import { withDepthRoomSpec } from './localDepthRoomSpecs';
import {
  AUTHOR_BEAST_STANDALONE_ITEM_IDS,
  depthRoomItemIds,
  localAuthorBeastDepthRoom,
  localProblemSecondSolutionRoom,
  withAuthorBeastDepthScene,
} from './localAuthorBeastDepthRooms';
import { localAuthorBeastStandaloneSolutionSources } from './localAuthorBeastStandaloneSolutions';
import { THREE_SUM_SECOND_SOLUTION_ITEM_IDS } from './localThreeSumSecondSolutionRoom';
import { localTopologicalDepthRoom, withTopologicalDepthScene } from './localTopologicalDepthRoom';
import { twoSumFamilySecondSolutionItemIds } from './localTwoSumFamilySecondSolutionRooms';

/** Every id a depth room, second solution or standalone solution answers to. */
export function depthRoomLookupItemIds(): readonly string[] {
  return [
    ...new Set([
      ...depthRoomItemIds(),
      ...THREE_SUM_SECOND_SOLUTION_ITEM_IDS,
      ...twoSumFamilySecondSolutionItemIds(),
      ...AUTHOR_BEAST_STANDALONE_ITEM_IDS,
      'topological-sort',
    ]),
  ].sort();
}

/**
 * One item's depth rooms as data: the door of each room with the scene it lays
 * over its base. The authoring build reads this directly; the export
 * (`scripts/generators/export-depth-rooms.mts`) runs it as a production build
 * for every id, and the API serves the result.
 */
export function depthRoomLookup(itemId: string): DepthRoomLookup | null {
  const authorBeast = localAuthorBeastDepthRoom(itemId, '');
  const topological = authorBeast ? null : localTopologicalDepthRoom(itemId, '');
  const second = localProblemSecondSolutionRoom(itemId, '');
  const primary = authorBeast
    ? card(authorBeast, (scene) => withAuthorBeastDepthScene(scene, itemId, authorBeast.id))
    : topological
      ? card(topological, withTopologicalDepthScene)
      : null;
  const secondCard = second
    ? card(second, (scene) => withAuthorBeastDepthScene(scene, itemId, second.id))
    : null;
  const solutions = localAuthorBeastStandaloneSolutionSources(itemId);
  if (!primary && !secondCard && solutions.length === 0) return null;
  return { primary, second: secondCard, solutions };
}

function card(
  room: ProblemMemoryRoom,
  build: (scene: MemoryRoomSceneSpec) => MemoryRoomSceneSpec,
): DepthRoomCard {
  return { ...room, depthScene: withDepthRoomSpec(depthSceneOverlay(build), room) };
}

// The builders only spread their base and read its title, so building over a
// base that holds nothing but the title placeholder leaves exactly the fields
// they lay.
function depthSceneOverlay(
  build: (scene: MemoryRoomSceneSpec) => MemoryRoomSceneSpec,
): DepthSceneOverlay {
  const base = { title: DEPTH_SCENE_TITLE } as MemoryRoomSceneSpec;
  const built: Readonly<Record<string, unknown>> = build(base);
  const kept: Readonly<Record<string, unknown>> = base;
  return Object.fromEntries(
    Object.entries(built).filter(([key, value]) => value !== undefined && value !== kept[key]),
  ) as DepthSceneOverlay;
}
