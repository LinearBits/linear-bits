import {
  INT32_MAX,
  INT32_MIN,
  absBigInt,
  formatCompactMagnitude,
  formatExactInt,
  maxBigInt,
  plainEnglishMagnitude,
  signedBitsNeeded,
  type BoundLimitsAnalysis,
  type BoundScaleCard,
} from './boundLimitsFormat';
import {
  buildLanguageMatrixForNumeric,
  checkpointForMagnitude,
  extractNumericRangeSingle,
  ramFootprintForCount,
  timeComplexityBudgetForN,
} from './boundLimitsNumeric';
import { analyzeBitwidthOrModuloChip } from './boundLimitsBitwidth';
import { analyzeCharsetOrDomainChip } from './boundLimitsCharset';

export type { BoundCapacityStatus, BoundCategory, BoundLimitsAnalysis } from './boundLimitsFormat';
export {
  INT32_MAX,
  INT32_MIN,
  INT64_MAX,
  parseBoundNumber,
  signedBitsNeeded,
} from './boundLimitsFormat';

/**
 * Extract the largest size/count bound (`n`, `m`, `nodes`, `R * C`) and largest value bound
 * across all constraint chips of a problem so individual chip analysis can cross-reference them.
 */
function extractSiblingContext(allConstraints: readonly string[]): {
  maxSize: bigint | undefined;
  maxValue: bigint | undefined;
} {
  let maxSize: bigint | undefined;
  let maxValue: bigint | undefined;
  const twoDims: bigint[] = [];

  for (const raw of allConstraints) {
    const parsed = extractNumericRangeSingle(raw, undefined, undefined, false);
    if (!parsed) continue;
    const peak = maxBigInt(absBigInt(parsed.min), absBigInt(parsed.max));
    if (parsed.category === 'size') {
      if (parsed.isTwoDimensional && peak <= 10_000n) {
        twoDims.push(peak * peak);
      }
      if (maxSize === undefined || peak > maxSize) {
        maxSize = peak;
      }
    } else {
      if (maxValue === undefined || peak > maxValue) {
        maxValue = peak;
      }
    }
  }

  for (const gridCells of twoDims) {
    if (maxSize === undefined || gridCells > maxSize) {
      maxSize = gridCells;
    }
  }

  return { maxSize, maxValue };
}

/**
 * Analyze a problem constraint chip and return rich visual + 3-language data-type metadata,
 * or `null` if the chip is purely structural prose without numeric/charset bounds.
 */
export function analyzeProblemBound(
  chip: string,
  allConstraints: readonly string[] = [],
): BoundLimitsAnalysis | null {
  const trimmed = chip.trim();
  if (!trimmed) return null;

  const { maxSize: siblingMaxSize, maxValue: siblingMaxVal } = extractSiblingContext(
    allConstraints.length > 0 ? allConstraints : [trimmed],
  );

  // 1. Check explicit bit-width or modulo guarantees first if there is no explicit variable range,
  // or if it's specifically a modulo/fit chip.
  if (
    /modulo\s*10\s*(?:\^9|⁹)\s*\+\s*7/i.test(trimmed) ||
    (/(?:32-bit|64-bit)/i.test(trimmed) && !/[≤≥<>]|<=|>=|\[.*?,.*?\]/.test(trimmed))
  ) {
    return analyzeBitwidthOrModuloChip(trimmed, siblingMaxSize);
  }

  // 2. Check numeric inequality / range bounds
  const parsed = extractNumericRangeSingle(trimmed, siblingMaxSize, siblingMaxVal);
  if (parsed) {
    const { subject, min, max, category, isTwoDimensional } = parsed;
    const signed = min < 0n;
    const maxAbs = maxBigInt(absBigInt(min), absBigInt(max));
    const bitsRequired = signedBitsNeeded(min, max);

    const rangeLabel = `[${formatExactInt(min)}, ${formatExactInt(max)}]`;
    const plainEnglishScale = signed
      ? `−${plainEnglishMagnitude(absBigInt(min))} to +${plainEnglishMagnitude(absBigInt(max))}`
      : `Up to ${plainEnglishMagnitude(max)}`;

    if (category === 'size') {
      const effectiveN = isTwoDimensional && max <= 3_000n ? max * max : max;
      const singleCp = checkpointForMagnitude(
        'single',
        `Index / ${subject}`,
        `max = ${formatCompactMagnitude(max)}`,
        min,
        max,
      );

      // If sibling value bound exists, show `n * max(|val|)` sum! Else show `2 * n` (e.g. lo + hi).
      const hasValSibling = siblingMaxVal !== undefined && siblingMaxVal > 1n;
      const sumMax = hasValSibling ? effectiveN * siblingMaxVal : max * 2n;
      const sumMin = hasValSibling ? -(effectiveN * siblingMaxVal) : min * 2n;
      const sumCp = checkpointForMagnitude(
        'sum',
        hasValSibling ? 'Sum (n · val)' : 'Midpoint (lo + hi)',
        hasValSibling
          ? `${formatCompactMagnitude(effectiveN)} × ${formatCompactMagnitude(siblingMaxVal)}`
          : `2 × ${formatCompactMagnitude(max)}`,
        sumMin,
        sumMax,
      );

      const pairsMax = max * max;
      const prodCp = checkpointForMagnitude(
        'product',
        isTwoDimensional ? 'Grid Cells (R × C)' : 'Pairs (n²)',
        `${formatCompactMagnitude(max)}²`,
        0n,
        pairsMax,
      );

      const budget = timeComplexityBudgetForN(effectiveN);
      const ram = ramFootprintForCount(effectiveN);

      const scaleCards: BoundScaleCard[] = [
        {
          label: isTwoDimensional ? '2D Grid Scale' : 'Input Count',
          value: isTwoDimensional
            ? `${formatCompactMagnitude(max)}² = ${formatCompactMagnitude(effectiveN)} cells`
            : `${formatExactInt(max)} items`,
          hint: `${bitsRequired} bits needed for index`,
          tone: 'good',
        },
        {
          label: 'RAM for Array',
          value: ram.value,
          hint: ram.hint,
          tone: 'neutral',
        },
        {
          label: 'Time Budget',
          value: budget.budget,
          hint: budget.detail,
          tone: budget.tone,
        },
      ];

      const smartBanner =
        sumCp.status === 'needs-64' || sumCp.status === 'needs-bigint'
          ? {
              tone: 'warn' as const,
              text: hasValSibling
                ? `With ${subject} ≤ ${formatCompactMagnitude(max)} and values up to ${formatCompactMagnitude(siblingMaxVal!)}, summing all elements reaches ${formatCompactMagnitude(sumMax)} — overflows 32-bit int!`
                : `Indices up to ${formatCompactMagnitude(max)} can overflow 32-bit int on lo + hi or n²!`,
            }
          : prodCp.status === 'needs-64'
            ? {
                tone: 'warn' as const,
                text: `Index fits in 32-bit int, but total pairs n² = ${formatCompactMagnitude(pairsMax)} exceeds 32-bit int (2.15B) — use 64-bit long/int64 if counting pairs!`,
              }
            : {
                tone: 'good' as const,
                text: `${budget.budget} target complexity (${budget.detail}). Indices and counts fit safely in 32-bit int.`,
              };

      return {
        chip,
        category: 'size',
        badgeLabel: isTwoDimensional ? '2D Dimension Bound' : 'Size / Count Bound',
        subject,
        rangeLabel,
        plainEnglishScale,
        signed: false,
        bitsRequired,
        bitsLabel: `${bitsRequired} bits`,
        scaleCards,
        checkpoints: [singleCp, sumCp, prodCp],
        languages: buildLanguageMatrixForNumeric({
          singleCheckpoint: singleCp,
          sumCheckpoint: sumCp,
          prodCheckpoint: prodCp,
          signed: false,
          min,
          max,
          category: 'size',
        }),
        smartBanner,
      };
    }

    // Category === 'value'
    const nCount = siblingMaxSize && siblingMaxSize > 1n ? siblingMaxSize : 2n;
    const hasN = siblingMaxSize !== undefined && siblingMaxSize > 2n;
    const sumMin = min * nCount;
    const sumMax = max * nCount;
    const sumAbs = maxAbs * nCount;
    const prodAbs = maxAbs * maxAbs;

    const singleCp = checkpointForMagnitude(
      'single',
      `Single (${subject})`,
      `|x| ≤ ${formatCompactMagnitude(maxAbs)}`,
      min,
      max,
    );
    const sumCp = checkpointForMagnitude(
      'sum',
      hasN ? `Sum (n · val)` : `Pair (x + y)`,
      hasN
        ? `${formatCompactMagnitude(nCount)} × ${formatCompactMagnitude(maxAbs)}`
        : `2 × ${formatCompactMagnitude(maxAbs)}`,
      -sumAbs,
      sumAbs,
    );
    const prodCp = checkpointForMagnitude(
      'product',
      'Product (x · y)',
      `${formatCompactMagnitude(maxAbs)}²`,
      -prodAbs,
      prodAbs,
    );

    const pct32 =
      maxAbs <= INT32_MAX
        ? `${Math.max(0.1, Number((maxAbs * 1000n) / INT32_MAX) / 10)
            .toFixed(1)
            .replace(/\.0$/, '')}% of 32-bit max`
        : `${formatCompactMagnitude(maxAbs / INT32_MAX)}× over 32-bit max!`;

    const scaleCards: BoundScaleCard[] = [
      {
        label: `Single Value`,
        value: `${signed ? '±' : '≤ '}${formatCompactMagnitude(maxAbs)}`,
        hint: `${pct32} (${bitsRequired} bits signed)`,
        tone:
          singleCp.status === 'needs-64' || singleCp.status === 'needs-bigint'
            ? 'bad'
            : singleCp.status === 'tight-32'
              ? 'warn'
              : 'good',
      },
      {
        label: hasN ? `Sum Σ (n=${formatCompactMagnitude(nCount)})` : 'Pair Sum (x ± y)',
        value: `${signed ? '±' : '≤ '}${formatCompactMagnitude(sumAbs)}`,
        hint:
          sumCp.status === 'needs-64' || sumCp.status === 'needs-bigint'
            ? `Overflows 32-bit limit (2.15B) → use 64-bit!`
            : `Fits inside 32-bit signed int (2.15B)`,
        tone:
          sumCp.status === 'needs-64' || sumCp.status === 'needs-bigint'
            ? 'warn'
            : sumCp.status === 'tight-32'
              ? 'warn'
              : 'good',
      },
      {
        label: 'Product (x × y)',
        value: `≤ ${formatCompactMagnitude(prodAbs)}`,
        hint:
          prodCp.status === 'needs-bigint'
            ? 'Overflows 64-bit (9.22E18) → BigInt!'
            : prodCp.status === 'needs-64'
              ? 'Overflows 32-bit (2.15B) → 64-bit!'
              : 'Fits inside 32-bit signed int',
        tone:
          prodCp.status === 'needs-bigint' ? 'bad' : prodCp.status === 'needs-64' ? 'warn' : 'good',
      },
    ];

    void sumMin;
    void sumMax;

    const smartBanner =
      singleCp.status === 'needs-64'
        ? {
            tone: 'bad' as const,
            text: `Single values reach ${formatCompactMagnitude(maxAbs)}, exceeding 32-bit int (2.15B) — store every value in 64-bit (Java long / Go int64).`,
          }
        : min === INT32_MIN
          ? {
              tone: 'warn' as const,
              text: `Bound reaches −2³¹ (−2,147,483,648): negating −x or Math.abs(x) overflows 32-bit signed int! Cast to 64-bit long/int64 first.`,
            }
          : sumCp.status === 'needs-64' || sumCp.status === 'needs-bigint'
            ? {
                tone: 'warn' as const,
                text: `Single value fits 32-bit int, but ${hasN ? `summing n=${formatCompactMagnitude(nCount)} ${nCount === 1n ? 'item' : 'items'} (${formatCompactMagnitude(sumAbs)})` : `adding two values (${formatCompactMagnitude(sumAbs)})`} overflows 32-bit int (2.15B)! Use 64-bit for accumulators.`,
              }
            : prodCp.status === 'needs-64'
              ? {
                  tone: 'warn' as const,
                  text: `Values & sums fit 32-bit int, but multiplying x · y reaches ${formatCompactMagnitude(prodAbs)} (> 2.15B) — cast to 64-bit before multiplying.`,
                }
              : {
                  tone: 'good' as const,
                  text: `Values, sums, and products all stay safely under the 32-bit signed limit (2,147,483,647).`,
                };

    return {
      chip,
      category: 'value',
      badgeLabel: 'Value Range Bound',
      subject,
      rangeLabel,
      plainEnglishScale,
      signed,
      bitsRequired,
      bitsLabel: `${bitsRequired} bits (signed)`,
      scaleCards,
      checkpoints: [singleCp, sumCp, prodCp],
      languages: buildLanguageMatrixForNumeric({
        singleCheckpoint: singleCp,
        sumCheckpoint: sumCp,
        prodCheckpoint: prodCp,
        signed,
        min,
        max,
        category: 'value',
      }),
      smartBanner,
    };
  }

  // 3. Charset / discrete domain chip
  const charsetAnalysis = analyzeCharsetOrDomainChip(trimmed);
  if (charsetAnalysis) return charsetAnalysis;

  // 4. Fallback bit-width check
  return analyzeBitwidthOrModuloChip(trimmed, siblingMaxSize);
}
