import type { GridFrame, GridScene } from '../../../../spec/scribbleSpec';

export const homes = [
  [1, 0, 0, 0, 1],
  [0, 0, 0, 1, 0],
  [0, 0, 1, 0, 0],
  [0, 1, 0, 0, 0],
];

export const town: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

export type Marks = NonNullable<GridFrame['marks']>;

/* Homes in scan order. */
export const homeList: [number, number][] = [
  [0, 0],
  [0, 4],
  [1, 3],
  [2, 2],
  [3, 1],
];

export const homeMarks: Marks = homeList.map(([r, c]) => ({ r, c, tone: 'yellow', style: 'fill' }));
