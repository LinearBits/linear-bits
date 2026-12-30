/**
 * Every lazy edge from Learn into the Memory Language UI (the reader, the
 * memory rooms and the Memory House), in one leaf module. Route-table warmers,
 * surface slots and the `@/lib/memory` hosts load the suite only through these,
 * so no other host file imports it.
 */
import { memoizedImport } from './memoizedImport';

export const loadPatternVerseGallery = memoizedImport(
  () => import('@/surfaces/learning/learn/pattern-verse/PatternVerseGallery'),
);
export const loadMemoryLanguageBiblePage = memoizedImport(
  () => import('@memory/reader/MemoryLanguageBiblePage'),
);
export const loadGrammarSpecDrawer = memoizedImport(
  () => import('@memory/city/components/GrammarSpecDrawer'),
);
export const loadCityWorldStage = memoizedImport(() => import('@memory/city/CityWorldStage'));
export const loadPalaceWorldStage = memoizedImport(
  () => import('@memory/palaces/PalaceWorldStage'),
);
export const loadMemoryLanguageQuizDialog = memoizedImport(
  () => import('@memory/reader/MemoryLanguageQuizDialog'),
);
/** The guest-visible Memory Rooms body (room walk + spec shards + artwork). */
export const prefetchMemoryRooms = memoizedImport(() => import('@memory/house/MemoryRoomsContent'));
export const loadProblemMemoryRoomButton = memoizedImport(
  () => import('@memory/rooms/MemoryRoomDialog'),
);
/** The room decoder behind a memory room's expanded key (mind maps, room dialogs). */
export const loadMemoryRoomKeyExplorer = memoizedImport(
  () => import('@memory/rooms/MemoryRoomExpandedKeyExplorer'),
);
export const loadProblemSimilarDialog = memoizedImport(
  () => import('@memory/similar/ProblemSimilarDialog'),
);
