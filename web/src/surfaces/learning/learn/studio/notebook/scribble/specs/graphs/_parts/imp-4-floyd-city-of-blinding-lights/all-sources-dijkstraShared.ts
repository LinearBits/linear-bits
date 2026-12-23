import type { SpecCell } from '../../../../spec/scribbleSpec';

export const I = '∞';

export const row0: SpecCell[] = [0, 4, 5, 7];

export const row1: SpecCell[] = [I, 0, 1, 3];

export const row2: SpecCell[] = [I, 3, 0, 2];

export const row3: SpecCell[] = [I, 1, 2, 0];

export const final: SpecCell[][] = [row0, row1, row2, row3];

export const labels = {
  rowLabels: ['0 →', '1 →', '2 →', '3 →'],
  colLabels: ['→ 0', '→ 1', '→ 2', '→ 3'],
};
