import type { PokerDeckId } from './decks';
import type { PokerStats, PokerStory, PokerStoryPriority, VoteConfidence } from './logic';

export type PokerRoomState = { tool?: string; poker?: unknown };

export const COLLECT_TIMEOUT_MS = 1200;
/** Voter → host frames never fan out to the room: a value must not reach a peer early. */
export const TO_HOST = { to: 'host' } as const;
/** Length of the synchronized 3·2·1 reveal flourish. */
export const REVEAL_COUNTDOWN_MS = 2600;
/**
 * Floor for the reveal-recovery timer. A host that reloads in the last moments
 * of a countdown has an empty `committed` set until the `resync` round-trip
 * completes; firing the collect immediately would reveal an empty round and drop
 * the guests' in-flight votes. Waiting at least this long lets resync heal first.
 */
export const REVEAL_RESYNC_GRACE_MS = 500;
export const LOCAL_SELF_ID = 'poker-local-self';

export interface PokerParticipant {
  id: string;
  name: string;
  color: string;
  isSelf: boolean;
  isHost: boolean;
  voted: boolean;
  /** Revealed face — null while voting or if they didn't vote. */
  vote: string | null;
  /** Revealed confidence level. */
  confidence?: VoteConfidence | undefined;
  /** Revealed reasoning note. */
  note?: string | undefined;
}

export interface PlanningPokerVM {
  ready: boolean;
  isHost: boolean;
  isSpectator: boolean;
  /** No live room — the whole session runs locally until one starts. */
  solo: boolean;
  selfId: string | null;

  deckId: PokerDeckId;
  cards: string[];
  customCards: string[] | undefined;
  numericDeck: boolean;

  stories: PokerStory[];
  activeStory: PokerStory | null;
  progress: { done: number; total: number };

  phase: 'voting' | 'revealed';
  round: number;
  myVote: string | null;
  myConfidence: VoteConfidence;
  setMyConfidence: (confidence: VoteConfidence) => void;
  myNote: string;
  setMyNote: (note: string) => void;
  nudgeToast: string | null;
  votedCount: number;
  seatedCount: number;

  participants: PokerParticipant[];
  spectators: PokerParticipant[];

  stats: PokerStats | null;

  timerEndsAt: number | null;
  /** Length the running countdown started with; null for a timer from an older host. */
  timerDurationMs: number | null;
  autoReveal: boolean;
  /** Wall-clock ms the synchronized reveal lands; null when not counting down. */
  revealAt: number | null;
  /** Room is mid-flourish — hands are locked, reveal is imminent. */
  countingDown: boolean;
  /** Host preference: play the 3·2·1 flourish before revealing. */
  revealFlair: boolean;

  // ── Actions (guarded — no-ops when not permitted) ──
  castVote: (face: string, confidence?: VoteConfidence, note?: string) => void;
  clearVote: () => void;
  reveal: () => void;
  reset: () => void;
  nudgeRemaining: () => void;
  revoteOutliers: (outlierIds: string[]) => void;
  addStory: (title: string, priority?: PokerStoryPriority) => void;
  addStories: (titles: string[]) => void;
  removeStory: (id: string) => void;
  renameStory: (id: string, title: string) => void;
  setStoryNotes: (id: string, notes: string) => void;
  setStoryPriority: (id: string, priority?: PokerStoryPriority) => void;
  reorderStory: (id: string, direction: 'up' | 'down') => void;
  duplicateStory: (id: string) => void;
  selectStory: (id: string) => void;
  setEstimate: (id: string, estimate: string | null) => void;
  acceptEstimate: (value: string) => void;
  acceptAndNext: (value: string, nextStoryId: string) => void;
  setDeck: (deckId: PokerDeckId, customCards?: string[]) => void;
  startTimer: (seconds: number) => void;
  cancelTimer: () => void;
  setAutoReveal: (on: boolean) => void;
  setRevealFlair: (on: boolean) => void;
}
