import type { GridScene } from '../../../../spec/scribbleSpec';

export const board = [
  ['X', 'X', '.', '.', 'X'],
  ['.', '.', '.', '.', 'X'],
  ['X', '.', 'X', '.', 'X'],
  ['X', '.', '.', '.', '.'],
];

export const afterShip2 = [
  ['.', '.', '.', '.', '.'],
  ['.', '.', '.', '.', '.'],
  ['X', '.', 'X', '.', '.'],
  ['X', '.', '.', '.', '.'],
];

export const base: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels'> = {
  kind: 'grid',
  rowLabels: ['0', '1', '2', '3'],
  colLabels: ['0', '1', '2', '3', '4'],
};

export const ship1 = { r: 0, c: 0, c2: 1, tone: 'faint', style: 'done' } as const;

export const ship2 = { r: 0, c: 4, r2: 2, tone: 'faint', style: 'done' } as const;
