import type { ProblemIllustrationModel } from '../problemIllustrationModel';
import { displayValues, arrayRowLayout, matchingPair } from './illustrationShared';

export interface ArrayIllustrationContext {
  readonly model: ProblemIllustrationModel;
  readonly titleId: string;
  readonly visual: ProblemIllustrationModel['arrayVisual'];
  readonly allValues: string[];
  readonly values: string[];
  readonly mainLayout: ReturnType<typeof arrayRowLayout>;
  readonly cellCenter: (index: number) => number;
  readonly pair: readonly [number, number] | undefined;
  readonly pairIndexes: number[];
  readonly pairValues: string[];
  readonly pairLayout: ReturnType<typeof arrayRowLayout>;
  readonly pairCellCenter: (index: number) => number;
  readonly pairLeft: number;
  readonly pairRight: number;
  readonly pairLabel: string;
}

export function buildArrayIllustrationContext(
  model: ProblemIllustrationModel,
  titleId: string,
): ArrayIllustrationContext {
  const allValues = displayValues(model);
  const values = allValues.slice(0, 7);
  const visual = model.arrayVisual;
  const mainLayout = arrayRowLayout(values.length);
  const cellCenter = (index: number) =>
    mainLayout.startX + index * (mainLayout.cellWidth + mainLayout.gap) + mainLayout.cellWidth / 2;
  const pair =
    visual === 'two-sum-pointers' || visual === 'two-sum-map'
      ? matchingPair(allValues, model.target)
      : undefined;
  const pairIndexes =
    pair && pair[1] >= values.length ? [...pair] : values.map((_, index) => index);
  const pairValues = pairIndexes.map((index) => allValues[index] ?? '?');
  const pairLayout = arrayRowLayout(pairValues.length);
  const pairCellCenter = (index: number) =>
    pairLayout.startX + index * (pairLayout.cellWidth + pairLayout.gap) + pairLayout.cellWidth / 2;
  const pairLeft = pair ? pairIndexes.indexOf(pair[0]) : -1;
  const pairRight = pair ? pairIndexes.indexOf(pair[1]) : -1;
  const pairLabel = pair
    ? pairIndexes.length === 2 && allValues.length > 7
      ? 'matching positions in input'
      : allValues.length > 7
        ? 'matching pair · first 7 shown'
        : 'pair that reaches the target'
    : model.target === undefined
      ? 'enter a target to check pairs'
      : allValues.length > 7
        ? 'no pair in input · first 7 shown'
        : 'no pair reaches the target';
  return {
    model,
    titleId,
    visual,
    allValues,
    values,
    mainLayout,
    cellCenter,
    pair,
    pairIndexes,
    pairValues,
    pairLayout,
    pairCellCenter,
    pairLeft,
    pairRight,
    pairLabel,
  };
}
