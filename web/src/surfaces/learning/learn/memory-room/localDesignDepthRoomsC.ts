import rooms from '@linearbits/course-design/memory-rooms/c';
import type { DepthRoom } from './localAuthorBeastDepthRooms';

export const designDepthRoomsC = rooms as unknown as Readonly<Record<string, DepthRoom>>;
