import { DEFAULT_DECK_ID, deckCards, deckIsNumeric, type PokerDeckId } from './decks';

type PokerPhase = 'voting' | 'revealed';

export type PokerStoryPriority = 'P0' | 'P1' | 'P2' | 'P3';

export interface PokerStory {
  id: string;
  title: string;
  /** Final agreed estimate once the team lands on a number. */
  estimate: string | null;
  done: boolean;
  /** Optional description / acceptance criteria shown while estimating. */
  notes?: string | undefined;
  /** Optional priority tag (P0, P1, P2, P3). */
  priority?: PokerStoryPriority | undefined;
}

export type VoteConfidence = 'high' | 'med' | 'low';

export interface VoteMetadata {
  confidence?: VoteConfidence | undefined;
  note?: string | undefined;
}

export interface PokerState {
  deckId: PokerDeckId;
  /** Faces for `deckId === 'custom'`. */
  customCards?: string[];
  stories: PokerStory[];
  activeStoryId: string | null;
  /** Bumped on every revote so clients drop stale local selections. */
  round: number;
  phase: PokerPhase;
  /** peerId → card face. Populated only when `phase === 'revealed'`. */
  votes: Record<string, string>;
  /** Optional peerId → metadata (confidence, reasoning note). */
  voteMetadata?: Record<string, VoteMetadata>;
  /** peerIds that have locked a vote this round (values stay hidden). */
  votedIds: string[];
  /** Wall-clock ms the host-run countdown ends; null when no timer. */
  timerEndsAt?: number | null;
  /** Length the running countdown was started with, so its ring depletes from full. */
  timerDurationMs?: number | null;
  /**
   * `timerEndsAt` and `revealAt` on the room server's clock (see
   * `stampServerClock`). Each device reads them back with its own offset, so a
   * device clock that disagrees with the host's no longer shifts the timer or
   * the reveal. null (or missing, from an older host) falls back to the host's
   * own instants.
   */
  serverTimerEndsAt?: number | null;
  serverRevealAt?: number | null;
  /** Host auto-reveals once every seated player has voted. */
  autoReveal: boolean;
  /**
   * Wall-clock ms the synchronized 3·2·1 reveal flourish lands. While set and
   * in the future the room is counting down to a reveal — the phase is still
   * `voting` but hands are locked. Cleared on reveal / revote.
   */
  revealAt?: number | null;
  /** Host preference: play the 3·2·1 flourish before revealing. */
  revealFlair?: boolean;
}

/**
 * Backlog ceiling. The whole session rides in one room state frame (1 MiB,
 * shared with the toolkit tree); an unbounded paste pushed it past the frame
 * and every later vote, reveal and tool action silently stopped reaching guests.
 * With 160-char titles and 2000-char notes this keeps the backlog well under it.
 */
export const MAX_STORIES = 200;

let idSeq = 0;
/** Stable across reloads so persisted/shared backlogs cannot reuse story ids. */
export function pokerId(prefix = 's'): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `${prefix}${uuid.replace(/-/g, '')}`;
  idSeq += 1;
  return `${prefix}${Date.now().toString(36)}${(performance.now() | 0).toString(36)}${idSeq.toString(36)}`;
}

export function initialPokerState(deckId: PokerDeckId = DEFAULT_DECK_ID): PokerState {
  return {
    deckId,
    stories: [],
    activeStoryId: null,
    round: 1,
    phase: 'voting',
    votes: {},
    votedIds: [],
    timerEndsAt: null,
    autoReveal: true,
    revealAt: null,
    revealFlair: true,
  };
}

export function isPokerState(value: unknown): value is PokerState {
  if (!value || typeof value !== 'object') return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.deckId === 'string' &&
    Array.isArray(s.stories) &&
    typeof s.round === 'number' &&
    (s.phase === 'voting' || s.phase === 'revealed') &&
    !!s.votes &&
    typeof s.votes === 'object' &&
    Array.isArray(s.votedIds)
  );
}

/**
 * The state without the last reveal's confidence and reasoning notes. A round
 * on another story (or deck) carries no card over, so it carries no note
 * either: kept, the previous story's notes showed on every seat while the room
 * voted on the next one.
 */
export function withoutVoteMetadata(state: PokerState): PokerState {
  if (!state.voteMetadata) return state;
  const { voteMetadata: _drop, ...rest } = state;
  return rest;
}

export function activateInsertedStory(
  state: PokerState,
  stories: PokerStory[],
  activeStoryId: string,
): PokerState {
  return {
    ...withoutVoteMetadata(state),
    stories,
    activeStoryId,
    round: state.round + 1,
    phase: 'voting',
    votes: {},
    votedIds: [],
    timerEndsAt: null,
    revealAt: null,
  };
}

export function setDeck(
  state: PokerState,
  deckId: PokerDeckId,
  customCards?: string[],
): PokerState {
  // Changing decks invalidates any in-flight votes.
  const next: PokerState = {
    ...withoutVoteMetadata(state),
    deckId,
    round: state.round + 1,
    phase: 'voting',
    votes: {},
    votedIds: [],
    timerEndsAt: null,
    revealAt: null,
  };
  if (deckId === 'custom') {
    if (customCards) return { ...next, customCards };
    const { customCards: _drop, ...withoutCustom } = next;
    return withoutCustom;
  }
  const { customCards: _drop, ...withoutCustom } = next;
  return withoutCustom;
}

/** Reveal: fold the host's private tally into shared state. */
export function reveal(
  state: PokerState,
  tally: Record<string, string>,
  voteMetadata?: Record<string, VoteMetadata>,
): PokerState {
  if (state.phase === 'revealed') return state;
  return {
    ...state,
    phase: 'revealed',
    votes: { ...tally },
    ...(voteMetadata ? { voteMetadata: { ...voteMetadata } } : {}),
    votedIds: Object.keys(tally),
    timerEndsAt: null,
    revealAt: null,
  };
}

/** New voting round on the same story. */
export function resetRound(state: PokerState): PokerState {
  return {
    ...withoutVoteMetadata(state),
    round: state.round + 1,
    phase: 'voting',
    votes: {},
    votedIds: [],
    timerEndsAt: null,
    revealAt: null,
  };
}

/** Revote only for outliers whose estimates diverged significantly. */
export function revoteOutliers(state: PokerState, outlierPeerIds: string[]): PokerState {
  const outlierSet = new Set(outlierPeerIds);
  const remainingVotes: Record<string, string> = {};
  for (const [id, face] of Object.entries(state.votes)) {
    if (!outlierSet.has(id)) remainingVotes[id] = face;
  }
  const remainingMetadata: Record<string, VoteMetadata> = {};
  if (state.voteMetadata) {
    for (const [id, meta] of Object.entries(state.voteMetadata)) {
      if (!outlierSet.has(id)) remainingMetadata[id] = meta;
    }
  }
  const remainingVotedIds = state.votedIds.filter((id) => !outlierSet.has(id));
  return {
    // Dropped first: when every voter was an outlier, all their old notes stayed.
    ...withoutVoteMetadata(state),
    round: state.round + 1,
    phase: 'voting',
    votes: remainingVotes,
    ...(Object.keys(remainingMetadata).length ? { voteMetadata: remainingMetadata } : {}),
    votedIds: remainingVotedIds,
    timerEndsAt: null,
    revealAt: null,
  };
}

/** Arm the synchronized 3·2·1 flourish; the host reveals when it lands. */
export function setRevealAt(state: PokerState, revealAt: number | null): PokerState {
  if (state.phase !== 'voting') return state;
  // Arming the flourish ends any voting timer, so a timer that expired *into*
  // the reveal doesn't leave a stale "time's up" badge showing during the count.
  return { ...state, revealAt, ...(revealAt != null ? { timerEndsAt: null } : {}) };
}

export function setRevealFlair(state: PokerState, revealFlair: boolean): PokerState {
  return { ...state, revealFlair };
}

export function setVotedIds(state: PokerState, votedIds: string[]): PokerState {
  return { ...state, votedIds };
}

export function setTimer(
  state: PokerState,
  timerEndsAt: number | null,
  durationMs: number | null = null,
): PokerState {
  return { ...state, timerEndsAt, timerDurationMs: timerEndsAt == null ? null : durationMs };
}

/**
 * Pair each instant the host set on its own clock with the same moment on the
 * room server's clock (`offset` = server − this device), as the interview timer
 * does. Only an instant that changed since `prev` is re-stamped, so offset
 * jitter between frames does not move a published end. An unknown offset
 * publishes null and readers keep the host's instant.
 */
export function stampServerClock(
  next: PokerState,
  prev: PokerState,
  offset: number | null,
): PokerState {
  const toServer = (at: number | null | undefined) =>
    at != null && offset != null ? Math.round(at + offset) : null;
  const serverTimerEndsAt =
    next.timerEndsAt === prev.timerEndsAt
      ? (next.serverTimerEndsAt ?? null)
      : toServer(next.timerEndsAt);
  const serverRevealAt =
    next.revealAt === prev.revealAt ? (next.serverRevealAt ?? null) : toServer(next.revealAt);
  if (
    serverTimerEndsAt === (next.serverTimerEndsAt ?? null) &&
    serverRevealAt === (next.serverRevealAt ?? null)
  ) {
    return next;
  }
  return { ...next, serverTimerEndsAt, serverRevealAt };
}

/** The host's instants moved onto this device's clock (`offset` = server − this device). */
export function localizePokerClock(state: PokerState, offset: number | null): PokerState {
  if (offset == null) return state;
  const local = (at: number | null | undefined, server: number | null | undefined) =>
    at != null && typeof server === 'number' && Number.isFinite(server)
      ? Math.round(server - offset)
      : (at ?? null);
  const timerEndsAt = local(state.timerEndsAt, state.serverTimerEndsAt);
  const revealAt = local(state.revealAt, state.serverRevealAt);
  if (timerEndsAt === (state.timerEndsAt ?? null) && revealAt === (state.revealAt ?? null)) {
    return state;
  }
  return { ...state, timerEndsAt, revealAt };
}

export function setAutoReveal(state: PokerState, autoReveal: boolean): PokerState {
  return { ...state, autoReveal };
}

export function activeStory(state: PokerState): PokerStory | null {
  return state.stories.find((s) => s.id === state.activeStoryId) ?? null;
}

/** Next unfinished story in backlog order, wrapping once and never revisiting completed work. */
export function nextIncompleteStoryId(
  stories: PokerStory[],
  activeStoryId: string | null,
): string | null {
  if (stories.length < 2) return null;
  const activeIndex = stories.findIndex((story) => story.id === activeStoryId);
  for (let offset = 1; offset <= stories.length; offset += 1) {
    const story = stories[(activeIndex + offset + stories.length) % stories.length];
    if (story && story.id !== activeStoryId && !story.done) return story.id;
  }
  return null;
}

/** Session progress — stories with a final estimate. */
export function sessionProgress(state: PokerState): { done: number; total: number } {
  return {
    done: state.stories.filter((s) => s.estimate != null).length,
    total: state.stories.length,
  };
}

export { deckCards, deckIsNumeric };
