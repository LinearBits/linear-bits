import type { MistakeRootCause } from './learningMistakeApi';

export interface SynthesizedMistakePostmortem {
  rootCause: MistakeRootCause;
  topic: string;
  takeaway: string;
  confidence: number;
  nextReviewDays: number;
}

/**
 * Deterministic zero-cost postmortem synthesizer: infers root cause, domain topic,
 * invariant rule takeaway, and initial FSRS confidence from a learner's title and
 * failure excerpt so Free/open-source learners get instant structured reflection
 * while Pro adds 20 daily cloud AI Coach code-diff postmortems.
 */
export function synthesizeMistakePostmortem(input: {
  title: string;
  topic?: string;
  symptom?: string;
  currentCause?: MistakeRootCause;
}): SynthesizedMistakePostmortem {
  const haystack = `${input.title} ${input.topic ?? ''} ${input.symptom ?? ''}`.toLowerCase();

  let rootCause: MistakeRootCause = input.currentCause ?? 'edge_case';
  if (
    /tle|timeout|time limit|o\(n\^2\)|quadratic|exponential|memory limit|slow|bottleneck/.test(
      haystack,
    )
  ) {
    rootCause = 'complexity';
  } else if (
    /star|situation|behavioral|leadership|conflict|impact|metric|ownership/.test(haystack)
  ) {
    rootCause = 'star_framing';
  } else if (/clarif|tradeoff|communicate|explain|silent|assumption|requirements/.test(haystack)) {
    rootCause = 'communication';
  } else if (
    /wrong pattern|greedy vs dp|monotonic|sliding window|union find|topological|dijkstra|trie|heap/.test(
      haystack,
    )
  ) {
    rootCause = 'pattern_mismatch';
  } else if (
    /capacity|empty|null|bound|off-by-one|zero|single|duplicate|overflow|underflow|edge/.test(
      haystack,
    )
  ) {
    rootCause = 'edge_case';
  } else if (/pointer|visited|mutate|order|index|swap|cycle|state|bug|stale/.test(haystack)) {
    rootCause = 'logic_bug';
  }

  let topic = (input.topic ?? '').trim();
  if (!topic) {
    if (/lru|cache|rate limit|shard|replica|queue|consistent hash|design/.test(haystack)) {
      topic = 'System Design';
    } else if (/graph|island|bfs|dfs|dijkstra|course|network/.test(haystack)) {
      topic = 'Graphs';
    } else if (/tree|bst|lca|trie|serialize/.test(haystack)) {
      topic = 'Trees & Tries';
    } else if (/dp|knapsack|subsequence|coin|edit distance/.test(haystack)) {
      topic = 'Dynamic Programming';
    } else if (/window|subarray|substring|two pointer|3sum|two sum/.test(haystack)) {
      topic = 'Sliding Window & Pointers';
    } else {
      topic = 'Core Algorithms';
    }
  }

  const TAKEAWAY_BY_CAUSE: Record<MistakeRootCause, string> = {
    edge_case:
      'Invariant Rule: Guard degenerate boundaries (n <= 1, capacity = 1, duplicates, or empty input) before mutating state → Verify with the smallest legal test case first.',
    complexity:
      'Invariant Rule: Replace nested rescans with a monotonic structure, precomputed prefix/hash lookup, or bounded two-pointer invariant to hold O(N) time.',
    logic_bug:
      'Invariant Rule: State transitions must update pointers/visited markers atomically before branching or eviction checks so no stale reference survives.',
    pattern_mismatch:
      'Invariant Rule: Match the constraint signature first (monotonicity → sliding window/binary search; overlapping subproblems → DP; connectivity → Union-Find/BFS).',
    communication:
      'Invariant Rule: State data-size assumptions, latency/consistency tradeoffs, and invariant contract aloud before writing implementation code.',
    star_framing:
      'Invariant Rule: Lead with the quantifiable engineering bottleneck, isolate your specific architectural decision, and close with measured production impact.',
    other:
      'Invariant Rule: Isolate the exact failing input transition and write a one-line pre/post-condition check before coding.',
  };

  const confidence = rootCause === 'edge_case' || rootCause === 'logic_bug' ? 2 : 3;
  const nextReviewDays = confidence <= 2 ? 1 : 2;

  return {
    rootCause,
    topic,
    takeaway: TAKEAWAY_BY_CAUSE[rootCause],
    confidence,
    nextReviewDays,
  };
}
