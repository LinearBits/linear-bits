/**
 * Planning Poker — pure domain logic.
 *
 * `PokerState` is the host-authoritative shared snapshot for the room (nested
 * under `RoomState.poker`). Everything here is a pure function so it is unit
 * testable and safe to call from both the host (which owns and publishes state)
 * and guests (which read it). Vote *values* are only ever present in
 * `PokerState.votes` after the host reveals — during voting the host publishes
 * only `votedIds` so nobody sees the numbers early.
 */
export {
  MAX_STORIES,
  activeStory,
  initialPokerState,
  isPokerState,
  localizePokerClock,
  nextIncompleteStoryId,
  resetRound,
  reveal,
  revoteOutliers,
  sessionProgress,
  setAutoReveal,
  setDeck,
  setRevealAt,
  setRevealFlair,
  setTimer,
  setVotedIds,
  stampServerClock,
  type PokerState,
  type PokerStory,
  type PokerStoryPriority,
  type VoteConfidence,
  type VoteMetadata,
} from './pokerModel';
export {
  agreementLabel,
  buildRetrospectiveSummary,
  buildSessionCsv,
  buildSessionSummary,
  buildSlackSummary,
  computeStats,
  isSpecialCard,
  nearestFaceAtLeast,
  parseCardValue,
  sessionRecap,
  type PokerStats,
} from './pokerStats';
export {
  acceptEstimateAndAdvance,
  acceptRevealedEstimate,
  addStories,
  addStory,
  duplicateStory,
  parseStoryLines,
  parseStoryLinesWithMetadata,
  removeStory,
  renameStory,
  reorderStory,
  setActiveStory,
  setEstimate,
  setStoryNotes,
  setStoryPriority,
} from './pokerStories';
