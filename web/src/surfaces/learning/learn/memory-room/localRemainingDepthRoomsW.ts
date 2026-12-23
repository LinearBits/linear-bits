import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsWPart1 } from './localRemainingDepthRoomsWPart1';
import { remainingDepthRoomsWPart2 } from './localRemainingDepthRoomsWPart2';

export const remainingDepthRoomsW: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsWPart1,
  ...remainingDepthRoomsWPart2,
};
