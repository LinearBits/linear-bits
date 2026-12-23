/**
 * Host access, monetization, tour, and similar-problem seam for Memory Language
 * (`../linear-memory-language/web/`). Keeps lazy plugin metadata and commerce
 * gates isolated from core boot chunks.
 */
export { PLUGIN_META, type PluginMetaEntry } from '@/plugins/_generated/pluginMeta';
export {
  ContentLockChip,
  catalogLockPresentation,
  lockChipKind,
  useLockHold,
  type LockChipKind,
  type LockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
export { ProblemGlyph } from '@/surfaces/learning/learn/marks/ProblemGlyph';
export {
  useCatalogItemAccess,
  useCatalogItemVerdict,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
export {
  DEPTH_ROOMS,
  PREMIUM_CONTENT,
  PROBLEM_SCENES,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
export {
  liveMeterLine,
  nextAllowanceOn,
  tokenCount,
  useUnlockOffer,
} from '@/surfaces/learning/learn/premium/unlockOutcome';
export { useUnlockPrompt } from '@/surfaces/learning/learn/premium/unlockPrompt';
export { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
export {
  RELATION_REASON,
  SIMILAR_MODES,
  SIMILAR_MODE_LABEL,
  difficultyStep,
  doorForItem,
  kinTags,
  recipeSteps,
  roomAvailability,
  sameComplexity,
  splitTags,
  type RoomAvailability,
  type SimilarMode,
} from '@/surfaces/learning/learn/similar/similarKinship';
export {
  PROGRESS_LABEL,
  ProgressGlyph,
  RELATION_ICON,
  SimilarNotice,
  progressOf,
  type SimilarProgress,
} from '@/surfaces/learning/learn/similar/similarParts';
export {
  SIMILAR_DIALOG_RELATIONS,
  useSimilarDialogNeighbours,
} from '@/surfaces/learning/learn/similar/useSimilarDialogNeighbours';
export {
  TOKEN_ACTION_PROBLEM_UNLOCK,
  TOKEN_TARGET_PROBLEM,
} from '@/surfaces/learning/learn/tokens/tokenActions';
export { useProblemTokenAccess } from '@/surfaces/learning/learn/tokens/useProblemTokenAccess';
export { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
export {
  BIGO_CITY_CAST_SUMMARY_BY_ID,
  isBigOCityGuideId,
  type BigOCityGuideId,
} from '@/surfaces/marketing/home/city/bigOCityCastSummary';
