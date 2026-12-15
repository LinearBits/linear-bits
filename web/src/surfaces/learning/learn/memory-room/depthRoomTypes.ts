import type { SolutionCodeVariant } from '@/domain/learn/codeVariants';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import type { MemoryRoomSceneSpec } from './decoder/types';

/** Stands in for the scene title inside an overlay; filled when the overlay is laid. */
export const DEPTH_SCENE_TITLE = '{{scene.title}}';

/** The scene fields a depth room lays over its base scene. Data only, so the API can carry it. */
export type DepthSceneOverlay = Readonly<Partial<MemoryRoomSceneSpec>>;

/** A depth room's door, carrying the scene it lays over its base. */
export type DepthRoomCard = ProblemMemoryRoom & Readonly<{ depthScene: DepthSceneOverlay }>;

/** A painting's file name without its folder or extension: how a spec names the plate it describes. */
export function plateStem(path: string): string {
  return (path.split(/[\\/]/).at(-1) ?? '').replace(/\.[a-z0-9]+$/i, '');
}

/** What one item id opens among the depth rooms. */
export type DepthRoomLookup = Readonly<{
  primary: DepthRoomCard | null;
  second: DepthRoomCard | null;
  solutions: readonly SolutionCodeVariant[];
}>;
