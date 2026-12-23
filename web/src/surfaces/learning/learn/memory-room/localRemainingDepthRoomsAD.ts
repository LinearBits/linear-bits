import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { remainingDepthRoomsADPart1 } from './localRemainingDepthRoomsADPart1';
import { remainingDepthRoomsADPart2 } from './localRemainingDepthRoomsADPart2';

export const remainingDepthRoomsAD: Readonly<Record<string, DepthRoom>> = {
  ...remainingDepthRoomsADPart1,
  ...remainingDepthRoomsADPart2,
};
