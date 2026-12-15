export type ChessColor = 'white' | 'black';
export type ChessPieceKind = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';

type ChessPiece = {
  color: ChessColor;
  kind: ChessPieceKind;
};

export type ChessBoard = Record<string, ChessPiece>;

type ChessMove = {
  uci: string;
  san: string;
};

type ChessPuzzleStep = {
  move: ChessMove;
  reply?: ChessMove;
};

export type ChessPuzzle = {
  id: string;
  title: string;
  eyebrow: string;
  motif: string;
  difficulty: 'Warm-up' | 'Pattern' | 'Challenge';
  fen: string;
  sideToMove: ChessColor;
  objective: string;
  hints: readonly string[];
  steps: readonly ChessPuzzleStep[];
  lesson: string;
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const FEN_PIECES: Record<string, ChessPiece> = {
  k: { color: 'black', kind: 'king' },
  q: { color: 'black', kind: 'queen' },
  r: { color: 'black', kind: 'rook' },
  b: { color: 'black', kind: 'bishop' },
  n: { color: 'black', kind: 'knight' },
  p: { color: 'black', kind: 'pawn' },
  K: { color: 'white', kind: 'king' },
  Q: { color: 'white', kind: 'queen' },
  R: { color: 'white', kind: 'rook' },
  B: { color: 'white', kind: 'bishop' },
  N: { color: 'white', kind: 'knight' },
  P: { color: 'white', kind: 'pawn' },
};

const PROMOTION_KINDS: Record<string, ChessPieceKind> = {
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
};

/**
 * A deliberately small authored deck. The supplied reference screenshots were
 * reviewed for product direction only; none of their positions, ordering, or
 * presentation is reproduced here.
 */
export const CHESS_PUZZLES: readonly ChessPuzzle[] = [
  {
    id: 'back-rank-bolt',
    title: 'Back-rank bolt',
    eyebrow: 'Force the last rank open',
    motif: 'Back-rank mate',
    difficulty: 'Warm-up',
    fen: '4r1k1/5ppp/8/8/8/8/6PP/4R1K1 w - - 0 1',
    sideToMove: 'white',
    objective: 'White to move · finish the game in one.',
    hints: [
      'Begin with checks. The black king has no air behind its pawns.',
      'The rook on e1 can remove the only blocker on the e-file.',
    ],
    steps: [{ move: { uci: 'e1e8', san: 'Rxe8#' } }],
    lesson: 'A sealed pawn shield turns a rook on the eighth rank into a finishing tool.',
  },
  {
    id: 'royal-fork',
    title: 'Royal fork',
    eyebrow: 'Check first, collect second',
    motif: 'Knight fork',
    difficulty: 'Pattern',
    fen: '6k1/3q1p1p/6p1/8/4N3/8/6PP/6K1 w - - 0 1',
    sideToMove: 'white',
    objective: 'White to move · force the king aside, then win the queen.',
    hints: [
      'A knight can attack the king and queen at the same time.',
      'Look at the knight jump that checks g8 and reaches d7 next.',
    ],
    steps: [
      { move: { uci: 'e4f6', san: 'Nf6+' }, reply: { uci: 'g8h8', san: 'Kh8' } },
      { move: { uci: 'f6d7', san: 'Nxd7' } },
    ],
    lesson: 'A forcing check buys the tempo a knight needs to fork a high-value target.',
  },
  {
    id: 'guarded-queen',
    title: 'Guarded queen',
    eyebrow: 'A defended square is a doorway',
    motif: 'Mate net',
    difficulty: 'Pattern',
    fen: '7k/7p/7Q/8/3B4/8/8/6K1 w - - 0 1',
    sideToMove: 'white',
    objective: 'White to move · place the queen where the bishop already watches.',
    hints: [
      'The bishop on d4 protects a critical square near the king.',
      'Move the queen beside the king; the bishop makes the capture impossible.',
    ],
    steps: [{ move: { uci: 'h6g7', san: 'Qg7#' } }],
    lesson: 'The queen delivers the check, but the bishop makes the mating square untouchable.',
  },
  {
    id: 'promotion-lane',
    title: 'Promotion lane',
    eyebrow: 'Every pawn is a future queen',
    motif: 'Promotion mate',
    difficulty: 'Warm-up',
    fen: '7k/5P2/6K1/8/8/8/8/8 w - - 0 1',
    sideToMove: 'white',
    objective: 'White to move · promote with tempo.',
    hints: [
      'The king covers the escape squares. Let the pawn do the rest.',
      'Promote on f8 to attack the king across the eighth rank.',
    ],
    steps: [{ move: { uci: 'f7f8q', san: 'f8=Q#' } }],
    lesson: 'In a king-and-pawn finish, promotion is strongest when it arrives with check.',
  },
  {
    id: 'three-piece-net',
    title: 'Three-piece net',
    eyebrow: 'Each piece closes one exit',
    motif: 'Coordinated mate',
    difficulty: 'Challenge',
    fen: '6k1/5ppp/3B4/6N1/2B5/8/8/4R1K1 w - - 0 1',
    sideToMove: 'white',
    objective: 'White to move · use the bishop check to steer the king into a rook finish.',
    hints: [
      'The knight protects f7; the bishop on d6 takes f8 away.',
      'First remove the f7 pawn with check. After the king steps aside, the e-file opens.',
    ],
    steps: [
      { move: { uci: 'c4f7', san: 'Bxf7+' }, reply: { uci: 'g8h8', san: 'Kh8' } },
      { move: { uci: 'e1e8', san: 'Re8#' } },
    ],
    lesson:
      'A mating net is collaboration: one piece checks, another denies flight, and the last one finishes.',
  },
] as const;

export const CHESS_PUZZLE_IDS = new Set(CHESS_PUZZLES.map(({ id }) => id));

export const PIECE_SYMBOLS: Record<ChessColor, Record<ChessPieceKind, string>> = {
  white: {
    king: '♔',
    queen: '♕',
    rook: '♖',
    bishop: '♗',
    knight: '♘',
    pawn: '♙',
  },
  black: {
    king: '♚',
    queen: '♛',
    rook: '♜',
    bishop: '♝',
    knight: '♞',
    pawn: '♟',
  },
};

function isChessSquare(value: string): boolean {
  return /^[a-h][1-8]$/.test(value);
}

export function chessSquares(orientation: ChessColor = 'white'): string[] {
  const ranks = orientation === 'white' ? RANKS : [...RANKS].reverse();
  const files = orientation === 'white' ? FILES : [...FILES].reverse();
  return ranks.flatMap((rank) => files.map((file) => `${file}${rank}`));
}

export function chessSquareParts(square: string): { file: string; rank: string } {
  if (!isChessSquare(square)) throw new Error(`Invalid chess square: ${square}`);
  return { file: square[0] ?? '', rank: square[1] ?? '' };
}

export function parseUciMove(uci: string): {
  from: string;
  to: string;
  promotion?: ChessPieceKind;
} {
  const value = uci.trim().toLowerCase();
  const from = value.slice(0, 2);
  const to = value.slice(2, 4);
  const promotion = value[4] ? PROMOTION_KINDS[value[4]] : undefined;
  if (!isChessSquare(from) || !isChessSquare(to) || (value.length > 4 && !promotion)) {
    throw new Error(`Invalid UCI move: ${uci}`);
  }
  return { from, to, ...(promotion ? { promotion } : {}) };
}

export function boardFromFen(fen: string): { board: ChessBoard; sideToMove: ChessColor } {
  const [placement, activeColor] = fen.trim().split(/\s+/);
  const ranks = placement?.split('/');
  if (ranks?.length !== 8 || (activeColor !== 'w' && activeColor !== 'b')) {
    throw new Error(`Invalid FEN: ${fen}`);
  }

  const board: ChessBoard = {};
  ranks.forEach((rank, rankIndex) => {
    let fileIndex = 0;
    for (const token of rank) {
      if (/^[1-8]$/.test(token)) {
        fileIndex += Number(token);
        continue;
      }
      const piece = FEN_PIECES[token];
      if (!piece || fileIndex > 7) throw new Error(`Invalid FEN placement: ${fen}`);
      board[`${FILES[fileIndex]}${8 - rankIndex}`] = { ...piece };
      fileIndex += 1;
    }
    if (fileIndex !== 8) throw new Error(`Invalid FEN rank width: ${fen}`);
  });

  return { board, sideToMove: activeColor === 'w' ? 'white' : 'black' };
}

export function applyChessMove(board: ChessBoard, uci: string): ChessBoard {
  const { from, to, promotion } = parseUciMove(uci);
  const piece = board[from];
  if (!piece) throw new Error(`Move starts on an empty square: ${uci}`);
  if (board[to]?.color === piece.color) throw new Error(`Move captures a friendly piece: ${uci}`);

  const next = { ...board };
  delete next[from];
  next[to] = promotion ? { color: piece.color, kind: promotion } : piece;
  return next;
}

export function getChessPuzzleById(id: string | null | undefined): ChessPuzzle {
  const firstPuzzle = CHESS_PUZZLES[0];
  if (!firstPuzzle) throw new Error('Chess puzzle deck is empty');
  return CHESS_PUZZLES.find((puzzle) => puzzle.id === id) ?? firstPuzzle;
}

export function validateChessPuzzleDeck(): void {
  const ids = new Set<string>();

  for (const puzzle of CHESS_PUZZLES) {
    if (ids.has(puzzle.id)) throw new Error(`Duplicate chess puzzle id: ${puzzle.id}`);
    ids.add(puzzle.id);

    const initial = boardFromFen(puzzle.fen);
    if (initial.sideToMove !== puzzle.sideToMove) {
      throw new Error(`Puzzle side-to-move does not match FEN: ${puzzle.id}`);
    }

    let board = initial.board;
    let color = puzzle.sideToMove;
    for (const step of puzzle.steps) {
      const { from } = parseUciMove(step.move.uci);
      if (board[from]?.color !== color) throw new Error(`Invalid puzzle move: ${puzzle.id}`);
      board = applyChessMove(board, step.move.uci);
      color = color === 'white' ? 'black' : 'white';
      if (step.reply) {
        const { from: replyFrom } = parseUciMove(step.reply.uci);
        if (board[replyFrom]?.color !== color)
          throw new Error(`Invalid puzzle reply: ${puzzle.id}`);
        board = applyChessMove(board, step.reply.uci);
        color = color === 'white' ? 'black' : 'white';
      }
    }
  }
}
