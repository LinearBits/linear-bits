import type { GridFrame } from '../../../../spec/scribbleSpec';

export const seats = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const blankSeats = (): (number | string)[] => seats.map(() => '');

export const empty = (rows: number) => Array.from({ length: rows }, blankSeats);

export type Marks = NonNullable<GridFrame['marks']>;

export const bar = (
  r: number,
  a: number,
  b: number,
  tone: Marks[number]['tone'],
): Marks[number] => ({
  r,
  c: a,
  c2: b,
  tone,
  style: 'fill',
});

export const tone = (d: string) => (d === '+1' ? 'green' : 'orange');
