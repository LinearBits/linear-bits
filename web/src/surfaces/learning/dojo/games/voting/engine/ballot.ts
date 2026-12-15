/**
 * Pure Boyer–Moore majority-vote engine for the Ballot Box dojo game.
 * One candidate card, one counter dial, ballots streaming past one at a time.
 * The whole algorithm is three decisions: adopt when the dial is empty, support
 * a match, cancel a difference — and the strict majority must survive, because
 * every cancel pairs one of its ballots with at most one rival ballot.
 */

export interface BallotLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  /** Party glyphs, one per ballot; always contains a strict majority element. */
  stream: string[];
  par: number;
}

export interface BallotState {
  /** Next ballot to count. */
  index: number;
  /** Party on the candidate card, or null while the dial is empty. */
  candidate: string | null;
  counter: number;
  done: boolean;
}

export type BallotMove = { kind: 'adopt' } | { kind: 'support' } | { kind: 'against' };

type BallotMoveError = 'done' | 'counterHolds' | 'counterEmpty' | 'notMatching' | 'matching';

export type BallotMoveResult =
  | { ok: true; state: BallotState; kind: BallotMove['kind'] }
  | { ok: false; reason: BallotMoveError };

export function createState(level: BallotLevel): BallotState {
  return { index: 0, candidate: null, counter: 0, done: level.stream.length === 0 };
}

export function currentBallot(level: BallotLevel, state: BallotState): string | null {
  return state.done ? null : (level.stream[state.index] ?? null);
}

export function isComplete(state: BallotState): boolean {
  return state.done;
}

/** The one correct decision for the current ballot, or null once counted out. */
export function expectedMove(level: BallotLevel, state: BallotState): BallotMove['kind'] | null {
  const ballot = currentBallot(level, state);
  if (ballot === null) return null;
  if (state.counter === 0) return 'adopt';
  return ballot === state.candidate ? 'support' : 'against';
}

/** The strict majority element of a stream, or null when none exists. */
export function strictMajority(stream: readonly string[]): string | null {
  const counts = new Map<string, number>();
  for (const glyph of stream) counts.set(glyph, (counts.get(glyph) ?? 0) + 1);
  for (const [glyph, count] of counts) if (count * 2 > stream.length) return glyph;
  return null;
}

export function applyMove(
  level: BallotLevel,
  state: BallotState,
  move: BallotMove,
): BallotMoveResult {
  if (state.done) return { ok: false, reason: 'done' };
  const ballot = level.stream[state.index]!;

  if (move.kind === 'adopt') {
    // Adopting is only honest when the past has fully cancelled itself out.
    if (state.counter > 0) return { ok: false, reason: 'counterHolds' };
    return {
      ok: true,
      kind: move.kind,
      state: {
        index: state.index + 1,
        candidate: ballot,
        counter: 1,
        done: state.index + 1 >= level.stream.length,
      },
    };
  }

  if (state.counter === 0) return { ok: false, reason: 'counterEmpty' };

  if (move.kind === 'support') {
    if (ballot !== state.candidate) return { ok: false, reason: 'notMatching' };
    return {
      ok: true,
      kind: move.kind,
      state: {
        ...state,
        index: state.index + 1,
        counter: state.counter + 1,
        done: state.index + 1 >= level.stream.length,
      },
    };
  }

  // against: only a differing ballot cancels a supporter.
  if (ballot === state.candidate) return { ok: false, reason: 'matching' };
  return {
    ok: true,
    kind: move.kind,
    state: {
      ...state,
      index: state.index + 1,
      counter: state.counter - 1,
      done: state.index + 1 >= level.stream.length,
    },
  };
}

export interface CanonicalRun {
  actions: number;
  state: BallotState;
}

/**
 * The textbook run: one correct decision per ballot, so par is exactly the
 * stream length. Throws when the stream breaks the algorithm's promise — no
 * strict majority means the survivor is not guaranteed, and that is not a level.
 */
export function simulateCanonical(level: BallotLevel): CanonicalRun {
  let state = createState(level);
  let actions = 0;
  for (let guard = 0; guard <= level.stream.length; guard += 1) {
    if (isComplete(state)) {
      const majority = strictMajority(level.stream);
      if (majority === null) throw new Error(`no strict majority in ${level.id}`);
      if (state.candidate !== majority)
        throw new Error(`canonical count on ${level.id} did not settle on the majority`);
      return { actions, state };
    }
    const result = applyMove(level, state, { kind: expectedMove(level, state)! });
    if (!result.ok) throw new Error(`canonical count blocked on ${level.id}: ${result.reason}`);
    state = result.state;
    actions += 1;
  }
  throw new Error(`canonical count did not finish ${level.id}`);
}

export const LEVELS: BallotLevel[] = [
  {
    id: 'vt-01',
    title: 'Landslide',
    objective: 'Count six ballots without the dial ever emptying.',
    lesson:
      'The card holds one name and the dial holds one number — that is the entire memory of the count. A matching ballot climbs the dial, a differing one drops it, and in a landslide the dial never touches zero.',
    stream: ['A', 'A', 'B', 'A', 'A', 'B'],
    par: 6,
  },
  {
    id: 'vt-02',
    title: 'The dial hits zero',
    objective: 'Ride the dial to zero and hand the card to a new candidate.',
    lesson:
      'When the dial empties, the past has cancelled itself out exactly: every counted supporter was paired against one rival. The count restarts fresh, and the very next ballot takes the card — whoever it is.',
    stream: ['B', 'A', 'A', 'B', 'B', 'B', 'B'],
    par: 7,
  },
  {
    id: 'vt-03',
    title: 'Pure cancellation',
    objective: 'Cancel through a perfect alternation and see who is left standing.',
    lesson:
      'Alternation is the pairing argument made visible: each drop of the dial pairs one majority ballot with one minority ballot, at most. The strict majority has more than everyone else combined, so it always keeps an unpaired ballot.',
    stream: ['C', 'D', 'C', 'D', 'C', 'D', 'C'],
    par: 7,
  },
  {
    id: 'vt-04',
    title: 'The late surge',
    objective: 'Watch an early leader get erased by a late surge.',
    lesson:
      'The card is a hypothesis, not a verdict. An early leader can ride the dial for a while, but the moment its support is fully cancelled the dial forgets it — and only the true majority can outlast every cancellation.',
    stream: ['R', 'R', 'R', 'G', 'G', 'G', 'G', 'G', 'R'],
    par: 9,
  },
  {
    id: 'vt-05',
    title: 'The full count',
    objective: 'Run a full election night count in a single pass.',
    lesson:
      'One pass, one card, one counter — no tally table, no second array. Whatever survives must be the strict majority: it cannot be paired away, because every cancel consumes at most one of its ballots and exactly one rival ballot.',
    stream: ['K', 'M', 'K', 'K', 'M', 'K', 'M', 'M', 'K', 'K', 'M', 'K', 'K', 'K'],
    par: 14,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
