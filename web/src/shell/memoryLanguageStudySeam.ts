/**
 * Host study seam for Memory Language (`../linear-memory-language/web/`).
 * Exposes Learn-owned memory-room study engines, drill/recall logs, operator
 * and orbit controls, and problem launcher chips through `@/shell/`.
 */
export {
  buildStepCode,
  buildStepLanguage,
  codeLanguageName,
  memoryRoomDepthLadder,
  type MemoryRoomBuildStep,
  type MemoryRoomDepthLadder,
  type MemoryRoomDepthRungId,
} from '@/surfaces/learning/learn/memory-room/study/depthLadder';
export {
  MEMORY_ROOM_HOUSE_SCORE_ID,
  drillScoresFor,
  drillWeakness,
  recordDrillScore,
  resetMemoryRoomDrillScoresForTests,
  useDrillLog,
  type MemoryRoomDrillScore,
} from '@/surfaces/learning/learn/memory-room/study/drillScores';
export { formatStepCode } from '@/surfaces/learning/learn/memory-room/study/formatStepCode';
export {
  cueCodeBlock,
  cueCodeDisplay,
  cueTokens,
  matchCueLines,
  type CueLineMatch,
} from '@/surfaces/learning/learn/memory-room/study/inferredCode';
export {
  checkLanguageSteps,
  depthRoomStepShard,
  type StepLanguage,
} from '@/surfaces/learning/learn/memory-room/study/languageStepCheck';
export {
  MEMORY_ROOM_LEITNER_INTERVALS_DAYS,
  leitnerDaysUntilDue,
  leitnerStateFor,
  localDaysBetween,
  recallAgo,
} from '@/surfaces/learning/learn/memory-room/study/leitnerQueue';
export {
  comparableSolutionVariants,
  pickComparableVariant,
  sharedLanguages,
  useMemoryRoomSolution,
  type MemoryRoomSolution,
} from '@/surfaces/learning/learn/memory-room/study/memoryRoomSolutions';
export {
  recallStreak,
  recordRecallAttempt,
  removeRecallAttempt,
  resetMemoryRoomRecallLogForTests,
  useRecallAttempts,
  useRecallLog,
  type MemoryRoomRecallAttempt,
  type MemoryRoomRecallGrade,
} from '@/surfaces/learning/learn/memory-room/study/recallGrades';
export {
  useMemoryRoomRecallReview,
  useMemoryRoomReviewCards,
} from '@/surfaces/learning/learn/memory-room/study/recallReview';
export {
  roomCodeCuesFor,
  type RoomCodeCue,
} from '@/surfaces/learning/learn/memory-room/study/roomCodeCues';
export {
  MAX_ROOM_NOTE,
  setRoomNote,
  useRoomNote,
  type RoomNoteWriteResult,
} from '@/surfaces/learning/learn/memory-room/study/roomNotes';
export { useStudySavedToAccount } from '@/surfaces/learning/learn/memory-room/study/studySync';
export { MemoryRoomOperatorInfo } from '@/surfaces/learning/learn/operator/MemoryRoomOperatorInfo';
export { OrbitButton } from '@/surfaces/learning/learn/orbit/OrbitButton';
export { OrbitReactionBar } from '@/surfaces/learning/learn/orbit/OrbitReactionBar';
export { ProblemDojoLaunchers } from '@/surfaces/learning/learn/problems/ProblemRecallDojo';
export { ProblemAnimationOpenButton } from '@/surfaces/learning/panels/problem/ProblemAnimationOpenButton';
export { ProblemBoundChip } from '@/surfaces/learning/panels/problem/ProblemBoundPopover';
export { useProblemBrief } from '@/surfaces/learning/sync/useProblemBrief';
