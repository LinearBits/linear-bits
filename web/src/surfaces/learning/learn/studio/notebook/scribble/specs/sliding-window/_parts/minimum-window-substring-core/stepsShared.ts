import type { ArrayFrame } from '../../../../spec/scribbleSpec';

export const sign = ['A', 'D', 'O', 'B', 'E', 'C', 'O', 'D', 'E', 'B', 'A', 'N', 'C'];

export const win = (l: number, r: number, tone: 'blue' | 'green' | 'teal' = 'blue') => ({
  from: l,
  to: r,
  tone,
  style: 'bracket' as const,
});

export const lr = (l: number, r: number): NonNullable<ArrayFrame['pointers']> => [
  { at: l, label: 'l', tone: 'orange' },
  { at: r, label: 'r', tone: 'blue' },
];
