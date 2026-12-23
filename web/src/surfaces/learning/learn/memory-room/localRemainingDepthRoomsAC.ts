import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsACPart1 } from './localRemainingDepthRoomsACPart1';
import { remainingDepthRoomsACPart2 } from './localRemainingDepthRoomsACPart2';

export const remainingDepthRoomsAC: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsACPart1,
  ...remainingDepthRoomsACPart2,
};
