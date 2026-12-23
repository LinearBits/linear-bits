import type { KeyboardEvent, RefObject } from 'react';
import {
  PIECE_SYMBOLS,
  chessSquareParts,
  type ChessBoard,
  type ChessColor,
  type ChessPuzzle,
} from './chessPuzzleData';

export type FeedbackTone = 'quiet' | 'wrong' | 'correct' | 'complete';

export type Feedback = {
  tone: FeedbackTone;
  text: string;
};

export function colorName(color: ChessColor): string {
  return color === 'white' ? 'White' : 'Black';
}

export function pieceName(board: ChessBoard, square: string): string {
  const piece = board[square];
  return piece ? `${colorName(piece.color)} ${piece.kind} on ${square}` : `Empty ${square}`;
}

type ChessBoardPanelProps = {
  boardRef: RefObject<HTMLDivElement | null>;
  puzzle: ChessPuzzle;
  puzzleIndex: number;
  totalPuzzles: number;
  displayedSquares: string[];
  board: ChessBoard;
  focusedSquare: string;
  selectedSquare: string | null;
  lastWrongSquare: string | null;
  targetSquare: string | null;
  moveHistory: string[];
  onFocusSquare: (square: string) => void;
  onSelectSquare: (square: string) => void;
  onSquareKeyDown: (event: KeyboardEvent<HTMLButtonElement>, square: string) => void;
};

export function ChessBoardPanel({
  boardRef,
  puzzle,
  puzzleIndex,
  totalPuzzles,
  displayedSquares,
  board,
  focusedSquare,
  selectedSquare,
  lastWrongSquare,
  targetSquare,
  moveHistory,
  onFocusSquare,
  onSelectSquare,
  onSquareKeyDown,
}: ChessBoardPanelProps) {
  return (
    <section className="chess-board-panel" aria-labelledby="chess-study-title">
      <header className="chess-board-panel__header">
        <div>
          <span>
            {puzzle.difficulty} study · {String(puzzleIndex + 1).padStart(2, '0')} /{' '}
            {String(totalPuzzles).padStart(2, '0')}
          </span>
          <h2 id="chess-study-title">{puzzle.title}</h2>
        </div>
        <div className="chess-board-panel__turn" data-color={puzzle.sideToMove}>
          <i aria-hidden="true" /> {colorName(puzzle.sideToMove)} to move
        </div>
      </header>

      <div
        ref={boardRef}
        className="chess-board"
        role="grid"
        aria-label={`Chessboard: ${puzzle.title}. ${puzzle.objective}`}
      >
        {displayedSquares.map((square, index) => {
          const piece = board[square];
          const { file, rank } = chessSquareParts(square);
          const displayRow = Math.floor(index / 8);
          const displayColumn = index % 8;
          const isDark = (displayRow + displayColumn) % 2 === 1;
          const selected = selectedSquare === square;
          const isWrong = lastWrongSquare === square;
          const isTarget = targetSquare === square;
          const showRank = displayColumn === 0;
          const showFile = displayRow === 7;
          return (
            <button
              key={square}
              type="button"
              role="gridcell"
              data-square={square}
              data-tone={isDark ? 'dark' : 'light'}
              data-selected={selected || undefined}
              data-wrong={isWrong || undefined}
              data-target={isTarget || undefined}
              className="chess-board__square"
              tabIndex={focusedSquare === square ? 0 : -1}
              aria-label={pieceName(board, square)}
              aria-pressed={selected}
              onFocus={() => onFocusSquare(square)}
              onClick={() => onSelectSquare(square)}
              onKeyDown={(event) => onSquareKeyDown(event, square)}
            >
              {showRank ? (
                <span className="chess-board__rank" aria-hidden="true">
                  {rank}
                </span>
              ) : null}
              {piece ? (
                <span className="chess-board__piece" data-color={piece.color} aria-hidden="true">
                  {PIECE_SYMBOLS[piece.color][piece.kind]}
                </span>
              ) : null}
              {showFile ? (
                <span className="chess-board__file" aria-hidden="true">
                  {file}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <footer className="chess-board-panel__footer">
        <span>Click or use keyboard navigation to move.</span>
        <span>
          {moveHistory.length ? moveHistory.join('  ·  ') : 'Your calculation starts here.'}
        </span>
      </footer>
    </section>
  );
}
