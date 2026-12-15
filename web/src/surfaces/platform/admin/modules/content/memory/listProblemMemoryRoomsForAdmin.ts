/**
 * Admin room listing is unfiltered: unpublished and in-review rooms stay on
 * the desk. Learners go through `problemMemoryRooms()`, which hides them.
 */
export { rawProblemMemoryRoomsFromPublicArt as listProblemMemoryRoomsForAdmin } from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
