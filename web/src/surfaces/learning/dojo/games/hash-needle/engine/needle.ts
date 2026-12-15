export interface NeedleLevel {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  par: number;
  text: string;
  pattern: string;
  hint: string;
}

export const LEVEL_IDS = ['hn-01', 'hn-02', 'hn-03', 'hn-04', 'hn-05'] as const;

const BASE = 10;
const MOD = 97;

function charVal(c: string): number {
  const code = c.charCodeAt(0);
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 65 && code <= 90) return code - 64;
  if (code >= 97 && code <= 122) return code - 96;
  return code % 30;
}

export function computeHash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * BASE + charVal(s[i]!)) % MOD;
  }
  return (h + MOD) % MOD;
}

function computePower(m: number): number {
  let p = 1;
  for (let i = 0; i < m - 1; i++) {
    p = (p * BASE) % MOD;
  }
  return p;
}

export const LEVELS: readonly NeedleLevel[] = [
  {
    id: 'hn-01',
    title: 'First Frequency',
    objective: 'Locate 2-digit substring "26" with rolling hash',
    lesson: 'Rolling hash eliminates character checks until hash collision or match.',
    par: 7,
    text: '31415926',
    pattern: '26',
    hint: 'Slide window while hashes differ; verify with [V] when hashes match at index 6.',
  },
  {
    id: 'hn-02',
    title: 'Echoes of Cadence',
    objective: 'Find pattern "CAD" in classic incantation',
    lesson: 'Subtracting the departing character in O(1) keeps the search time linear.',
    par: 5,
    text: 'ABRACADABRA',
    pattern: 'CAD',
    hint: 'Pattern CAD of length 3: slide past AB, RA, AC until CAD matches.',
  },
  {
    id: 'hn-03',
    title: 'Spurious Collision',
    objective: 'Handle spurious modulo collisions gracefully',
    lesson: 'When hashes match, full verification checks if characters are genuinely equal.',
    par: 4,
    text: '0198527',
    pattern: '98',
    hint: 'The first window shares the needle hash; verify its characters before sliding on.',
  },
  {
    id: 'hn-04',
    title: 'Binary Beacon',
    objective: 'Search bit stream for target needle "1001"',
    lesson: 'Rabin-Karp works over arbitrary alphabets with suitable base and prime modulo.',
    par: 4,
    text: '101100101',
    pattern: '1001',
    hint: 'Slide through bit stream, verify upon hash convergence.',
  },
  {
    id: 'hn-05',
    title: 'Cryptic Harmonic',
    objective: 'Scan algorithmic prefix and lock onto "ROCK"',
    lesson: 'Average time complexity is O(N + M) with constant O(1) auxiliary space.',
    par: 10,
    text: 'ALGORITHMROCK',
    pattern: 'ROCK',
    hint: 'Final stretch: slide across the prefix until ROCK lock-on.',
  },
];

export interface NeedleState {
  windowIndex: number;
  patternHash: number;
  windowHash: number;
  power: number;
  verifiedIndices: number[];
  done: boolean;
}

export function createState(level: NeedleLevel): NeedleState {
  const m = level.pattern.length;
  const initialWindow = level.text.slice(0, m);
  const patternHash = computeHash(level.pattern);
  const windowHash = computeHash(initialWindow);
  const power = computePower(m);

  return {
    windowIndex: 0,
    patternHash,
    windowHash,
    power,
    verifiedIndices: [],
    done: false,
  };
}

export function isDone(state: NeedleState): boolean {
  return state.done;
}

export type NeedleMove = 'slide' | 'verify';

export interface NeedleMoveResult {
  ok: boolean;
  reason?: string;
  nextState: NeedleState;
  isMatch?: boolean;
  isCollision?: boolean;
}

export function applyNeedleMove(
  state: NeedleState,
  level: NeedleLevel,
  move: NeedleMove,
): NeedleMoveResult {
  if (state.done) {
    return { ok: false, reason: 'Already found pattern target.', nextState: state };
  }

  const m = level.pattern.length;
  const n = level.text.length;
  const currentSub = level.text.slice(state.windowIndex, state.windowIndex + m);

  if (move === 'verify') {
    if (state.windowHash !== state.patternHash) {
      return {
        ok: false,
        reason: `Window hash (${state.windowHash}) does not match pattern hash (${state.patternHash}). No need to check characters; press [S] to slide!`,
        nextState: state,
      };
    }

    if (currentSub === level.pattern) {
      // True match!
      const nextState: NeedleState = {
        ...state,
        verifiedIndices: [...state.verifiedIndices, state.windowIndex],
        done: true,
      };
      return { ok: true, nextState, isMatch: true };
    } else {
      // Hash collision!
      const nextState: NeedleState = {
        ...state,
        verifiedIndices: [...state.verifiedIndices, state.windowIndex],
      };
      return { ok: true, nextState, isCollision: true };
    }
  }

  if (move === 'slide') {
    if (state.windowIndex + m >= n) {
      return { ok: false, reason: 'Window already at the end of the text.', nextState: state };
    }
    // Sliding off an unchecked hit can leave the needle behind for good: no
    // later window matches, and the level could never be finished.
    if (
      state.windowHash === state.patternHash &&
      !state.verifiedIndices.includes(state.windowIndex)
    ) {
      return {
        ok: false,
        reason: `Window hash matches pattern hash (#${state.patternHash}) — verify the characters with [V] before sliding on.`,
        nextState: state,
      };
    }

    const prevCharVal = charVal(level.text[state.windowIndex]!);
    const nextCharVal = charVal(level.text[state.windowIndex + m]!);

    // Rolling hash formula: H_next = ((H_prev - prev * power) * BASE + next) % MOD
    let nextHash = (state.windowHash - prevCharVal * state.power) % MOD;
    nextHash = (nextHash * BASE + nextCharVal) % MOD;
    nextHash = (nextHash + MOD) % MOD;

    const nextIndex = state.windowIndex + 1;
    const nextState: NeedleState = {
      ...state,
      windowIndex: nextIndex,
      windowHash: nextHash,
    };
    return { ok: true, nextState };
  }

  return { ok: false, reason: 'Unknown move.', nextState: state };
}
