import type { GraphScene, GridFrame, GridScene } from '../../../../spec/scribbleSpec';

export type P = [number, number];

export const S1: P = [6, 1];

export const S2: P = [3, 6];

export const S3: P = [5, 3];

export const S4: P = [2, 4];

export const S5: P = [1, 5];

export const A: P = [4, 2];

export const B: P = [6, 5];

export const C: P = [0, 7];

export const town = (): (number | string)[][] => {
  const cells: (number | string)[][] = Array.from({ length: 8 }, () =>
    Array.from({ length: 8 }, () => ''),
  );
  const put = ([r, c]: P, name: string) => {
    const row = cells[r];
    if (row) row[c] = name;
  };
  put(S1, 'S1');
  put(S2, 'S2');
  put(S3, 'S3');
  put(S4, 'S4');
  put(S5, 'S5');
  put(A, 'A');
  put(B, 'B');
  put(C, 'C');
  return cells;
};

export type Marks = NonNullable<GridFrame['marks']>;

export const shops: Marks = [S1, S2, S3, S4, S5].map(([r, c]) => ({
  r,
  c,
  tone: 'green',
  style: 'fill',
}));

export const homes: Marks = [A, B, C].map(([r, c]) => ({ r, c, tone: 'blue', style: 'fill' }));

export const map: Pick<GridScene, 'kind' | 'rowLabels' | 'colLabels' | 'cells'> = {
  kind: 'grid',
  rowLabels: ['7', '6', '5', '4', '3', '2', '1', '0'],
  colLabels: ['0', '1', '2', '3', '4', '5', '6', '7'],
  cells: town(),
};

export const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'S4', x: 50, y: 10 },
    { id: 'S3', x: 26, y: 48 },
    { id: 'S5', x: 74, y: 48 },
    { id: 'S1', x: 12, y: 88 },
    { id: 'S2', x: 60, y: 88 },
  ],
  edges: [
    { from: 'S4', to: 'S3' },
    { from: 'S4', to: 'S5' },
    { from: 'S3', to: 'S1' },
    { from: 'S5', to: 'S2' },
  ],
};
