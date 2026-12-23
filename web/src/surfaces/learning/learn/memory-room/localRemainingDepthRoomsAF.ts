import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsAFPart1 } from './localRemainingDepthRoomsAFPart1';
import { remainingDepthRoomsAFPart2 } from './localRemainingDepthRoomsAFPart2';

export const remainingDepthRoomsAF: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsAFPart1,
  ...remainingDepthRoomsAFPart2,
};
