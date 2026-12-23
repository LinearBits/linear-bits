import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CrownIcon,
  FlipVertical2Icon,
  LightbulbIcon,
  RotateCcwIcon,
  SparklesIcon,
  TargetIcon,
  TrophyIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  decodeRoutePart,
  pagePath,
  pathnameRest,
  pushAppUrl,
  replaceAppUrl,
} from '@/lib/navigation/appRoute';
import { useAppUrlSync } from '../useExperimentSubroute';
import {
  CHESS_PUZZLES,
  CHESS_PUZZLE_IDS,
  PIECE_SYMBOLS,
  applyChessMove,
  boardFromFen,
  chessSquareParts,
  chessSquares,
  getChessPuzzleById,
  parseUciMove,
  type ChessBoard,
  type ChessColor,
} from './chessPuzzleData';
import {
  completeChessPuzzle,
  recordChessPuzzleAttempt,
  setActiveChessPuzzle,
  setChessPuzzleOrientation,
  useChessPuzzleState,
} from './chessPuzzleState';
import './ChessPuzzlePage.css';

type ChessPuzzlePageProps = {
  onBack: () => void;
};

type FeedbackTone = 'quiet' | 'wrong' | 'correct' | 'complete';

type Feedback = {
  tone: FeedbackTone;
  text: string;
};

function boardForPuzzle(puzzleId: string): ChessBoard {
  return boardFromFen(getChessPuzzleById(puzzleId).fen).board;
}

function colorName(color: ChessColor): string {
  return color === 'white' ? 'White' : 'Black';
}

function pieceName(board: ChessBoard, square: string): string {
  const piece = board[square];
  return piece ? `${colorName(piece.color)} ${piece.kind} on ${square}` : `Empty ${square}`;
}

function moveMatches(from: string, to: string, expectedUci: string): boolean {
  const expected = parseUciMove(expectedUci);
  return expected.from === from && expected.to === to;
}

function nextOrientation(current: ChessColor): ChessColor {
  return current === 'white' ? 'black' : 'white';
}

function routePuzzleId(): { puzzleId: string | null; invalid: boolean } {
  if (typeof location === 'undefined') return { puzzleId: null, invalid: false };
  const parts = pathnameRest(location.pathname).split('/').filter(Boolean);
  if (parts[1] !== 'chess-puzzle') return { puzzleId: null, invalid: false };
  if (!parts[2]) return { puzzleId: null, invalid: false };
  if (parts[2] === 'study' && parts[3]) {
    const id = decodeRoutePart(parts[3]);
    const valid = CHESS_PUZZLE_IDS.has(id);
    return { puzzleId: valid ? id : null, invalid: !valid || parts.length > 4 };
  }
  return { puzzleId: null, invalid: true };
}

function studyPath(puzzleId: string): string {
  const pathname = `${pagePath('experiments')}/chess-puzzle/study/${encodeURIComponent(puzzleId)}`;
  if (typeof location === 'undefined') return pathname;
  return `${pathname}${location.search}${location.hash}`;
}

export function ChessPuzzlePage({ onBack }: ChessPuzzlePageProps) {
  const progress = useChessPuzzleState();
  const route = routePuzzleId();
  const puzzleId = route.puzzleId ?? progress.activePuzzleId;
  const puzzle = getChessPuzzleById(puzzleId);
  const puzzleIndex = CHESS_PUZZLES.findIndex(({ id }) => id === puzzle.id);
  const skipUrlPush = useRef(true);
  const [board, setBoard] = useState<ChessBoard>(() => boardForPuzzle(puzzle.id));
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [focusedSquare, setFocusedSquare] = useState('e4');
  const [stepIndex, setStepIndex] = useState(0);
  const [hintIndex, setHintIndex] = useState(0);
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [lastWrongSquare, setLastWrongSquare] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>({
    tone: 'quiet',
    text: 'Select a piece, then select its destination. You can also use Arrow keys, Enter, and Escape.',
  });
  const boardRef = useRef<HTMLDivElement>(null);

  const isSolved = stepIndex >= puzzle.steps.length;
  const solvedCount = progress.completedPuzzleIds.length;
  const accuracy =
    progress.totalAttempts === 0
      ? '—'
      : `${Math.round(
          ((progress.totalAttempts - progress.totalMistakes) / progress.totalAttempts) * 100,
        )}%`;
  const expectedStep = puzzle.steps[stepIndex];
  const revealedHint =
    hintIndex > 0 ? puzzle.hints[Math.min(hintIndex - 1, puzzle.hints.length - 1)] : null;
  const targetSquare =
    hintIndex >= puzzle.hints.length && expectedStep
      ? parseUciMove(expectedStep.move.uci).to
      : null;

  const resetPuzzle = useCallback(() => {
    setBoard(boardForPuzzle(puzzle.id));
    setSelectedSquare(null);
    // Start keyboard focus on the mover's king: focusing the piece that has to
    // move announced the solution's first half to keyboard and screen-reader users.
    const fresh = boardForPuzzle(puzzle.id);
    setFocusedSquare(
      Object.keys(fresh).find(
        (square) => fresh[square]?.kind === 'king' && fresh[square]?.color === puzzle.sideToMove,
      ) ?? 'e4',
    );
    setStepIndex(0);
    setHintIndex(0);
    setMoveHistory([]);
    setLastWrongSquare(null);
    setFeedback({
      tone: 'quiet',
      text: 'Fresh board. Start with the forcing move.',
    });
  }, [puzzle.id, puzzle.sideToMove]);

  useEffect(() => {
    resetPuzzle();
  }, [resetPuzzle]);

  useAppUrlSync(() => {
    const nextRoute = routePuzzleId();
    if (nextRoute.invalid) {
      replaceAppUrl(studyPath(getChessPuzzleById(undefined).id));
      return;
    }
    if (nextRoute.puzzleId) setActiveChessPuzzle(nextRoute.puzzleId);
  });

  useEffect(() => {
    if (route.puzzleId && route.puzzleId !== progress.activePuzzleId) {
      setActiveChessPuzzle(route.puzzleId);
    }
  }, [progress.activePuzzleId, route.puzzleId]);

  useEffect(() => {
    if (skipUrlPush.current) {
      skipUrlPush.current = false;
      return;
    }
    const nextRoute = routePuzzleId();
    if (nextRoute.puzzleId === progress.activePuzzleId) return;
    pushAppUrl(studyPath(progress.activePuzzleId));
  }, [progress.activePuzzleId]);

  const navigatePuzzle = useCallback(
    (offset: number) => {
      const nextIndex = (puzzleIndex + offset + CHESS_PUZZLES.length) % CHESS_PUZZLES.length;
      const nextPuzzle = CHESS_PUZZLES[nextIndex];
      if (nextPuzzle) setActiveChessPuzzle(nextPuzzle.id);
    },
    [puzzleIndex],
  );

  const focusSquare = useCallback((square: string) => {
    setFocusedSquare(square);
    requestAnimationFrame(() => {
      boardRef.current
        ?.querySelector<HTMLButtonElement>(`button[data-square="${square}"]`)
        ?.focus();
    });
  }, []);

  const handleAttempt = useCallback(
    (from: string, to: string) => {
      const expected = puzzle.steps[stepIndex];
      if (!expected || isSolved) return;

      if (!moveMatches(from, to, expected.move.uci)) {
        recordChessPuzzleAttempt(false);
        setLastWrongSquare(to);
        setFeedback({
          tone: 'wrong',
          text: 'Not this time. Look for the move that gives the defender the least room to breathe.',
        });
        return;
      }

      recordChessPuzzleAttempt(true);
      let nextBoard = applyChessMove(board, expected.move.uci);
      const nextHistory = [...moveHistory, expected.move.san];
      if (expected.reply) {
        nextBoard = applyChessMove(nextBoard, expected.reply.uci);
        nextHistory.push(expected.reply.san);
      }

      const nextStepIndex = stepIndex + 1;
      setBoard(nextBoard);
      setMoveHistory(nextHistory);
      setSelectedSquare(null);
      setLastWrongSquare(null);
      setStepIndex(nextStepIndex);

      if (nextStepIndex >= puzzle.steps.length) {
        completeChessPuzzle(puzzle.id);
        setFeedback({
          tone: 'complete',
          text: `Puzzle solved. ${puzzle.lesson}`,
        });
      } else {
        setFeedback({
          tone: 'correct',
          text: expected.reply
            ? `Correct. ${expected.reply.san} is the reply. Find the follow-up.`
            : 'Correct. Keep calculating.',
        });
      }
    },
    [board, isSolved, moveHistory, puzzle, stepIndex],
  );

  const selectSquare = useCallback(
    (square: string) => {
      if (isSolved) {
        setFeedback({
          tone: 'complete',
          text: 'Solved. Move to the next study or reset this board.',
        });
        return;
      }

      const piece = board[square];
      if (!selectedSquare) {
        if (piece?.color === puzzle.sideToMove) {
          setSelectedSquare(square);
          setLastWrongSquare(null);
          setFeedback({
            tone: 'quiet',
            text: `${pieceName(board, square)} selected. Choose its destination.`,
          });
        } else {
          setFeedback({
            tone: 'quiet',
            text: `It is ${colorName(puzzle.sideToMove)} to move. Choose one of its pieces.`,
          });
        }
        return;
      }

      if (square === selectedSquare) {
        setSelectedSquare(null);
        setFeedback({ tone: 'quiet', text: 'Selection cleared.' });
        return;
      }

      if (piece?.color === puzzle.sideToMove) {
        setSelectedSquare(square);
        setLastWrongSquare(null);
        setFeedback({
          tone: 'quiet',
          text: `${pieceName(board, square)} selected. Choose its destination.`,
        });
        return;
      }

      handleAttempt(selectedSquare, square);
    },
    [board, handleAttempt, isSolved, puzzle.sideToMove, selectedSquare],
  );

  const handleSquareKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, square: string) => {
      const displayedSquares = chessSquares(progress.orientation);
      const index = displayedSquares.indexOf(square);
      const row = Math.floor(index / 8);
      const column = index % 8;
      const movement: Record<string, [number, number]> = {
        ArrowUp: [-1, 0],
        ArrowDown: [1, 0],
        ArrowLeft: [0, -1],
        ArrowRight: [0, 1],
      };
      const direction = movement[event.key];
      if (direction) {
        event.preventDefault();
        event.stopPropagation();
        const nextRow = Math.min(7, Math.max(0, row + direction[0]));
        const nextColumn = Math.min(7, Math.max(0, column + direction[1]));
        const nextSquare = displayedSquares[nextRow * 8 + nextColumn];
        if (nextSquare) focusSquare(nextSquare);
        return;
      }

      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        event.stopPropagation();
        selectSquare(square);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setSelectedSquare(null);
        setFeedback({ tone: 'quiet', text: 'Selection cleared.' });
      }
    },
    [focusSquare, progress.orientation, selectSquare],
  );

  const revealHint = () => {
    const nextHintIndex = Math.min(hintIndex + 1, puzzle.hints.length + 1);
    setHintIndex(nextHintIndex);
    if (nextHintIndex <= puzzle.hints.length) {
      setFeedback({
        tone: 'quiet',
        text: puzzle.hints[nextHintIndex - 1] ?? 'Keep looking for forcing moves.',
      });
    } else if (expectedStep) {
      setFeedback({
        tone: 'quiet',
        text: `The destination is ${parseUciMove(expectedStep.move.uci).to}. Now explain why it works.`,
      });
    }
  };

  const displayedSquares = useMemo(
    () => chessSquares(progress.orientation),
    [progress.orientation],
  );

  return (
    <div className="chess-puzzle-page" data-testid="chess-puzzle-page">
      <header className="chess-puzzle-page__masthead">
        <button tabIndex={0} className="chess-puzzle-page__back" type="button" onClick={onBack}>
          <ArrowLeftIcon size={16} /> All experiments
        </button>
        <div className="chess-puzzle-page__title-row">
          <div>
            <p>Experiments / tactics canvas</p>
            <h1>Chess tactics</h1>
            <span>
              A focused, original study deck for seeing forcing moves before calculating lines.
            </span>
          </div>
          <div className="chess-puzzle-page__origin">
            <CrownIcon size={17} aria-hidden="true" />
            <span>Original LinearBits studies</span>
          </div>
        </div>
      </header>

      <section className="chess-puzzle-page__primer" aria-label="Chess puzzle method">
        <div className="chess-puzzle-page__primer-lead">
          <TargetIcon size={19} aria-hidden="true" />
          <div>
            <span>Use a forcing-move scan</span>
            <strong>Checks → captures → threats</strong>
          </div>
        </div>
        <ol>
          <li>
            <b>01</b>
            <span>Find the king's safe squares.</span>
          </li>
          <li>
            <b>02</b>
            <span>Ask which move removes them.</span>
          </li>
          <li>
            <b>03</b>
            <span>Calculate the reply before moving.</span>
          </li>
        </ol>
      </section>

      <section className="chess-puzzle-page__metrics" aria-label="Your chess tactics progress">
        <div>
          <span>Solved</span>
          <strong>
            {solvedCount} / {CHESS_PUZZLES.length}
          </strong>
        </div>
        <div>
          <span>Accuracy</span>
          <strong>{accuracy}</strong>
        </div>
        <div>
          <span>Best run</span>
          <strong>{progress.bestStreak}</strong>
        </div>
        <div className="chess-puzzle-page__metrics-note">
          <SparklesIcon size={15} aria-hidden="true" /> Offline progress stays on this device.
        </div>
      </section>

      <nav className="chess-puzzle-page__deck-nav" aria-label="Chess tactic deck">
        {CHESS_PUZZLES.map((study, index) => {
          const active = study.id === puzzle.id;
          const solved = progress.completedPuzzleIds.includes(study.id);
          return (
            <button
              tabIndex={0}
              key={study.id}
              type="button"
              data-active={active || undefined}
              aria-current={active ? 'step' : undefined}
              aria-label={`${String(index + 1).padStart(2, '0')} ${study.title}${solved ? ', solved' : ''}`}
              onClick={() => setActiveChessPuzzle(study.id)}
            >
              <b>{String(index + 1).padStart(2, '0')}</b>
              <span>{study.motif}</span>
              {solved ? <CheckIcon size={13} aria-hidden="true" /> : null}
            </button>
          );
        })}
      </nav>

      <div className="chess-puzzle-page__workspace">
        <section className="chess-board-panel" aria-labelledby="chess-study-title">
          <header className="chess-board-panel__header">
            <div>
              <span>
                {puzzle.difficulty} study · {String(puzzleIndex + 1).padStart(2, '0')} /{' '}
                {String(CHESS_PUZZLES.length).padStart(2, '0')}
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
                  onFocus={() => setFocusedSquare(square)}
                  onClick={() => selectSquare(square)}
                  onKeyDown={(event) => handleSquareKeyDown(event, square)}
                >
                  {showRank ? (
                    <span className="chess-board__rank" aria-hidden="true">
                      {rank}
                    </span>
                  ) : null}
                  {piece ? (
                    <span
                      className="chess-board__piece"
                      data-color={piece.color}
                      aria-hidden="true"
                    >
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

        <aside className="chess-puzzle-page__coach" aria-label="Puzzle coach">
          <section className="chess-puzzle-page__brief">
            <span>{puzzle.eyebrow}</span>
            <h2>{puzzle.objective}</h2>
            <p>{puzzle.motif}</p>
          </section>

          <section
            className="chess-puzzle-page__feedback"
            data-tone={feedback.tone}
            aria-live="polite"
          >
            {feedback.tone === 'complete' ? (
              <TrophyIcon size={18} aria-hidden="true" />
            ) : (
              <TargetIcon size={18} aria-hidden="true" />
            )}
            <p>{feedback.text}</p>
          </section>

          <section className="chess-puzzle-page__hint" aria-label="Progressive hint">
            <div>
              <LightbulbIcon size={17} aria-hidden="true" />
              <span>Progressive hint</span>
            </div>
            <p>{revealedHint ?? 'Keep the board clear. Ask what each forcing move changes.'}</p>
            <button
              tabIndex={isSolved ? -1 : 0}
              type="button"
              onClick={revealHint}
              disabled={isSolved}
            >
              {hintIndex >= puzzle.hints.length ? 'Reveal destination' : 'Reveal next hint'}
            </button>
          </section>

          <div className="chess-puzzle-page__controls">
            <button tabIndex={0} type="button" onClick={resetPuzzle} aria-label="Reset puzzle">
              <RotateCcwIcon size={15} /> Reset
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setChessPuzzleOrientation(nextOrientation(progress.orientation))}
              aria-label="Flip chessboard"
            >
              <FlipVertical2Icon size={15} /> Flip
            </button>
          </div>

          <div className="chess-puzzle-page__pager">
            <button
              tabIndex={0}
              type="button"
              onClick={() => navigatePuzzle(-1)}
              aria-label="Previous chess puzzle"
            >
              <ChevronLeftIcon size={17} /> Previous
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => navigatePuzzle(1)}
              aria-label="Next chess puzzle"
            >
              Next <ChevronRightIcon size={17} />
            </button>
          </div>
        </aside>
      </div>
      <p className="chess-puzzle-page__provenance">
        Original training positions created for LinearBits. The supplied third-party screenshots
        informed the request, not this deck's puzzle data, design, or copy.
      </p>
    </div>
  );
}
