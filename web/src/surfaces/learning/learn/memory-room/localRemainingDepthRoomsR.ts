import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsRPart1 } from './localRemainingDepthRoomsRPart1';
import { remainingDepthRoomsRPart2 } from './localRemainingDepthRoomsRPart2';

export const remainingDepthRoomsR: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsRPart1,
  ...remainingDepthRoomsRPart2,
};
