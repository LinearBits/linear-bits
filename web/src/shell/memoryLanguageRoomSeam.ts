/**
 * Host memory-room seam for Memory Language (`../linear-memory-language/web/`).
 * Exposes Learn-owned room shell, decoder registry, depth-room helpers, house
 * walk selectors, and the lazy decoder loader through `@/shell/`.
 */
export {
  MemoryRoomDialogShell,
  type MemoryRoomDialogContext,
} from '@/surfaces/learning/learn/memory-room/MemoryRoomDialogShell';
export {
  MemoryRoomPreview,
  useMemoryRoomPreview,
} from '@/surfaces/learning/learn/memory-room/MemoryRoomPreview';
export {
  MEMORY_ROOM_CHARACTERS,
  memoryRoomCharacter,
  memoryRoomCharacterId,
  type MemoryRoomCharacterProfile,
} from '@/surfaces/learning/learn/memory-room/decoder/characterRegistry';
export { applyAuthoredHotspots } from '@/surfaces/learning/learn/memory-room/decoder/hotspotPlacement';
export {
  AUTHORED_MEMORY_ROOM_ASSET_PATHS,
  buildMemoryRoomSceneSpec,
  resolveMemoryRoomScene,
  validateMemoryRoomSceneSpec,
} from '@/surfaces/learning/learn/memory-room/decoder/roomDecodeRegistry';
export {
  MEMORY_ROOM_CHARACTER_IDS,
  type MemoryRoomCharacterId,
  type MemoryRoomCharacterRole,
  type MemoryRoomGrammarSlot,
  type MemoryRoomHotspot,
  type MemoryRoomHotspotOrigin,
  type MemoryRoomProbe,
  type MemoryRoomSceneBase,
  type MemoryRoomSceneCharacter,
  type MemoryRoomSceneFact,
  type MemoryRoomSceneSpec,
} from '@/surfaces/learning/learn/memory-room/decoder/types';
export { depthRoomAsset } from '@/surfaces/learning/learn/memory-room/depthRoomAsset';
export { depthSceneOf, withDepthScene } from '@/surfaces/learning/learn/memory-room/depthRoomScene';
export {
  problemMemoryRoomsForPayload,
  problemMemoryRoomsFromPublicArt,
  resolveEntitledProblemMemoryRoom,
} from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
export { withSceneBookMemoryRoom } from '@/surfaces/learning/learn/memory-room/localSceneBookMemoryRooms';
export type { ProblemMemoryRoom } from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';
export { useDepthRooms } from '@/surfaces/learning/learn/memory-room/useDepthRooms';
export {
  buildTonightsWalk,
  type TonightSource,
} from '@/surfaces/learning/learn/memory-rooms/buildTonightsWalk';
export {
  memoryRoomDoorPlate,
  type TonightQueueRow,
} from '@/surfaces/learning/learn/memory-rooms/doorPlate';
export {
  groupDoorsByWing,
  type HouseIndexWing,
} from '@/surfaces/learning/learn/memory-rooms/houseIndex';
export {
  buildMemoryRoomWalk,
  isMemoryRoomDoorVisible,
  loadsLocalDepthPreviews,
  useMemoryRoomWalk,
  type HouseMemoryRoomWalk,
  type MemoryRoomDoor,
  type MemoryRoomWalk,
} from '@/surfaces/learning/learn/memory-rooms/useMemoryRoomWalk';

export function loadMemoryRoomSpecDecode() {
  return import('@/surfaces/learning/learn/memory-room/decoder/specDecode');
}
