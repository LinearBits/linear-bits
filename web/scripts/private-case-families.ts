import type { RunnerJsonValue } from '@/core/types';

export type PrivateCaseFamily =
  | 'alphabet-shift'
  | 'alphabet-mirror'
  | 'digit-mutation'
  | 'graph-label-rotation'
  | 'interval-translation'
  | 'matrix-row-rotation'
  | 'matrix-transpose'
  | 'node-value-scale'
  | 'numeric-scale'
  | 'operation-replay'
  | 'parentheses-mirror'
  | 'relational-key-translation'
  | 'scalar-step'
  | 'sequence-rotation'
  | 'tree-value-scale';

export interface PrivateCaseSample {
  id: string;
  value: RunnerJsonValue;
}

export interface PrivateCaseCandidate {
  family: PrivateCaseFamily;
  from: string;
  input: RunnerJsonValue;
  legality: string;
}

export type PrivateCaseDerivation =
  { ok: true; candidate: PrivateCaseCandidate } | { ok: false; reason: string };

import {
  type JsonRecord,
  GRAPH_IDS,
  DATABASE_INTERVIEW_IDS,
  DOMAIN_CONSTRAINED_SEQUENCE_IDS,
  PARENTHESES_IDS,
  RESTRICTED_ALPHABET_IDS,
  DIGIT_INPUT_IDS,
  BINARY_STRING_IDS,
  OPERATION_IDS,
  ROW_ORDERED_MATRIX_IDS,
  INTERVAL_IDS,
  MATRIX_TRANSPOSE_IDS,
  NUMERIC_DATA_FIELDS,
  RELATED_NUMERIC_FIELDS,
} from './lib/privateCaseFamilyIds';
import {
  isRecord,
  numericScale,
  scaleSelectedFields,
  rotateSequence,
  rotateGraph,
  transposeMatrix,
  rotateMatrixRows,
  translateIntervals,
  shiftLetter,
  shiftAlphabet,
  cyclicAlphabetShift,
  mirrorRestrictedAlphabet,
  mutateDigits,
  mutateBinaryStrings,
  shiftTimePoints,
  shiftLogMessages,
  stepBoundedNumber,
  extendExpressionDigits,
  replayReadOperation,
  extendLoadBalancer,
  replayPhoneLookup,
  mirrorParentheses,
  stepScalar,
  scaleNodeValues,
  scaleTree,
} from './lib/privateCaseTransforms';

interface PrivateCaseAttempt {
  family: PrivateCaseFamily;
  input: RunnerJsonValue | null;
  legality: string;
}

/** Bounds that keep a derived input small and its one-of answer set enumerable. */
const MAX_STEPPED_SCALAR = 10_000;
const MAX_RANDOM_RANGE = 64;
const MAX_PERMUTED_LETTERS = 8;
const MAX_HAPPY_STRING_LETTERS = 12;
/** Seven sorted values already admit 17 height-balanced BSTs; six admit at most six. */
const MAX_BALANCED_BST_VALUES = 6;

function isSafeIntegerValue(value: RunnerJsonValue | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

/** One step along the alphabet for lowercase-only text, or null when a letter would leave a-z. */
function lowercaseShift(texts: readonly string[]): ((text: string) => string) | null {
  if (!texts.every((text) => /^[a-z]*$/.test(text))) return null;
  const letters = texts.join('');
  const direction: 1 | -1 | null = !letters.includes('z') ? 1 : !letters.includes('a') ? -1 : null;
  if (direction === null || letters.length === 0) return null;
  return (text) => [...text].map((character) => shiftLetter(character, direction)).join('');
}

function doubleBitmasks(record: JsonRecord): JsonRecord | null {
  const values = record.d;
  if (!Array.isArray(values) || !values.some((value) => value !== 0)) return null;
  if (
    !values.every(
      (value) => isSafeIntegerValue(value) && value >= 0 && Number.isSafeInteger(value * 2),
    )
  ) {
    return null;
  }
  return { ...record, d: (values as number[]).map((value) => value * 2) };
}

function shiftTweetWords(record: JsonRecord): JsonRecord | null {
  const tweets = record.tweets;
  if (!Array.isArray(tweets) || tweets.length === 0) return null;
  if (!tweets.every((tweet) => isRecord(tweet) && typeof tweet.word === 'string')) return null;
  const entries = tweets as JsonRecord[];
  const shift = lowercaseShift(entries.map((tweet) => tweet.word as string));
  if (!shift) return null;
  return {
    ...record,
    tweets: entries.map((tweet) => ({ ...tweet, word: shift(tweet.word as string) })),
  };
}

function appendRisingEvenPart(record: JsonRecord): JsonRecord | null {
  const finalSum = record.finalSum;
  if (!isSafeIntegerValue(finalSum) || finalSum <= 0 || finalSum % 2 !== 0) return null;
  if (finalSum > MAX_STEPPED_SCALAR) return null;
  const half = finalSum / 2;
  let parts = 0;
  while (((parts + 1) * (parts + 2)) / 2 <= half) parts += 1;
  // Sets of `parts` distinct positive integers summing to `half` match the
  // partitions of this leftover, so the maximal split is unique only for 0 or 1.
  const leftover = half - (parts * (parts + 1)) / 2;
  if (leftover > 1) return null;
  const next = finalSum + 2 * (parts + 1);
  return next <= MAX_STEPPED_SCALAR ? { ...record, finalSum: next } : null;
}

function translateRandomRange(record: JsonRecord): JsonRecord | null {
  const { minVal, maxVal, seed } = record;
  if (!isSafeIntegerValue(minVal) || !isSafeIntegerValue(maxVal) || !isSafeIntegerValue(seed)) {
    return null;
  }
  if (Math.abs(minVal) >= MAX_STEPPED_SCALAR || Math.abs(maxVal) >= MAX_STEPPED_SCALAR) return null;
  if (Math.abs(maxVal - minVal) + 1 > MAX_RANDOM_RANGE || !Number.isSafeInteger(seed + 1)) {
    return null;
  }
  return { ...record, minVal: minVal + 1, maxVal: maxVal + 1, seed: seed + 1 };
}

function extendFreeRange(record: JsonRecord): JsonRecord | null {
  const { maxVal, blocked, seed } = record;
  if (!isSafeIntegerValue(maxVal) || maxVal < 0 || maxVal + 2 > MAX_RANDOM_RANGE) return null;
  if (!Array.isArray(blocked) || !blocked.every((value) => isSafeIntegerValue(value))) return null;
  if (!isSafeIntegerValue(seed) || !Number.isSafeInteger(seed + 1)) return null;
  return { ...record, maxVal: maxVal + 1, seed: seed + 1 };
}

function transposeRowStrings(record: JsonRecord): JsonRecord | null {
  const grid = record.grid;
  if (!Array.isArray(grid) || grid.length === 0) return null;
  if (!grid.every((row) => typeof row === 'string')) return null;
  const rows = grid as string[];
  const width = rows[0]!.length;
  if (width === 0 || !rows.every((row) => row.length === width && /^[XY.]+$/.test(row))) {
    return null;
  }
  const cells = rows.join('');
  if (!cells.includes('X') || !cells.includes('Y')) return null;
  return {
    ...record,
    grid: Array.from({ length: width }, (_, column) => rows.map((row) => row[column]!).join('')),
  };
}

function shiftOrderAndText(record: JsonRecord): JsonRecord | null {
  const { order, s } = record;
  if (typeof order !== 'string' || typeof s !== 'string') return null;
  if (s.length > MAX_PERMUTED_LETTERS || new Set(order).size !== order.length) return null;
  const shift = lowercaseShift([order, s]);
  return shift ? { ...record, order: shift(order), s: shift(s) } : null;
}

function addOneLetterA(record: JsonRecord): JsonRecord | null {
  const { a, b, c } = record;
  if (!isSafeIntegerValue(a) || !isSafeIntegerValue(b) || !isSafeIntegerValue(c)) return null;
  if (a < 0 || b < 0 || c < 0 || a + b + c + 1 > MAX_HAPPY_STRING_LETTERS) return null;
  return { ...record, a: a + 1 };
}

function doubleSortedValues(record: JsonRecord, key: 'list' | 'nums'): JsonRecord | null {
  const values = record[key];
  if (!Array.isArray(values) || values.length > MAX_BALANCED_BST_VALUES) return null;
  if (!values.every((value) => isSafeIntegerValue(value) && Number.isSafeInteger(value * 2))) {
    return null;
  }
  const sorted = values as number[];
  if (sorted.some((value, index) => index > 0 && sorted[index - 1]! >= value)) return null;
  if (!sorted.some((value) => value !== 0)) return null;
  return { ...record, [key]: sorted.map((value) => value * 2) };
}

function translateRelationalKeys(record: JsonRecord): JsonRecord | null {
  const translated: JsonRecord = {};
  let changed = false;
  for (const [table, rows] of Object.entries(record)) {
    if (!Array.isArray(rows)) return null;
    const nextRows: RunnerJsonValue[] = [];
    for (const value of rows) {
      if (!isRecord(value)) return null;
      const row: JsonRecord = { ...value };
      for (const key of ['id', 'customerId', 'departmentId', 'managerId']) {
        const current = row[key];
        if (typeof current !== 'number' || (key === 'managerId' && current === 0)) continue;
        if (!Number.isSafeInteger(current) || !Number.isSafeInteger(current + 1000)) return null;
        row[key] = current + 1000;
        changed = true;
      }
      nextRows.push(row);
    }
    translated[table] = nextRows;
  }
  return changed ? translated : null;
}

/**
 * Hand-written derivations for problems whose inputs no shared family fits.
 * Each one is exclusive: when it declines a sample, the next sample is tried
 * and the shared fallbacks below are not, because they were never read against
 * these statements (an alphabet shift of `s` alone, or a scaled 7-value list
 * whose balanced-BST answer set is too large to enumerate, for example).
 */
const PROBLEM_SPECIFIC_ATTEMPTS: Readonly<
  Record<string, (record: JsonRecord) => PrivateCaseAttempt>
> = {
  'prep-design-load-balancer': (record) => ({
    family: 'operation-replay',
    input: extendLoadBalancer(record),
    legality: 'one more next call advances the cursor without changing the server list',
  }),
  'prep-design-phone-directory': (record) => ({
    family: 'operation-replay',
    input: replayPhoneLookup(record),
    legality: 'an added digit-string number can be looked up again without changing contacts',
  }),
  'imp-0-04-graph-traversal': (record) => ({
    family: 'graph-label-rotation',
    input: rotateGraph(record),
    legality:
      'vertex labels are bijectively renamed with every neighbor row kept in order, so adj stays a symmetric adjacency list over 0..n-1 and both traversals start from the vertex now labelled 0',
  }),
  'imp-1-subset-component': (record) => ({
    family: 'numeric-scale',
    input: doubleBitmasks(record),
    legality:
      'doubling renames bit i to bit i+1 in every value; values stay non-negative safe integers far below bit 63, and the injective bit renaming keeps every overlap, so each subset keeps its component count',
  }),
  'prep-hash-maps-find-top-k-tweet-words-in-last': (record) => ({
    family: 'alphabet-shift',
    input: shiftTweetWords(record),
    legality:
      'every tweet word moves one letter along a-z without leaving it, a monotone renaming that keeps word equality and alphabetical tie order, while times, now, window and k stay fixed',
  }),
  'prep-math-maximum-split-of-positive-even-integers': (record) => ({
    family: 'scalar-step',
    input: appendRisingEvenPart(record),
    legality:
      'finalSum grows by the next rising even part 2(k+1), so it stays positive and even with the same leftover after 2+4+...+2(k+1); the largest split gains one part and stays unique because that leftover is 0 or 1',
  }),
  'prep-math-random-number': (record) => ({
    family: 'interval-translation',
    input: translateRandomRange(record),
    legality:
      'both bounds move up by one, keeping their order and the inclusive range size, and the seed steps to another integer; all three stay plain integers, which is all the statement requires',
  }),
  'prep-math-random-number-not-in-array': (record) => ({
    family: 'scalar-step',
    input: extendFreeRange(record),
    legality:
      'maxVal grows by one and the seed steps to another integer while blocked is unchanged; maxVal stays a non-negative integer, and blocked values outside [0, maxVal] still block nothing',
  }),
  'prep-matrices-nearest-bikes': (record) => ({
    family: 'matrix-transpose',
    input: transposeRowStrings(record),
    legality:
      "transposing the row strings swaps rows and columns: the grid stays rectangular over the same 'Y', 'X' and '.' cells with at least one worker and one bike, and |row difference| + |column difference| is symmetric in the two axes",
  }),
  'prep-strings-custom-sort-string': (record) => ({
    family: 'alphabet-shift',
    input: shiftOrderAndText(record),
    legality:
      'order and s are renamed by the same one-step shift without leaving a-z, so order keeps distinct lowercase letters, s stays lowercase, and every precedence order imposes on s is preserved',
  }),
  'prep-strings-longest-happy-string': (record) => ({
    family: 'scalar-step',
    input: addOneLetterA(record),
    legality:
      'a steps up by one while b and c stay fixed, so the input is still three small non-negative letter counts, the only constraint the statement places on it',
  }),
  'prep-trees-convert-sorted-array-to-bst': (record) => ({
    family: 'numeric-scale',
    input: doubleSortedValues(record, 'nums'),
    legality:
      'doubling keeps nums a strictly increasing integer array, so the same height-balanced shapes hold the doubled values; at most six values keep the answer set small',
  }),
  'prep-trees-convert-sorted-linked-list-to-bst': (record) => ({
    family: 'numeric-scale',
    input: doubleSortedValues(record, 'list'),
    legality:
      'doubling keeps the list values strictly increasing integers, so the same height-balanced shapes hold the doubled values; at most six values keep the answer set small',
  }),
};

function candidate(
  family: PrivateCaseFamily,
  from: string,
  input: RunnerJsonValue | null,
  legality: string,
  published: readonly PrivateCaseSample[],
): PrivateCaseDerivation {
  if (input === null) return { ok: false, reason: `${family} structural guard declined` };
  const serialized = JSON.stringify(input);
  if (published.some((sample) => JSON.stringify(sample.value) === serialized)) {
    return { ok: false, reason: `${family} produced a published input` };
  }
  return { ok: true, candidate: { family, from, input, legality } };
}

export function derivePrivateCase(
  problemId: string,
  samples: readonly PrivateCaseSample[],
): PrivateCaseDerivation {
  let lastReason = 'no record-shaped sample';
  for (const base of samples) {
    if (!isRecord(base.value)) continue;
    const record = base.value;
    if (DATABASE_INTERVIEW_IDS.has(problemId)) {
      const result = candidate(
        'relational-key-translation',
        base.id,
        translateRelationalKeys(record),
        'every primary and foreign key moves by the same offset, preserving joins, uniqueness, missing references, and root sentinel 0',
        samples,
      );
      if (result.ok) return result;
      lastReason = result.reason;
      continue;
    }
    const specific = PROBLEM_SPECIFIC_ATTEMPTS[problemId];
    if (specific) {
      const attempt = specific(record);
      const result = candidate(attempt.family, base.id, attempt.input, attempt.legality, samples);
      if (result.ok) return result;
      lastReason = result.reason;
      continue;
    }
    const attempts: PrivateCaseAttempt[] = [];
    if (GRAPH_IDS.has(problemId)) {
      attempts.push({
        family: 'graph-label-rotation',
        input: rotateGraph(record),
        legality:
          'vertex labels are bijectively renamed while adjacency and vertex references stay aligned',
      });
    }
    if (INTERVAL_IDS.has(problemId)) {
      attempts.push({
        family: 'interval-translation',
        input: translateIntervals(record),
        legality:
          'interval coordinates and numeric payloads translate together, preserving order, overlap, duration, and positivity',
      });
    }
    if (RESTRICTED_ALPHABET_IDS.has(problemId)) {
      attempts.push({
        family: 'alphabet-mirror',
        input: mirrorRestrictedAlphabet(record, problemId),
        legality: 'the problem alphabet is preserved while direction is mirrored bijectively',
      });
    }
    if (PARENTHESES_IDS.has(problemId)) {
      attempts.push({
        family: 'parentheses-mirror',
        input: mirrorParentheses(record),
        legality:
          'reverse-and-swap is a bijection over delimiter structure and preserves balance constraints',
      });
    }
    if (DIGIT_INPUT_IDS.has(problemId)) {
      attempts.push({
        family: 'digit-mutation',
        input:
          problemId === 'imp-31-expression-add-operators'
            ? extendExpressionDigits(record)
            : BINARY_STRING_IDS.has(problemId)
              ? mutateBinaryStrings(record)
              : problemId === 'prep-strings-minimum-time-difference'
                ? shiftTimePoints(record)
                : mutateDigits(record),
        legality:
          problemId === 'imp-31-expression-add-operators'
            ? 'appending zero preserves the digit grammar and every prior solution extends with +0'
            : BINARY_STRING_IDS.has(problemId)
              ? 'one trailing bit changes while the binary grammar and nonzero leading bit stay valid'
              : problemId === 'prep-strings-minimum-time-difference'
                ? 'every valid clock time moves by seven minutes modulo one day'
                : 'one digit changes without altering the grammar, container shape, or digit domain',
      });
    }
    if (OPERATION_IDS.has(problemId)) {
      attempts.push({
        family: 'operation-replay',
        input: replayReadOperation(record),
        legality: 'a previously valid observation request is repeated against the same live state',
      });
    }
    if (problemId === 'heap-operations') {
      attempts.push({
        family: 'numeric-scale',
        input: numericScale(record),
        legality:
          'positive scaling preserves the operation script, heap ordering, and extracted-value order',
      });
    }
    if (ROW_ORDERED_MATRIX_IDS.has(problemId)) {
      attempts.push({
        family: 'matrix-row-rotation',
        input: rotateMatrixRows(record),
        legality: 'whole rows are reordered without changing any row-local ordering constraint',
      });
    } else if (MATRIX_TRANSPOSE_IDS.has(problemId)) {
      attempts.push({
        family: 'matrix-transpose',
        input: transposeMatrix(record),
        legality: 'transpose preserves rectangularity and the matrix value domain',
      });
    }
    if (Array.isArray(record.tree)) {
      attempts.push({
        family: 'tree-value-scale',
        input: scaleTree(record, problemId),
        legality:
          'positive scaling preserves tree shape, value equality, ordering, signs, and zero locations',
      });
    }
    if (Array.isArray(record.nodes)) {
      attempts.push({
        family: 'node-value-scale',
        input: scaleNodeValues(record),
        legality:
          'only node payloads or sibling order change; pointer indices remain in range and topology stays acyclic',
      });
    }
    if (DOMAIN_CONSTRAINED_SEQUENCE_IDS.has(problemId)) {
      attempts.push({
        family: 'sequence-rotation',
        input: rotateSequence(record),
        legality: 'rotation preserves the exact multiset and its domain constraints',
      });
    }
    if (problemId === 'prep-strings-group-shifted-strings') {
      attempts.push({
        family: 'alphabet-shift',
        input: cyclicAlphabetShift(record),
        legality: 'cyclic alphabet renaming preserves every modulo-26 shift signature',
      });
    }
    if (problemId === 'prep-design-log-analyzer') {
      attempts.push({
        family: 'alphabet-shift',
        input: shiftLogMessages(record),
        legality: 'log levels and delimiters stay fixed while only free-form messages are renamed',
      });
    }
    if (problemId === 'prep-math-convert-integer-to-roman-numeral') {
      attempts.push({
        family: 'scalar-step',
        input: stepBoundedNumber(record, 'num', 3999),
        legality: 'the integer remains inside the canonical Roman-numeral range 1 through 3999',
      });
    }
    attempts.push({
      family: 'alphabet-shift',
      input: shiftAlphabet(record),
      legality:
        'a monotone one-step alphabet mapping preserves lengths, equality patterns, and lexical order',
    });
    attempts.push({
      family: 'numeric-scale',
      input: scaleSelectedFields(
        record,
        new Set([...NUMERIC_DATA_FIELDS, ...RELATED_NUMERIC_FIELDS]),
      ),
      legality:
        'positive scaling preserves shape, equality, order, sign, distinctness, and zero locations',
    });
    attempts.push({
      family: 'matrix-transpose',
      input: transposeMatrix(record),
      legality: 'transpose preserves rectangularity and the matrix value domain',
    });
    attempts.push({
      family: 'scalar-step',
      input: stepScalar(record),
      legality: 'the scalar remains a bounded integer in the same nonnegative or negative domain',
    });

    for (const attempt of attempts) {
      const result = candidate(attempt.family, base.id, attempt.input, attempt.legality, samples);
      if (result.ok) return result;
      lastReason = result.reason;
    }
  }
  return { ok: false, reason: lastReason };
}
