import type { GridFrame, GridScene, SpecCell } from '../../../../spec/scribbleSpec';

export type Cell = [number, number];

export type Marks = NonNullable<GridFrame['marks']>;

export const campus = [
  ['Y', '.', '.', '.', 'X'],
  ['.', '.', '.', '.', '.'],
  ['.', 'X', '.', '.', '.'],
  ['.', '.', 'Y', '.', '.'],
];

export const map: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

export const people: Marks = [
  { r: 0, c: 0, tone: 'blue', style: 'fill' },
  { r: 3, c: 2, tone: 'blue', style: 'fill' },
  { r: 0, c: 4, tone: 'orange', style: 'fill' },
  { r: 2, c: 1, tone: 'orange', style: 'fill' },
];

export const round2: SpecCell[][] = [
  ['Y', 2, 2, 1, 'X'],
  [2, 1, 2, 2, 1],
  [1, 'X', 1, 2, 2],
  [2, 1, 'Y', '.', '.'],
];

export const isPerson = ([r, c]: Cell) => campus[r]?.[c] !== '.';

/** Waiting squares teal (a ring on a bike or worker), taken ones ticked, the current one ringed pink. */
export function look(waiting: Cell[], taken: Cell[], current?: Cell): Marks {
  return [
    ...people,
    ...taken.map(([r, c]): Marks[number] => ({ r, c, tone: 'faint', style: 'done' })),
    ...waiting.map(([r, c]): Marks[number] => ({
      r,
      c,
      tone: 'teal',
      style: isPerson([r, c]) ? 'ring' : 'fill',
    })),
    ...(current ? [{ r: current[0], c: current[1], tone: 'pink', style: 'ring' } as const] : []),
  ];
}

export const ring1: Cell[] = [
  [1, 4],
  [0, 3],
  [3, 1],
  [1, 1],
  [2, 2],
  [2, 0],
];

export const ring2: Cell[] = [
  [2, 4],
  [1, 3],
  [0, 2],
  [3, 2],
  [3, 0],
  [0, 1],
  [1, 2],
  [1, 0],
  [2, 3],
];

export const bikes: Cell[] = [
  [0, 4],
  [2, 1],
];
