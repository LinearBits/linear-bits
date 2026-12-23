/**
 * Host seam for Memory Language (`../linear-memory-language/web/`).
 * Exposes Learn-owned hooks, store selectors, persistence helpers, and shared
 * domain types through the sanctioned `@/shell/` host boundary.
 */
export type { CodeVariant } from '@/domain/learn/codeVariants';
export { useTokenPriceSheet } from '@/hooks/tokenPriceSheet';
export { usePageSeo } from '@/hooks/useDocumentTitle';
export { useNarrationEnabled, useSpokenLine } from '@/hooks/useNarration';
export { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
export { useProblemPagerNavigation, type StudioPagerDirection } from '@/hooks/useProblemPager';
export { useSeoRoute } from '@/hooks/useSeoRoute';
export { useTokens } from '@/hooks/useTokens';
export { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
export { useStaffAccess } from '@/store/billing/staffAccess';
export { buildWorkspaceEntryUrl } from '@/store/navigation/shareState';
export {
  MEMORY_LANGUAGE_PROGRESS_STORAGE_KEY,
  memoryLanguageGuestProgressSnapshot,
} from '@/store/persistence/memoryLanguageGuestProgress';
export {
  markMemoryLanguageQuizMastered,
  useMemoryLanguageQuizProgress,
} from '@/store/persistence/memoryLanguageQuizProgress';
export {
  chooseMemoryRoom,
  resetMemoryRoomChoice,
  useMemoryRoomChoice,
  useMemoryRoomChoices,
} from '@/store/persistence/memoryRoomChoices';
export {
  readStorageText,
  removeStorageValue,
  tryRemoveStorageValue,
  tryWriteStorageText,
  writeStorageText,
} from '@/store/persistence/storage';
export { STORAGE_KEYS } from '@/store/storageKeys';
export { useLearningStateResolver } from '@/store/study';
export {
  clearGalleryPagerSession,
  useGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
export { practiceWalkIds, usePagerScopeDeps } from '@/store/study/pagerItems';
export {
  disposeSession,
  ensureSession,
  type TaSessionInputs,
} from '@/store/typealong/typeAlongSession';
export { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
export { useOptionalWorkspaceNavigation } from '@/store/workspace';
