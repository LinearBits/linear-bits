import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsAEPart1 } from './localRemainingDepthRoomsAEPart1';
import { remainingDepthRoomsAEPart2 } from './localRemainingDepthRoomsAEPart2';

export const remainingDepthRoomsAE: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsAEPart1,
  ...remainingDepthRoomsAEPart2,
};
