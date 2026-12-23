import { countLabel } from '@/lib/utils/plural';
import {
  arrayVisualLabel,
  hintsFor,
  inferArrayVisual,
  inferKind,
  inferStringVisual,
  kindLabel,
} from './problemIllustrationClassify';
import {
  asRecord,
  edgesFrom,
  fieldsFrom,
  gridFrom,
  intervalsFrom,
  numberFrom,
  numericSecondarySequenceFrom,
  numericSequenceFrom,
  parseInput,
  recordValue,
  secondarySequenceFrom,
  sequenceFrom,
  stringPairFrom,
  targetFrom,
  taskSequenceFrom,
  twoSumTargetFrom,
  wrapWidthFrom,
} from './problemIllustrationParse';
import {
  NUMERIC_ARRAY_VISUALS,
  STRING_VISUAL_LABELS,
  type ProblemIllustrationModel,
  type ProblemIllustrationSource,
} from './problemIllustrationTypes';

export type { ProblemIllustrationModel };

export function buildProblemIllustration(
  source: ProblemIllustrationSource,
): ProblemIllustrationModel {
  const kind = inferKind(source);
  const arrayVisual = inferArrayVisual(source);
  const windowName = `${source.id} ${source.title}`.toLowerCase();
  const maxWindowSum =
    arrayVisual === 'window' &&
    (windowName.includes('max-subarray-sum') ||
      windowName.includes('max-sum-of-subarray') ||
      windowName.includes('maximum sum window') ||
      windowName.includes('max sum window'));
  const stringVisual = inferStringVisual(source, kind);
  const stringInput = asRecord(source.input);
  const parsedStringInput = parseInput(source.input);
  const stringText =
    stringVisual === 'unique-substring' ||
    stringVisual === 'min-remove-parentheses' ||
    stringVisual === 'min-add-parentheses' ||
    stringVisual === 'word-break'
      ? typeof stringInput?.s === 'string'
        ? stringInput.s
        : typeof parsedStringInput === 'string'
          ? parsedStringInput
          : undefined
      : undefined;
  const stringPair: readonly [string, string] | undefined =
    stringVisual === 'anagram' || stringVisual === 'isomorphic' || stringVisual === 'min-window'
      ? stringPairFrom(source.input)
      : undefined;
  const wordsCandidate =
    stringVisual === 'word-break'
      ? recordValue(stringInput, ['wordDict', 'dictionary', 'words'])
      : stringVisual === 'word-wrap'
        ? Array.isArray(parsedStringInput)
          ? parsedStringInput
          : recordValue(stringInput, ['words'])
        : Array.isArray(parsedStringInput)
          ? parsedStringInput
          : recordValue(stringInput, ['strs', 'words', 'strings']);
  const stringWords =
    (stringVisual === 'common-prefix' ||
      stringVisual === 'word-break' ||
      stringVisual === 'word-wrap') &&
    Array.isArray(wordsCandidate) &&
    wordsCandidate.every((word) => typeof word === 'string')
      ? (wordsCandidate as string[])
      : undefined;
  const windowSize = numberFrom(source.input, ['k', 'windowSize', 'window', 'size']);
  const wrapWidth = stringVisual === 'word-wrap' ? wrapWidthFrom(source.input) : undefined;
  const intervalRows = kind === 'intervals' ? intervalsFrom(source.input) : [];
  const grid = kind === 'grid' ? gridFrom(source.input) : intervalRows;
  const rawValues =
    stringText !== undefined
      ? [...stringText]
      : stringPair
        ? [...stringPair[0]]
        : stringWords
          ? stringWords
          : arrayVisual === 'task-schedule'
            ? taskSequenceFrom(source.input, kind)
            : NUMERIC_ARRAY_VISUALS.has(arrayVisual)
              ? numericSequenceFrom(source.input, kind)
              : sequenceFrom(source.input, kind);
  const rawSecondaryValues = stringPair
    ? [...stringPair[1]]
    : arrayVisual === 'intersection' || arrayVisual === 'merge-arrays'
      ? numericSecondarySequenceFrom(source.input)
      : secondarySequenceFrom(source.input);
  const edges = kind === 'graph' ? edgesFrom(source.input) : [];
  const target =
    arrayVisual === 'two-sum-pointers' || arrayVisual === 'two-sum-map'
      ? twoSumTargetFrom(source.input)
      : targetFrom(source.input);
  const cooldown =
    arrayVisual === 'task-schedule' ? numberFrom(source.input, ['n', 'cooldown']) : undefined;
  const firstArrayLength = numberFrom(source.input, ['m']);
  const secondArrayLength = numberFrom(source.input, ['n']);
  const values =
    arrayVisual === 'merge-arrays' && firstArrayLength !== undefined
      ? rawValues.slice(0, firstArrayLength)
      : rawValues;
  const secondaryValues =
    arrayVisual === 'merge-arrays' && secondArrayLength !== undefined
      ? rawSecondaryValues.slice(0, secondArrayLength)
      : rawSecondaryValues;
  const cycleAt = numberFrom(source.input, ['pos', 'cycleAt', 'cycle', 'tail']);
  let maxGridCols = 0;
  if (grid.length > 0) {
    for (let i = 0; i < grid.length; i++) {
      if (grid[i]!.length > maxGridCols) maxGridCols = grid[i]!.length;
    }
  }
  let edgeNodeCount = 0;
  if (edges.length > 0) {
    const nodeSet = new Set<string>();
    for (let i = 0; i < edges.length; i++) {
      nodeSet.add(edges[i]![0]);
      nodeSet.add(edges[i]![1]);
    }
    edgeNodeCount = nodeSet.size;
  }
  const count =
    stringText !== undefined
      ? countLabel([...stringText].length, 'character')
      : stringPair
        ? `${stringPair[0].length} in s · ${stringPair[1].length} in t`
        : stringWords
          ? countLabel(stringWords.length, 'word')
          : grid.length > 0
            ? `${grid.length} × ${maxGridCols}`
            : edges.length > 0
              ? countLabel(edgeNodeCount, 'node')
              : values.length > 0
                ? countLabel(values.length, kind === 'string' ? 'character' : 'value')
                : 'visual guide';
  const detail = target
    ? `${count} · target ${target}`
    : wrapWidth !== undefined
      ? `${count} · width ${wrapWidth}`
      : count;

  return {
    kind,
    arrayVisual,
    label: stringVisual
      ? STRING_VISUAL_LABELS[stringVisual]
      : (arrayVisualLabel(arrayVisual) ?? kindLabel(kind)),
    detail,
    values,
    secondaryValues,
    grid,
    edges,
    fields: fieldsFrom(source.input),
    hints: hintsFor(source, kind, windowSize, arrayVisual),
    ...(target ? { target } : {}),
    ...(windowSize !== undefined ? { windowSize } : {}),
    ...(maxWindowSum ? { maxWindowSum } : {}),
    ...(stringVisual ? { stringVisual } : {}),
    ...(stringPair ? { stringPair } : {}),
    ...(stringWords ? { stringWords } : {}),
    ...(stringText !== undefined ? { stringText } : {}),
    ...(wrapWidth !== undefined ? { wrapWidth } : {}),
    ...(cooldown !== undefined ? { cooldown } : {}),
    ...(cycleAt !== undefined ? { cycleAt } : {}),
  };
}
