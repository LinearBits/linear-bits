import { describe, expect, it } from 'vitest';
import { blockKind, pieceRoleMeta } from './codePieceRoles';
import type { CodePiece } from './codePieces';

const piece = (id: string, code: string, role: string): CodePiece => ({ id, code, role });

describe('blockKind', () => {
  it('maps signature from role text and func line', () => {
    const sig = piece(
      'sig',
      'func solveNQueens(n int) ([]int, bool) {\n\tqueens := make([]int, n)',
      'signature — return the column per row, plus whether a solution exists',
    );
    expect(blockKind(sig)).toBe('def');
  });

  it('maps loop from for line even without loop in role', () => {
    const safeLoop = piece(
      'safe-loop',
      '\tfor r := 0; r < row; r++ {\n\t\tc := queens[r]',
      'scan the rows already placed',
    );
    expect(blockKind(safeLoop)).toBe('loop');
  });

  it('maps branch from if line', () => {
    const base = piece(
      'base',
      '\tif row == n {\n\t\treturn true\n\t}',
      'base case: every row is filled',
    );
    expect(blockKind(base)).toBe('branch');
  });

  it('maps return from return line', () => {
    const fail = piece('fail', '\treturn nil, false', 'report that no placement worked');
    expect(blockKind(fail)).toBe('return');
  });

  it('pieceRoleMeta includes kind and label', () => {
    const colLoop = piece(
      'col-loop',
      '\tfor col := 0; col < n; col++ {\n\t\tif safe(row, col) {',
      'try each column in the current row',
    );
    const meta = pieceRoleMeta(colLoop);
    expect(meta.kind).toBe('loop');
    expect(meta.label).toBe('loop');
    expect(meta.stroke).toBeTruthy();
  });
});
