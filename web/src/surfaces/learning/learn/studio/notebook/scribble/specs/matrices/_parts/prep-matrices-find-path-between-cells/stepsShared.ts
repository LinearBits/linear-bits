import type { GridScene } from '../../../../spec/scribbleSpec';

export const maze = [
  [0, 0, 0, 0],
  [0, 1, 1, 0],
  [0, 0, 0, 1],
  [1, 1, 0, 0],
];

export const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3'],
  cells: maze,
};

export const walls = [
  { r: 1, c: 1, c2: 2, tone: 'ink' as const, style: 'fill' as const },
  { r: 2, c: 3, tone: 'ink' as const, style: 'fill' as const },
  { r: 3, c: 0, c2: 1, tone: 'ink' as const, style: 'fill' as const },
];

export const cheese = { r: 3, c: 3, tone: 'yellow' as const, style: 'ring' as const };
