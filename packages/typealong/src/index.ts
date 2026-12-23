export { computeAchievements } from './typeAlongAchievements';
export type { Achievement, AchievementInput } from './typeAlongAchievements';
export { buildCommentMask, isGoRawBacktickLang, isHashCommentLang } from './typeAlongComments';
export { analyzeAlgorithm } from './typeAlongConcepts';
export type { AlgorithmBrief, ConceptGlyph } from './typeAlongConcepts';
export {
  accuracy,
  applyKey,
  countMeaningful,
  createState,
  isDigit,
  isKeyword,
  isSkippable,
  isTypeable,
  isWhitespace,
  isWordChar,
  lineIndexAt,
  meaningfulLength,
  normalizeSource,
  progress,
  skipSkippable,
  spanCount,
  spanForLines,
  splitSections,
  splitUnits,
  trimTrailing,
  typeableLines,
  typedCount,
  wordBoundsAround,
} from './typeAlongEngine';
export type { Granularity, TypeAlongState, TypeSpan } from './typeAlongEngine';
export { explainLine } from './typeAlongExplain';
export type { ExplainKind, LineExplain } from './typeAlongExplain';
export { sectionize } from './typeAlongSections';
export type { CodeSection, SectionKind } from './typeAlongSections';
export { tokenizeLine } from './typeAlongSyntax';
export type { SynType } from './typeAlongSyntax';
export { runMeaningfulTotals, runProgressTotals } from './typeAlongUnitProgress';
export { NOOP_TYPEALONG_SOUND, createTypeAlongSound } from './sound';
export type { SoundPack, SoundWaveType, ToneCue, TonePlayer, TypeAlongSound } from './sound';
