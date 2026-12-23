import type { ArrayFrame, GridFrame, SpecCell } from '../../../../spec/scribbleSpec';

export const labels = ['1-3', '2-5', '3-10', '4-6', '6-9'];

export const hours = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const row = (at: number, pay: string): SpecCell[] =>
  hours.map((_, c) => (c === at ? pay : ''));

export const cells: SpecCell[][] = [
  row(1, '$20'),
  row(2, '$20'),
  row(3, '$100'),
  row(4, '$70'),
  row(6, '$60'),
];

/** Columns each sorted job covers: [first hour, last hour]. */
export const span: [number, number][] = [
  [1, 2],
  [2, 4],
  [3, 9],
  [4, 5],
  [6, 8],
];

export type Mark = NonNullable<GridFrame['marks']>[number];

export const bar = (r: number, tone: Mark['tone'], style: Mark['style'] = 'fill'): Mark => ({
  r,
  c: span[r]![0],
  c2: span[r]![1],
  tone,
  style,
});

export type Pointer = NonNullable<ArrayFrame['pointers']>[number];

export const top: Pointer[] = [{ row: 0, at: 0, label: 'top', tone: 'orange' }];
