/**
 * Host content seam for Memory Language (`../linear-memory-language/web/`).
 * Exposes Learn-owned catalog data, grammar helpers, generated art/quiz tables,
 * and lazy loaders for large generated cast datasets.
 */
export { DEPTH_ROOM_LANGUAGE_STEP_SHARDS } from '@/content/_generated/depthRoomLanguageSteps';
export { MEMORY_LANGUAGE_CIPHER_ART } from '@/content/_generated/memoryLanguageCipherArt';
export { MEMORY_LANGUAGE_PUBLIC_INFERENCES } from '@/content/_generated/memoryLanguagePublicInferences2026_10_24';
export { MEMORY_LANGUAGE_QUIZ_IMAGES } from '@/content/_generated/memoryLanguageQuizImages';
export {
  TWO_POINTER_FAMILY_CODE_SHARE,
  TWO_POINTER_FAMILY_CODE_SHARE_IDS,
} from '@/content/_generated/twoPointerFamilyCodeShare';
export type { Catalog } from '@/content/catalog';
export { useCatalog } from '@/content/catalogLive';
export type { CatalogAccessVerdict } from '@/content/catalogLock';
export { useLiveCatalog } from '@/content/catalogStore';
export { cipherArtSnapshot, loadCipherArt, type CipherArtManifest } from '@/content/cipherArt';
export { resolveSectionRef } from '@/content/memoryRoomGrammar/grammarModel';
export { parseGrammarMarkdown } from '@/content/memoryRoomGrammar/parseGrammarMarkdown';
export type {
  GrammarBlock,
  GrammarListItem,
  GrammarSection,
  MemoryRoomGrammar,
} from '@/content/memoryRoomGrammar/types';
export { hasMemoryRoomSpecIdentity } from '@/content/memoryRoomSpecIdentities';
export { hasPublishedSceneBookMemoryRooms } from '@/content/memoryRooms/sceneBookMemoryRoomVariants';
export type { ProblemBrief } from '@/content/runtimeProblemBriefs';
export {
  useSimilarProblems,
  type SimilarProblem,
  type SimilarRelation,
} from '@/content/similarProblems';
export {
  TWO_POINTER_MEMORY_BY_ID,
  TWO_POINTER_MEMORY_FAMILY,
  TWO_POINTER_SECOND_SOLUTION_STRUCTURES,
  twoPointerMotion,
  type TwoPointerMemoryEntry,
} from '@/content/twoPointerMemoryFamily';
export type { Difficulty, Item } from '@/content/types';

export function loadMemoryRoomPublicCast() {
  return import('@/content/_generated/memoryRoomPublicCast');
}
