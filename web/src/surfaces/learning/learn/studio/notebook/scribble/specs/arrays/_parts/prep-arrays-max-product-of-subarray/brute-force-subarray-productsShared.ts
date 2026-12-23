import type { GridFrame, GridScene, SpecCell } from '../../../../spec/scribbleSpec';

const _ = '';
const labels = ['2', '−5', '3', '−2', '0', '4'];
export const products: SpecCell[][] = [
  [2, -10, -30, 60, 0, 0],
  [_, -5, -15, 30, 0, 0],
  [_, _, 3, -6, 0, 0],
  [_, _, _, -2, 0, 0],
  [_, _, _, _, 0, 0],
  [_, _, _, _, _, 4],
];
const order: [number, number][] = products.flatMap((row, r) =>
  row.flatMap((_cell, c) => (c >= r ? [[r, c] as [number, number]] : [])),
);
export function filled(k: number): SpecCell[][] {
  const seen = new Set(order.slice(0, k).map(([r, c]) => `${r},${c}`));
  return products.map((row, r) => row.map((cell, c) => (seen.has(`${r},${c}`) ? cell : _)));
}
export const below: NonNullable<GridFrame['marks']> = [1, 2, 3, 4, 5].map((r) => ({
  r,
  c: 0,
  c2: r - 1,
  tone: 'faint' as const,
  style: 'fill' as const,
}));
export const table: Omit<GridScene, 'frames' | 'headline' | 'cells'> = {
  kind: 'grid',
  rowLabels: labels,
  colLabels: labels,
};
