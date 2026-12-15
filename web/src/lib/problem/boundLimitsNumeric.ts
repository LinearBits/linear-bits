import {
  INT32_MAX,
  INT32_MIN,
  INT64_MAX,
  INT64_MIN,
  absBigInt,
  formatCompactMagnitude,
  isSizeSubject,
  VALUE_SUBJECT_RE,
  maxBigInt,
  normalizeMathChars,
  parseBoundNumber,
  signedBitsNeeded,
  type BoundCapacityCheckpoint,
  type BoundCapacityStatus,
  type BoundCapacityTier,
  type BoundLanguageSpec,
} from './boundLimitsFormat';

interface ParsedNumericRange {
  readonly subject: string;
  readonly min: bigint;
  readonly max: bigint;
  readonly category: 'size' | 'value';
  readonly isTwoDimensional?: boolean | undefined;
}

const NUM_TOKEN_PATTERN = String.raw`(?:[+-]?\s*(?:\d+\s*\*\s*)?\d+\s*\^\s*\d+(?:\s*[+-]\s*\d+)?|[+-]?\s*\d[\d,]*)`;
const ANYWHERE_CHAINED_RE = new RegExp(
  `(${NUM_TOKEN_PATTERN})\\s*(<=|<)\\s*([^;]+?)\\s*(<=|<)\\s*(${NUM_TOKEN_PATTERN})(?![\\d^])`,
);
const BRACKET_RANGE_RE = new RegExp(
  `\\[\\s*(${NUM_TOKEN_PATTERN})\\s*,\\s*(${NUM_TOKEN_PATTERN})\\s*(\\)|\\])`,
);
const MIN_CAP_RE = new RegExp(
  `(${NUM_TOKEN_PATTERN})\\s*<=\\s*([^<>=;]+?)\\s*<=\\s*min\\([^,]+,\\s*(${NUM_TOKEN_PATTERN})\\)`,
  'i',
);
const NON_NEG_INT_RE = new RegExp(`non-negative integer\\s*<=\\s*(${NUM_TOKEN_PATTERN})`, 'i');
const AT_MOST_RE = new RegExp(
  `(?:at most|up to)\\s+(${NUM_TOKEN_PATTERN})\\s+([a-zA-Z0-9_ ]+)`,
  'i',
);
const SINGLE_UPPER_RE = new RegExp(
  `^([a-zA-Z0-9_.[\\]|,*<= ]+?)\\s*(<=|<)\\s*(${NUM_TOKEN_PATTERN})(?:\\s*;.*)?$`,
);
const LOWER_ONLY_RE = new RegExp(
  `^(?:(${NUM_TOKEN_PATTERN})\\s*<=\\s*([a-zA-Z0-9_.[\\]|ᵢⱼ ]+)|([a-zA-Z0-9_.[\\]|ᵢⱼ ]+?)\\s*>=\\s*(${NUM_TOKEN_PATTERN}))$`,
);

export function extractNumericRangeSingle(
  chip: string,
  siblingMaxSize?: bigint,
  siblingMaxVal?: bigint,
  allowSymbolic = true,
): ParsedNumericRange | null {
  const norm = normalizeMathChars(chip);

  // 1. Chained inequality: `min <= subj <= max` or `min <= a <= b <= max` or `min <= n = nums.length <= max`
  const mChain = ANYWHERE_CHAINED_RE.exec(norm);
  if (mChain) {
    const rawMin = parseBoundNumber(mChain[1]!);
    const op1 = mChain[2]!;
    const rawMiddle = mChain[3]!.trim();
    const op2 = mChain[4]!;
    const rawMax = parseBoundNumber(mChain[5]!);
    if (rawMin !== null && rawMax !== null) {
      const min = op1 === '<' ? rawMin + 1n : rawMin;
      const max = op2 === '<' ? rawMax - 1n : rawMax;
      const parts = rawMiddle
        .split(/\s*(?:<=|<|=)\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      const subject = parts.join(' ≤ ');
      const is2D =
        /^(n,\s*m|m,\s*n|R,\s*C|\|s\|,\s*\|t\||s\.length,\s*t\.length|s\.length,\s*p\.length|startWords\.length,\s*targetWords\.length)$/i.test(
          rawMiddle,
        );
      const isSize =
        min >= 0n && isSizeSubject(rawMiddle, chip) && !VALUE_SUBJECT_RE.test(rawMiddle);
      return {
        subject: restorePrettySubject(subject, chip),
        min,
        max: max >= min ? max : rawMax,
        category: isSize ? 'size' : 'value',
        isTwoDimensional: is2D,
      };
    }
  }

  // 2. Bracket range: `in [min, max]` or `clamped to [min, max]` (when not a `[0, n)` symbolic index note)
  const mBracket = BRACKET_RANGE_RE.exec(norm);
  if (mBracket) {
    const min = parseBoundNumber(mBracket[1]!);
    const rawMax = parseBoundNumber(mBracket[2]!);
    if (min !== null && rawMax !== null) {
      const max = mBracket[3] === ')' ? rawMax - 1n : rawMax;
      const subject = /clamped|result|answer/i.test(chip)
        ? 'result'
        : /token|integer/i.test(chip)
          ? 'value'
          : 'x';
      return {
        subject,
        min,
        max,
        category: min >= 0n && isSizeSubject(subject, chip) ? 'size' : 'value',
      };
    }
  }

  // 3. `min(10*n, 10^4)` or `words[i].length <= maxWidth <= 100`
  const mMinCap = MIN_CAP_RE.exec(norm);
  if (mMinCap) {
    const min = parseBoundNumber(mMinCap[1]!);
    const subj = mMinCap[2]!.trim();
    const max = parseBoundNumber(mMinCap[3]!);
    if (min !== null && max !== null) {
      return {
        subject: subj,
        min,
        max,
        category: isSizeSubject(subj, chip) ? 'size' : 'value',
      };
    }
  }

  // 4. Symbolic upper bound referencing sibling size/sum:
  const mNonNeg = NON_NEG_INT_RE.exec(norm);
  if (mNonNeg) {
    const max = parseBoundNumber(mNonNeg[1]!);
    if (max !== null) {
      return {
        subject: 'number',
        min: 0n,
        max,
        category: 'value',
      };
    }
  }
  if (allowSymbolic) {
    const effectiveSiblingSize = siblingMaxSize && siblingMaxSize > 0n ? siblingMaxSize : 100_000n;
    if (/values in 1\s*(?:…|\.\.+|to)\s*n\b|integers from 1 to n/i.test(chip)) {
      return {
        subject: 'values (1…n)',
        min: 1n,
        max: effectiveSiblingSize,
        category: 'value',
      };
    }
    if (/1\s*<=\s*target\s*<=\s*Σ/i.test(norm)) {
      const val = siblingMaxVal && siblingMaxVal > 0n ? siblingMaxVal : 1_000_000_000n;
      return {
        subject: 'target (≤ Σaᵢ)',
        min: 1n,
        max: effectiveSiblingSize * val,
        category: 'value',
      };
    }
    if (
      /^(?:0|1)\s*<=\s*([a-zA-Z0-9_[\], ]+?)\s*(?:<=|<)\s*(?:n|m\s*\*\s*n|nodes|s\.length|rows|cols|max\(rows,\s*cols\)|number of distinct values|distinct values|hi\s*-\s*lo\s*\+\s*1)(?:\s*-\s*\d+)?/i.test(
        norm,
      )
    ) {
      const mSym = /^(0|1)\s*<=\s*([a-zA-Z0-9_[\], ]+?)\s*(<=|<)/i.exec(norm);
      const min = mSym?.[1] === '1' ? 1n : 0n;
      const subj = mSym?.[2]?.trim() ?? 'k';
      const isMul = /m\s*\*\s*n/i.test(norm);
      const max = isMul ? effectiveSiblingSize * effectiveSiblingSize : effectiveSiblingSize;
      return {
        subject: restorePrettySubject(subj, chip),
        min,
        max,
        category: isSizeSubject(subj, chip) ? 'size' : 'value',
      };
    }
  }

  // 5. "at most X calls/queries/..." or "up to X queries"
  const mAtMost = AT_MOST_RE.exec(norm);
  if (mAtMost) {
    const max = parseBoundNumber(mAtMost[1]!);
    if (max !== null && max > 0n) {
      const noun = mAtMost[2]!.trim().split(/\s+/).slice(0, 2).join(' ');
      return {
        subject: noun || 'calls',
        min: 1n,
        max,
        category: 'size',
      };
    }
  }

  // 6. Fixed grid board like `9×9 board`
  if (/^9\s*\*\s*9\s+board$/i.test(norm)) {
    return {
      subject: '9×9 board',
      min: 81n,
      max: 81n,
      category: 'size',
      isTwoDimensional: true,
    };
  }

  // 7. Single or chained upper inequality without lower number: `subj <= max` or `a <= b <= max` (e.g., `R*C <= 10^4`, `words[i].length <= maxWidth <= 100`, `n <= 20; ...`)
  const mUpper = SINGLE_UPPER_RE.exec(norm);
  if (mUpper) {
    const rawSubj = mUpper[1]!.trim();
    const rawMax = parseBoundNumber(mUpper[3]!);
    if (rawMax !== null && rawMax > 0n) {
      const max = mUpper[2] === '<' ? rawMax - 1n : rawMax;
      const subj = rawSubj.replace(/\s*<=\s*/g, ' ≤ ').replace(/\*/g, '·');
      const isSize = isSizeSubject(rawSubj, chip);
      return {
        subject: restorePrettySubject(subj, chip),
        min: isSize ? 0n : -max,
        max,
        category: isSize ? 'size' : 'value',
      };
    }
  }

  // 8. Lower-bound-only positivity / length chip: `aᵢ >= 0`, `values >= 0`, `n >= 1`, `1 <= |expression|`
  const mLower = LOWER_ONLY_RE.exec(norm);
  if (mLower) {
    const numStr = mLower[1] ?? mLower[4]!;
    const subj = (mLower[2] ?? mLower[3]!).trim();
    const min = parseBoundNumber(numStr);
    if (min !== null && min >= 0n) {
      const isSize = isSizeSubject(subj, chip);
      const max = isSize ? (siblingMaxSize ?? 100_000n) : (siblingMaxVal ?? 1_000_000_000n);
      return {
        subject: restorePrettySubject(subj, chip),
        min,
        max: max >= min ? max : 100_000n,
        category: isSize ? 'size' : 'value',
      };
    }
  }

  return null;
}

function restorePrettySubject(normSubj: string, originalChip: string): string {
  // Prefer original Unicode subscripts (`aᵢ`, `bⱼ`) if present in the original chip
  const mOrig = /≤\s*([^≤<>]+?)\s*[≤<]/.exec(originalChip);
  if (mOrig?.[1]) {
    return mOrig[1].trim();
  }
  return normSubj;
}

export function checkpointForMagnitude(
  id: 'single' | 'sum' | 'product',
  label: string,
  formula: string,
  min: bigint,
  max: bigint,
): BoundCapacityCheckpoint {
  const maxAbs = maxBigInt(absBigInt(min), absBigInt(max));
  const bits = signedBitsNeeded(min, max);

  let tier: BoundCapacityTier = '32-bit';
  if (bits <= 8) tier = '8-bit';
  else if (bits <= 16) tier = '16-bit';
  else if (bits <= 32) tier = '32-bit';
  else if (bits <= 64) tier = '64-bit';
  else tier = 'bigint';

  let status: BoundCapacityStatus = 'safe-32';
  let statusLabel = 'Fits 32-bit';
  if (min < INT64_MIN || max > INT64_MAX) {
    status = 'needs-bigint';
    statusLabel = 'Overflows 64b → BigInt';
  } else if (min < INT32_MIN || max > INT32_MAX) {
    status = 'needs-64';
    statusLabel = 'Overflows 32b → 64-bit';
  } else if (maxAbs >= 1_000_000_000n || min === INT32_MIN) {
    status = 'tight-32';
    statusLabel = min === INT32_MIN ? '32-bit edge (−x overflows!)' : 'Fits 32-bit (tight near 2B)';
  }

  return {
    id,
    label,
    formula,
    peakFormatted: formatCompactMagnitude(maxAbs),
    bits: Math.min(68, Math.max(2, bits)),
    tier,
    status,
    statusLabel,
  };
}

export function timeComplexityBudgetForN(n: bigint): {
  budget: string;
  detail: string;
  tone: 'good' | 'warn' | 'neutral';
} {
  if (n <= 11n) {
    return {
      budget: 'O(n!) / O(2ⁿ)',
      detail: `n ≤ ${n.toString()}: permutations & backtracking easily fit under 10⁸ ops`,
      tone: 'good',
    };
  }
  if (n <= 22n) {
    return {
      budget: 'O(2ⁿ) / O(n·2ⁿ)',
      detail: `2^${n.toString()} ≈ ${formatCompactMagnitude(1n << n)} states (bitmask DP / subsets)`,
      tone: 'good',
    };
  }
  if (n <= 120n) {
    return {
      budget: 'O(n³) or O(n²)',
      detail: `n³ ≈ ${formatCompactMagnitude(n * n * n)} ops (cubic DP / Floyd-Warshall safe)`,
      tone: 'good',
    };
  }
  if (n <= 500n) {
    return {
      budget: 'O(n²) / tight O(n³)',
      detail: `n² = ${formatCompactMagnitude(n * n)} ops; n³ = ${formatCompactMagnitude(n * n * n)} is near ceiling`,
      tone: 'neutral',
    };
  }
  if (n <= 3_500n) {
    return {
      budget: 'O(n²) max',
      detail: `n² ≈ ${formatCompactMagnitude(n * n)} ops passes; O(n³) will TLE`,
      tone: 'neutral',
    };
  }
  if (n <= 10_000n) {
    return {
      budget: 'O(n²) tight / O(n log n)',
      detail: `n² ≈ ${formatCompactMagnitude(n * n)} ops is under the ~10⁸/sec judge wall; keep the inner loop lean`,
      tone: 'neutral',
    };
  }
  if (n <= 15_000n) {
    return {
      budget: 'O(n log n) / O(n)',
      detail: `n² = ${formatCompactMagnitude(n * n)} ops is over the ~10⁸/sec judge wall`,
      tone: 'warn',
    };
  }
  if (n <= 1_000_000n) {
    return {
      budget: 'O(n log n) or O(n)',
      detail: `n² = ${formatCompactMagnitude(n * n)} ops would TLE (needs linear or log-linear)`,
      tone: 'warn',
    };
  }
  return {
    budget: 'O(log n) / O(√n) / O(1)',
    detail: `n = ${formatCompactMagnitude(n)} is too large for an O(n) loop or array`,
    tone: 'warn',
  };
}

export function ramFootprintForCount(n: bigint): { value: string; hint: string } {
  const bytes32 = n * 4n;
  const bytes64 = n * 8n;
  const fmt = (b: bigint) => {
    if (b < 1024n) return `${b.toString()} B`;
    if (b < 1024n * 1024n) return `~${Math.max(1, Math.round(Number(b) / 1024))} KB`;
    if (b < 1024n * 1024n * 1024n)
      return `~${(Number(b) / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
    return `~${(Number(b) / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  };
  return {
    value: `${fmt(bytes32)} (32b)`,
    hint: `${fmt(bytes64)} as 64-bit array (${formatCompactMagnitude(n)} slots)`,
  };
}

export function buildLanguageMatrixForNumeric({
  singleCheckpoint,
  sumCheckpoint,
  prodCheckpoint,
  signed,
  min,
  max,
  category,
}: {
  singleCheckpoint: BoundCapacityCheckpoint;
  sumCheckpoint: BoundCapacityCheckpoint;
  prodCheckpoint: BoundCapacityCheckpoint;
  signed: boolean;
  min: bigint;
  max: bigint;
  category: 'size' | 'value' | 'bitwidth';
}): readonly BoundLanguageSpec[] {
  const singleNeeds64 =
    singleCheckpoint.status === 'needs-64' || singleCheckpoint.status === 'needs-bigint';
  const singleNeedsBig = singleCheckpoint.status === 'needs-bigint';
  const opsNeedBig =
    sumCheckpoint.status === 'needs-bigint' || prodCheckpoint.status === 'needs-bigint';
  const opsNeed64 =
    opsNeedBig || sumCheckpoint.status === 'needs-64' || prodCheckpoint.status === 'needs-64';
  const hasMinInt32Trap = min === INT32_MIN;
  const hasMidpointTrap = max >= 1_073_741_824n && max <= INT32_MAX;

  // Go spec
  const goSingleType = singleNeedsBig
    ? '*big.Int'
    : singleNeeds64
      ? 'int64 (or int)'
      : max <= 127n && min >= 0n && category === 'size'
        ? 'int (fits int8)'
        : 'int (fits int32)';
  const goAccumType = opsNeedBig ? '*big.Int' : opsNeed64 ? 'int64 (or int)' : 'int / int32';
  const goFitStatus: 'safe' | 'upgrade' | 'bigint' = opsNeedBig
    ? 'bigint'
    : opsNeed64 || singleNeeds64
      ? 'upgrade'
      : 'safe';
  const goFitBadge = opsNeedBig
    ? 'Use math/big'
    : singleNeeds64
      ? 'Needs int64'
      : opsNeed64
        ? 'int64 for Σ / ×'
        : '32-bit & int OK';
  const goGotcha = opsNeedBig
    ? 'Exceeds 64-bit int64 (9.22e18); use math/big.NewInt for products.'
    : hasMinInt32Trap
      ? '−int32(-2³¹) overflows int32! Plain int (64-bit on 64-bit runners) or int64 is safe.'
      : opsNeed64
        ? 'Go int is 64-bit on 64-bit judges, but int32 will overflow on sums/products — use int or int64.'
        : 'Fits comfortably in Go int and int32 without overflow risk.';

  // Java spec
  const javaSingleType = singleNeedsBig ? 'BigInteger' : singleNeeds64 ? 'long' : 'int';
  const javaAccumType = opsNeedBig ? 'BigInteger' : opsNeed64 ? 'long' : 'int';
  const javaFitStatus: 'safe' | 'upgrade' | 'bigint' = opsNeedBig
    ? 'bigint'
    : opsNeed64 || singleNeeds64 || hasMinInt32Trap
      ? 'upgrade'
      : 'safe';
  const javaFitBadge = opsNeedBig
    ? 'Use BigInteger'
    : singleNeeds64
      ? 'Must use long!'
      : opsNeed64
        ? 'Use long for Σ / ×'
        : hasMinInt32Trap
          ? 'Cast (long) before −x'
          : 'int (32-bit) OK';
  const javaGotcha = opsNeedBig
    ? 'Exceeds Long.MAX_VALUE (9.22e18); use java.math.BigInteger.'
    : singleNeeds64
      ? 'Exceeds Integer.MAX_VALUE (2.14B) — Java int silently wraps! Declare as long.'
      : hasMinInt32Trap
        ? 'Math.abs(Integer.MIN_VALUE) == Integer.MIN_VALUE! Cast to (long) before negating or subtracting.'
        : opsNeed64
          ? 'Single value fits int, but Σ or a * b wraps 32-bit int silently! Use long sum = 0L or (long) a * b.'
          : hasMidpointTrap
            ? '(lo + hi) / 2 can overflow int near 2B; use lo + (hi - lo) / 2 or (lo + hi) >>> 1.'
            : 'Fits in 32-bit signed int (up to 2,147,483,647) for values and sums.';

  // Python spec
  const pyGotcha =
    category === 'size' && max >= 100_000n
      ? 'Python int never overflows, but O(n²) loops at this n will hit TLE.'
      : 'Python 3 int has arbitrary precision — auto-promotes past 32/64 bits with zero overflow.';

  void signed;

  return [
    {
      lang: 'java',
      label: 'Java',
      singleType: javaSingleType,
      singleBitsLabel: singleNeedsBig
        ? 'arbitrary'
        : singleNeeds64
          ? '64-bit signed'
          : '32-bit signed',
      accumType: javaAccumType,
      accumLabel: category === 'size' ? 'Pairs / n²' : 'Sum Σ / Prod ×',
      fitStatus: javaFitStatus,
      fitBadge: javaFitBadge,
      limitConstant: singleNeeds64 || opsNeed64 ? 'Long.MAX_VALUE' : 'Integer.MAX_VALUE',
      gotcha: javaGotcha,
    },
    {
      lang: 'go',
      label: 'Go',
      singleType: goSingleType,
      singleBitsLabel: singleNeedsBig ? 'arbitrary' : '64b int / 32b int32',
      accumType: goAccumType,
      accumLabel: category === 'size' ? 'Pairs / n²' : 'Sum Σ / Prod ×',
      fitStatus: goFitStatus,
      fitBadge: goFitBadge,
      limitConstant: singleNeeds64 || opsNeed64 ? 'math.MaxInt64' : 'math.MaxInt32',
      gotcha: goGotcha,
    },
    {
      lang: 'python',
      label: 'Python',
      singleType: 'int',
      singleBitsLabel: 'arbitrary precision',
      accumType: 'int',
      accumLabel: category === 'size' ? 'Pairs / n²' : 'Sum Σ / Prod ×',
      fitStatus: 'safe',
      fitBadge: 'Auto BigInt (No overflow)',
      limitConstant: "math.inf / float('inf')",
      gotcha: pyGotcha,
    },
  ];
}
