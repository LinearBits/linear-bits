import type { GridScene, SpecCell } from '../../../../spec/scribbleSpec';

export const roofs = [
  [3, 4, 5],
  [3, 2, 6],
  [2, 2, 1],
];

export const both = (right: number[][]): SpecCell[][] =>
  roofs.map((row, i) => [...row, ...right[i]!]);

export const city: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'gaps'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2'],
  colLabels: ['0', '1', '2', '0', '1', '2'],
  gaps: { cols: [2] },
};
