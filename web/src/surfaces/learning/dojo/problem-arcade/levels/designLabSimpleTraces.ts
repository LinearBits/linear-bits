import type { DesignLabStep } from './designLabLevels';

type StateLine = DesignLabStep['state'][number];

export function choose(
  steps: DesignLabStep[],
  call: string,
  prompt: string,
  state: readonly StateLine[],
  right: string,
  wrong: readonly string[],
  feedback: string,
  mistake: string,
): void {
  const options = [right, ...wrong];
  const turn = steps.length % options.length;
  const choices = [...options.slice(turn), ...options.slice(0, turn)];
  steps.push({
    call,
    prompt,
    state,
    choices,
    correct: choices.indexOf(right),
    feedback,
    mistake,
  });
}

const CAR_NAMES = ['big', 'medium', 'small'] as const;

export function parkingTrace(
  capacity: readonly [number, number, number],
  cars: readonly number[],
): {
  steps: DesignLabStep[];
  results: boolean[];
} {
  const remaining = [...capacity];
  const steps: DesignLabStep[] = [];
  const results: boolean[] = [];
  for (const [index, type] of cars.entries()) {
    if (!Number.isInteger(type) || type < 1 || type > 3) throw new Error(`bad car type ${type}`);
    const name = CAR_NAMES[type - 1]!;
    const available = remaining[type - 1]! > 0;
    const state = [
      {
        label: 'Free spaces',
        value: CAR_NAMES.map((label, at) => `${label} ${remaining[at]}`).join('  '),
      },
      { label: 'Arriving car', value: `type ${type} · ${name}` },
      { label: 'Gate rule', value: 'Only the matching type counter can decrease.' },
    ];
    choose(
      steps,
      `addCar(${type}) · call ${index + 1}`,
      `Can this ${name} car enter?`,
      state,
      available ? `Admit; decrement ${name}` : `Reject; ${name} is full`,
      available
        ? [`Reject despite an open ${name} space`, 'Admit using a different size space']
        : ['Admit using a different size space', `Admit; let ${name} fall below zero`],
      available
        ? `${name} had a space; its own counter drops to ${remaining[type - 1]! - 1}.`
        : `${name} has no space; the gate returns false and all counters stay put.`,
      'A car can use only its own type, and an empty counter cannot be decremented.',
    );
    if (available) remaining[type - 1] = remaining[type - 1]! - 1;
    results.push(available);
  }
  return { steps, results };
}

export interface TicTacToeMove {
  row: number;
  col: number;
  player: 1 | 2;
}

export function ticTacToeTrace(
  n: number,
  moves: readonly TicTacToeMove[],
): {
  steps: DesignLabStep[];
  results: number[];
} {
  const board = Array.from({ length: n }, () => Array.from({ length: n }, () => '·'));
  const rows = Array.from({ length: n }, () => 0);
  const cols = Array.from({ length: n }, () => 0);
  let main = 0;
  let anti = 0;
  const steps: DesignLabStep[] = [];
  const results: number[] = [];
  const state = (move: TicTacToeMove): StateLine[] => [
    { label: 'Board', value: board.map((row) => row.join(' ')).join(' / ') },
    {
      label: 'Signed counters',
      value: `rows [${rows}] · cols [${cols}] · diagonals ${main}, ${anti}`,
    },
    { label: 'Move', value: `player ${move.player} at (${move.row}, ${move.col})` },
  ];
  for (const move of moves) {
    const { row, col, player } = move;
    if (!board[row]?.[col] || board[row]![col] !== '·') throw new Error('bad tic-tac-toe move');
    const sign = player === 1 ? 1 : -1;
    const axes = [`row ${row}`, `column ${col}`];
    if (row === col) axes.push('main diagonal');
    if (row + col === n - 1) axes.push('anti-diagonal');
    choose(
      steps,
      `move(${row}, ${col}, ${player})`,
      'Which counters receive this move before checking for a winner?',
      state(move),
      axes.join(' + '),
      [`row ${row} only`, `column ${col} only`],
      `Player ${player} contributes ${sign > 0 ? '+1' : '−1'} to ${axes.join(', ')}.`,
      'Every move changes its row and column, plus each diagonal it touches.',
    );
    rows[row]! += sign;
    cols[col]! += sign;
    if (row === col) main += sign;
    if (row + col === n - 1) anti += sign;
    board[row]![col] = player === 1 ? 'X' : 'O';
    const winner = [rows[row], cols[col], main, anti].some((score) => score === sign * n)
      ? player
      : 0;
    choose(
      steps,
      `check winner after (${row}, ${col})`,
      `Did any affected counter reach ${sign * n}?`,
      state(move),
      winner === 0 ? 'No winner yet · return 0' : `Player ${winner} wins · return ${winner}`,
      winner === 0
        ? ['Declare player 1 the winner', 'Declare player 2 the winner']
        : ['Return 0 despite a complete line', `Declare player ${winner === 1 ? 2 : 1} the winner`],
      winner === 0
        ? 'No row, column, or diagonal has reached the winning signed total.'
        : `A line reached ${sign * n}; player ${winner} wins on this call.`,
      'A move returns a winner only when one updated line reaches its full signed length.',
    );
    results.push(winner);
  }
  return { steps, results };
}

export type SquareOp = { kind: 'add' | 'count'; point: readonly [number, number] };

function squareKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function detectSquaresTrace(ops: readonly SquareOp[]): {
  steps: DesignLabStep[];
  results: number[];
} {
  const frequency = new Map<string, number>();
  const steps: DesignLabStep[] = [];
  const results: number[] = [];
  for (const op of ops) {
    const [x, y] = op.point;
    const state: StateLine[] = [
      {
        label: 'Point frequencies',
        value: [...frequency].map(([point, count]) => `(${point})×${count}`).join('  ') || 'none',
      },
      { label: 'Call', value: `${op.kind}(${x}, ${y})` },
      {
        label: 'Square rule',
        value: 'Equal nonzero x/y gaps; multiply the three stored corner frequencies.',
      },
    ];
    if (op.kind === 'add') {
      const key = squareKey(x, y);
      const next = (frequency.get(key) ?? 0) + 1;
      choose(
        steps,
        `add(${x}, ${y})`,
        'How does this point change the frequency map?',
        state,
        `Set (${x}, ${y}) frequency to ${next}`,
        [`Ignore this point`, `Keep (${x}, ${y}) frequency at ${next - 1}`],
        `Point (${x}, ${y}) now has multiplicity ${next}.`,
        'Keep every duplicate: one coordinate can contribute multiple square choices.',
      );
      frequency.set(key, next);
    } else {
      let total = 0;
      let diagonals = 0;
      for (const [key, diagonalCount] of frequency) {
        const [dx, dy] = key.split(',').map(Number);
        if (dx === x || Math.abs(dx! - x) !== Math.abs(dy! - y)) continue;
        diagonals += 1;
        total +=
          diagonalCount *
          (frequency.get(squareKey(dx!, y)) ?? 0) *
          (frequency.get(squareKey(x, dy!)) ?? 0);
      }
      choose(
        steps,
        `count(${x}, ${y})`,
        'How many axis-aligned square choices meet at this query corner?',
        state,
        String(total),
        [String(total + 1), String(total === 0 ? 2 : total - 1)],
        `${diagonals} eligible diagonal position${diagonals === 1 ? '' : 's'} contribute ${total} square choice${total === 1 ? '' : 's'} after corner frequencies multiply.`,
        'Only equal nonzero x/y gaps form diagonals; multiply all three stored corner counts.',
      );
      results.push(total);
    }
  }
  return { steps, results };
}
