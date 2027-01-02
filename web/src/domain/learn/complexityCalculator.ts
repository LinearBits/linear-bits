export type ComplexityVerdict = 'fast' | 'tight' | 'tle';

export interface ComplexityEstimateRow {
  readonly bigO: string;
  readonly approxOps: string;
  readonly verdict: ComplexityVerdict;
  readonly patterns: readonly string[];
}

export interface ConstraintAnalysis {
  readonly rawInput: string;
  readonly n: number;
  readonly displayN: string;
  readonly recommendedTier: string;
  readonly targetBigO: string;
  readonly headline: string;
  readonly likelyPatterns: readonly string[];
  readonly rows: readonly ComplexityEstimateRow[];
  readonly interviewTrap: string;
}

export interface ConstraintPreset {
  readonly label: string;
  readonly input: string;
  readonly n: number;
}

export const CONSTRAINT_PRESETS: readonly ConstraintPreset[] = [
  { label: 'n ≤ 20', input: '20', n: 20 },
  { label: 'n ≤ 500', input: '500', n: 500 },
  { label: 'n ≤ 5,000', input: '5000', n: 5_000 },
  { label: 'n ≤ 10⁵', input: '10^5', n: 100_000 },
  { label: 'n ≤ 10⁶', input: '10^6', n: 1_000_000 },
  { label: 'n ≤ 10⁹', input: '10^9', n: 1_000_000_000 },
];

/**
 * Parses common interview constraint notations:
 * `10^5`, `10**5`, `1e5`, `2 * 10^5`, `n <= 100,000`, `10⁵`, `500`.
 */
export function parseConstraintNumber(raw: string): number | null {
  const normalized = raw
    .trim()
    .toLowerCase()
    .replace(/,/g, '')
    .replace(/[_ ]+/g, ' ')
    .replace(/⁰/g, '0')
    .replace(/¹/g, '1')
    .replace(/²/g, '2')
    .replace(/³/g, '3')
    .replace(/⁴/g, '4')
    .replace(/⁵/g, '5')
    .replace(/⁶/g, '6')
    .replace(/⁷/g, '7')
    .replace(/⁸/g, '8')
    .replace(/⁹/g, '9');

  if (!normalized) return null;

  // Match optional multiplier + power of 10: e.g. "2 * 10^5" or "10^5" or "10**6"
  const powMatch = normalized.match(/(?:(\d+(?:\.\d+)?)\s*[*x×]\s*)?10\s*(?:\^|\*\*)\s*(\d{1,2})/);
  if (powMatch) {
    const mult = powMatch[1] ? Number(powMatch[1]) : 1;
    const exp = Number(powMatch[2]);
    if (Number.isFinite(mult) && Number.isFinite(exp) && exp >= 0 && exp <= 18) {
      const value = mult * 10 ** exp;
      if (value > 0 && Number.isFinite(value)) return value;
    }
  }

  // Match superscript-converted "105" from "10⁵" ONLY if raw actually had superscript digits
  if (/[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(raw)) {
    const supMatch = raw.match(/(?:(\d+(?:\.\d+)?)\s*[*x×]\s*)?10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/);
    if (supMatch) {
      const mult = supMatch[1] ? Number(supMatch[1]) : 1;
      const expStr = supMatch[2]!
        .replace(/⁰/g, '0')
        .replace(/¹/g, '1')
        .replace(/²/g, '2')
        .replace(/³/g, '3')
        .replace(/⁴/g, '4')
        .replace(/⁵/g, '5')
        .replace(/⁶/g, '6')
        .replace(/⁷/g, '7')
        .replace(/⁸/g, '8')
        .replace(/⁹/g, '9');
      const exp = Number(expStr);
      if (Number.isFinite(mult) && Number.isFinite(exp) && exp >= 0 && exp <= 18) {
        return mult * 10 ** exp;
      }
    }
  }

  // Match scientific notation or plain number inside strings like "n <= 1e5" or "n = 200000"
  const numMatch = normalized.match(/(\d+(?:\.\d+)?(?:e[+-]?\d+)?)/);
  if (!numMatch) return null;
  const parsed = Number(numMatch[1]);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return parsed;
}

function formatOps(ops: number): string {
  if (!Number.isFinite(ops) || ops > 1e18) return '> 10¹⁸ (overflow)';
  if (ops < 1_000) return `~${Math.max(1, Math.round(ops))}`;
  if (ops < 1_000_000) return `~${(ops / 1_000).toFixed(ops < 10_000 ? 1 : 0)}K`;
  if (ops < 1_000_000_000) return `~${(ops / 1_000_000).toFixed(ops < 10_000_000 ? 1 : 0)}M`;
  const exp = Math.floor(Math.log10(ops));
  return `~10^${exp}`;
}

function verdictForOps(ops: number): ComplexityVerdict {
  if (!Number.isFinite(ops) || ops > 1e8) return 'tle';
  if (ops > 1.5e7) return 'tight';
  return 'fast';
}

function formatDisplayN(n: number): string {
  if (n >= 1e6 && Number.isInteger(Math.log10(n))) {
    return `10^${Math.round(Math.log10(n))}`;
  }
  return n.toLocaleString('en-US');
}

export function analyzeConstraintBound(rawInput: string): ConstraintAnalysis | null {
  const n = parseConstraintNumber(rawInput);
  if (n === null) return null;

  const log2n = Math.max(1, Math.log2(n));
  const twoPowN = n > 60 ? Number.POSITIVE_INFINITY : 2 ** n;

  const rows: ComplexityEstimateRow[] = [
    {
      bigO: 'O(log n)',
      approxOps: formatOps(log2n),
      verdict: verdictForOps(log2n),
      patterns: ['Binary Search', 'Fast Power', 'Tree Height'],
    },
    {
      bigO: 'O(n)',
      approxOps: formatOps(n),
      verdict: verdictForOps(n),
      patterns: ['Sliding Window', 'Two Pointers', 'Hash Map', 'Monotonic Stack', 'Prefix Sum'],
    },
    {
      bigO: 'O(n log n)',
      approxOps: formatOps(n * log2n),
      verdict: verdictForOps(n * log2n),
      patterns: ['Sort + Greedy', 'Heap / Top-K', 'Merge Sort', 'Binary Search on Answer'],
    },
    {
      bigO: 'O(n²)',
      approxOps: formatOps(n * n),
      verdict: verdictForOps(n * n),
      patterns: ['2D DP', 'Nested Two-Pointer', 'All-Pairs Graph'],
    },
    {
      bigO: 'O(n³)',
      approxOps: formatOps(n * n * n),
      verdict: verdictForOps(n * n * n),
      patterns: ['Interval DP', 'Floyd-Warshall', '3-State DP'],
    },
    {
      bigO: 'O(2^n)',
      approxOps: formatOps(twoPowN),
      verdict: verdictForOps(twoPowN),
      patterns: ['Backtracking', 'Bitmask DP', 'Subsets / Meet-in-the-Middle'],
    },
  ];

  if (n <= 22) {
    return {
      rawInput,
      n,
      displayN: formatDisplayN(n),
      recommendedTier: 'Exponential / Exhaustive',
      targetBigO: 'O(2^n) or O(n!)',
      headline: 'Small n strongly hints at backtracking, bitmask DP, or subset enumeration.',
      likelyPatterns: ['Backtracking', 'Bitmask DP', 'Subsets / Permutations'],
      rows,
      interviewTrap: 'Watch for duplicate branches — sort input first or memoize bitmask states.',
    };
  }
  if (n <= 500) {
    return {
      rawInput,
      n,
      displayN: formatDisplayN(n),
      recommendedTier: 'Cubic or Quadratic',
      targetBigO: 'O(n³) or O(n²)',
      headline: 'Bounds up to 500 allow 3-loop DP, Floyd-Warshall, or interval DP cleanly.',
      likelyPatterns: ['Interval DP', 'Floyd-Warshall', '2D DP'],
      rows,
      interviewTrap: 'Confirm memory limits before allocating a 3D DP table — roll one dimension.',
    };
  }
  if (n <= 5_000) {
    return {
      rawInput,
      n,
      displayN: formatDisplayN(n),
      recommendedTier: 'Quadratic',
      targetBigO: 'O(n²)',
      headline: 'O(n²) fits comfortably (~2.5×10⁷ ops); O(n³) will time out.',
      likelyPatterns: ['2D DP', 'Nested Two Pointers', 'Graph BFS from each node'],
      rows,
      interviewTrap:
        'Avoid heavy inner-loop allocations or string slicing that adds a hidden O(n).',
    };
  }
  if (n <= 1_000_000) {
    return {
      rawInput,
      n,
      displayN: formatDisplayN(n),
      recommendedTier: 'Linear or Log-Linear',
      targetBigO: n <= 200_000 ? 'O(n log n) or O(n)' : 'O(n)',
      headline:
        n <= 200_000
          ? 'Classic interview bound: eliminate O(n²) immediately — aim for O(n) or O(n log n).'
          : 'At 10⁶ elements, prefer single-pass O(n) with minimal allocations; sorting may be tight.',
      likelyPatterns: [
        'Sliding Window',
        'Two Pointers',
        'Monotonic Stack',
        'Prefix Sum + Map',
        'Sort + Heap',
      ],
      rows,
      interviewTrap:
        'Using shift()/unshift() or array.includes() inside a loop silently degrades O(n) to O(n²).',
    };
  }
  return {
    rawInput,
    n,
    displayN: formatDisplayN(n),
    recommendedTier: 'Logarithmic or Math',
    targetBigO: 'O(log n) or O(√n)',
    headline:
      'n is too large to even iterate linearly — binary search the answer or derive closed-form math.',
    likelyPatterns: ['Binary Search on Answer', 'Fast Exponentiation', 'Math / Bitwise'],
    rows,
    interviewTrap:
      'Use mid = low + Math.floor((high - low) / 2) and watch 32-bit signed integer overflow.',
  };
}
