import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsOPart1 } from './localRemainingDepthRoomsOPart1';
import { remainingDepthRoomsOPart2 } from './localRemainingDepthRoomsOPart2';

export const remainingDepthRoomsO: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsOPart1,
  ...remainingDepthRoomsOPart2,
};
