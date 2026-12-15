import { describe, expect, it } from 'vitest';
import {
  CHESS_PUZZLES,
  applyChessMove,
  boardFromFen,
  chessSquares,
  parseUciMove,
  validateChessPuzzleDeck,
} from './chessPuzzleData';

describe('chess puzzle data', () => {
  it('ships a unique, internally coherent authored study deck', () => {
    expect(CHESS_PUZZLES).toHaveLength(5);
    expect(new Set(CHESS_PUZZLES.map(({ id }) => id)).size).toBe(CHESS_PUZZLES.length);
    expect(() => validateChessPuzzleDeck()).not.toThrow();
  });

  it('scripts only moves that are open and cannot simply be taken by a pawn', () => {
    const files = 'abcdefgh';
    const slides = new Set(['rook', 'bishop', 'queen']);
    for (const puzzle of CHESS_PUZZLES) {
      let { board } = boardFromFen(puzzle.fen);
      for (const step of puzzle.steps) {
        const { from, to } = parseUciMove(step.move.uci);
        const piece = board[from]!;
        if (slides.has(piece.kind)) {
          const df = Math.sign(files.indexOf(to[0]!) - files.indexOf(from[0]!));
          const dr = Math.sign(Number(to[1]) - Number(from[1]));
          let f = files.indexOf(from[0]!) + df;
          let r = Number(from[1]) + dr;
          while (`${files[f]}${r}` !== to) {
            expect(board[`${files[f]}${r}`], `${puzzle.id} ${step.move.uci}`).toBeUndefined();
            f += df;
            r += dr;
          }
        }
        board = applyChessMove(board, step.move.uci);
        const enemy = piece.color === 'white' ? 'black' : 'white';
        const pawnRank = Number(to[1]) + (enemy === 'black' ? 1 : -1);
        for (const df of [-1, 1]) {
          const guard = board[`${files[files.indexOf(to[0]!) + df]}${pawnRank}`];
          const takes = guard?.color === enemy && guard.kind === 'pawn';
          expect(takes, `${puzzle.id} ${step.move.uci} hangs to a pawn`).toBe(false);
        }
        if (step.reply) board = applyChessMove(board, step.reply.uci);
      }
    }
  });

  it('reads FEN positions and applies a promotion without mutating the prior board', () => {
    const { board, sideToMove } = boardFromFen('7k/5P2/6K1/8/8/8/8/8 w - - 0 1');
    const promoted = applyChessMove(board, 'f7f8q');

    expect(sideToMove).toBe('white');
    expect(board.f7).toMatchObject({ color: 'white', kind: 'pawn' });
    expect(promoted.f7).toBeUndefined();
    expect(promoted.f8).toMatchObject({ color: 'white', kind: 'queen' });
  });

  it('keeps board orientation and coordinate moves deterministic', () => {
    expect(chessSquares('white').slice(0, 3)).toEqual(['a8', 'b8', 'c8']);
    expect(chessSquares('black').slice(0, 3)).toEqual(['h1', 'g1', 'f1']);
    expect(parseUciMove('E1E8')).toEqual({ from: 'e1', to: 'e8' });
  });
});
