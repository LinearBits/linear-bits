import { createKitRooms, KIT_LOADERS } from '@linearbits/rooms-3d/kitRooms';
import { anchorForRoom } from './anchors';

export { KIT_LOADERS };

export const KIT_ROOMS = createKitRooms(anchorForRoom);
