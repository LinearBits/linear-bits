import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsNPart1 } from './localRemainingDepthRoomsNPart1';
import { remainingDepthRoomsNPart2 } from './localRemainingDepthRoomsNPart2';

export const remainingDepthRoomsN: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsNPart1,
  ...remainingDepthRoomsNPart2,
};
