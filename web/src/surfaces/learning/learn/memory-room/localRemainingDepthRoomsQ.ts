import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsQPart1 } from './localRemainingDepthRoomsQPart1';
import { remainingDepthRoomsQPart2 } from './localRemainingDepthRoomsQPart2';

export const remainingDepthRoomsQ: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsQPart1,
  ...remainingDepthRoomsQPart2,
};
