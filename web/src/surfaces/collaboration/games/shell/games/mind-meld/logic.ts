/** A single option index: 0 = option a, 1 = option b. */
export type MeldChoice = 0 | 1;

export type CompatibilityKey = 'twoPeas' | 'prettyInTune' | 'opposites';

/** Do the two picks for a prompt match? */
export function isMatch(mine: MeldChoice, theirs: MeldChoice): boolean {
  return mine === theirs;
}

/**
 * Playful compatibility key based on how in-sync the players were.
 * Works off a 0..1 ratio so it serves both the 2-player matched-count and the
 * N-player group-sync percentage.
 * >=80% two peas · >=50% pretty in tune · else opposites attract.
 */
export function compatibilityKeyFromRatio(ratio: number): CompatibilityKey {
  if (ratio >= 0.8) return 'twoPeas';
  if (ratio >= 0.5) return 'prettyInTune';
  return 'opposites';
}

/**
 * Playful compatibility key based on how many prompts synced up.
 * >=80% two peas · >=50% pretty in tune · else opposites attract.
 */
export function compatibilityKey(score: number, total: number): CompatibilityKey {
  if (total <= 0) return 'opposites';
  return compatibilityKeyFromRatio(score / total);
}

/**
 * Plurality agreement for a single group round: the fraction of answers that
 * landed on the most-popular option. 1.0 = everyone agreed; 0.5 = a dead split.
 * Undecided (null) picks are ignored; an all-empty round scores 0.
 */
export function pluralityAgreement(choices: (MeldChoice | null)[]): number {
  let a = 0;
  let b = 0;
  for (const c of choices) {
    if (c === 0) a++;
    else if (c === 1) b++;
  }
  const answered = a + b;
  if (answered === 0) return 0;
  return Math.max(a, b) / answered;
}

/**
 * Group sync percentage (0..100) averaged over every round played. Each round
 * contributes its plurality agreement; the mean is scaled to a whole percent.
 * Rounds with no answers are skipped so a partial game reads fairly.
 */
export function groupSyncPercent(rounds: (MeldChoice | null)[][]): number {
  const scored = rounds
    .map((r) => ({ agreement: pluralityAgreement(r), answered: r.some((c) => c !== null) }))
    .filter((r) => r.answered);
  if (scored.length === 0) return 0;
  const mean = scored.reduce((sum, r) => sum + r.agreement, 0) / scored.length;
  return Math.round(mean * 100);
}

/**
 * Host-authoritative game state, mirrored to every client (players + late
 * joiners + spectators) via publishState. `answers[round][peerId] = choice`.
 */
export interface MeldState {
  round: number;
  phase: 'answer' | 'reveal' | 'over';
  /** Epoch ms when the answer window closes; null outside the answer phase. */
  deadline: number | null;
  answers: Record<number, Record<string, MeldChoice>>;
}

export function isMeldState(v: unknown): v is MeldState {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.round === 'number' &&
    typeof o.phase === 'string' &&
    (o.phase === 'answer' || o.phase === 'reveal' || o.phase === 'over') &&
    (o.deadline === null || typeof o.deadline === 'number') &&
    typeof o.answers === 'object' &&
    o.answers !== null
  );
}

export function freshMeldState(): MeldState {
  return { round: 0, phase: 'answer', deadline: null, answers: {} };
}

/** Picks for one round, ordered to match the player roster. */
export function roundPicks(
  state: MeldState,
  round: number,
  players: readonly { id: string }[],
): (MeldChoice | null)[] {
  const row = state.answers[round] ?? {};
  return players.map((p) => (p.id in row ? (row[p.id] ?? null) : null));
}

/** A round reads as "in sync": both picks equal for two, three quarters agreeing for a group. */
export function roundSynced(picks: (MeldChoice | null)[], isGroup: boolean): boolean {
  return isGroup
    ? pluralityAgreement(picks) >= 0.75
    : picks.length >= 2 && picks[0] !== null && picks[0] === picks[1];
}

/** The option most of the room picked; a tie falls back to option a. */
export function pluralityChoice(picks: (MeldChoice | null)[]): MeldChoice {
  let a = 0;
  let b = 0;
  for (const c of picks) {
    if (c === 0) a++;
    else if (c === 1) b++;
  }
  return b > a ? 1 : 0;
}

/** Two-player score: revealed rounds where the first two seats picked the same option. */
export function matchedRounds(
  state: MeldState,
  players: readonly { id: string }[],
  total: number,
): number {
  let n = 0;
  for (let r = 0; r <= Math.min(state.round, total - 1); r++) {
    if (state.phase === 'answer' && r === state.round) continue;
    const [first, second] = roundPicks(state, r, players);
    if (first != null && second != null && isMatch(first, second)) n++;
  }
  return n;
}

/** Every revealed round's picks, oldest first; the open round stays hidden. */
export function revealedRoundRows(
  state: MeldState,
  players: readonly { id: string }[],
  total: number,
): (MeldChoice | null)[][] {
  const last =
    state.phase === 'over' ? total - 1 : state.phase === 'reveal' ? state.round : state.round - 1;
  const rows: (MeldChoice | null)[][] = [];
  for (let r = 0; r <= last; r++) rows.push(roundPicks(state, r, players));
  return rows;
}
