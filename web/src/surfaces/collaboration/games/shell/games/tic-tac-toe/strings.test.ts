import { describe, expect, it } from 'vitest';
import { getTicTacToeStrings } from './strings';

describe('tic-tac-toe cell labels', () => {
  it.each(['en', 'ar'] as const)('names each of the nine cells apart (%s)', (locale) => {
    const { cellLabel } = getTicTacToeStrings(locale);
    const labels = Array.from({ length: 9 }, (_, i) => cellLabel(i, null));
    expect(new Set(labels).size).toBe(9);
  });

  it('gives the row, the column, and the mark', () => {
    const { cellLabel } = getTicTacToeStrings('en');
    expect(cellLabel(0, null)).toBe('Row 1, column 1, empty');
    expect(cellLabel(5, 'X')).toBe('Row 2, column 3, X');
    expect(cellLabel(8, 'O')).toBe('Row 3, column 3, O');
  });
});
