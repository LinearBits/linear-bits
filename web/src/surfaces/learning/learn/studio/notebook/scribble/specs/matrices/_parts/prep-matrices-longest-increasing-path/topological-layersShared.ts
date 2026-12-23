import type { GridScene, SpecCell } from '../../../../spec/scribbleSpec';

export const rocks = [
  [9, 9, 4],
  [6, 6, 8],
  [2, 1, 1],
];

export const both = (right: number[][]): SpecCell[][] =>
  rocks.map((row, i) => [...row, ...right[i]!]);

export const field: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '0', '1', '2'],
  gaps: { cols: [2] },
};
