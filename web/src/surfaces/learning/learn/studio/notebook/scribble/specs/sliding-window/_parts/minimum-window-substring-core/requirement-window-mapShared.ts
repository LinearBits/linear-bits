import type { ArrayFrame } from '../../../../spec/scribbleSpec';

export const sign = ['A', 'D', 'O', 'B', 'E', 'C', 'O', 'D', 'E', 'B', 'A', 'N', 'C'];

export const win = (l: number, r: number, tone: 'blue' | 'green' = 'blue') => ({
  from: l,
  to: r,
  tone,
  style: 'bracket' as const,
});

export const lr = (l: number, r: number): NonNullable<ArrayFrame['pointers']> => [
  { at: l, label: 'l', tone: 'orange' },
  { at: r, label: 'r', tone: 'blue' },
];

export type Chips = NonNullable<ArrayFrame['board']>;

/** have counts for A, B, C; ticked kinds; best window so far. */
export const chips = (have: string, ticked: number, best?: string): Chips => [
  { label: 'have', value: have, tone: 'blue' },
  { label: 'ticked', value: `${ticked} of 3`, tone: ticked === 3 ? 'green' : 'purple' },
  ...(best ? [{ label: 'best', value: best, tone: 'pink' as const }] : []),
];
