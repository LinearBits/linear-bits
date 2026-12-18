import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface CinemaInput {
  n: number;
  reservedSeats: [number, number][];
}

// Candidate group windows over seats 2..9 (1-indexed). Each is 4 consecutive seats.
// left  = seats 2,3,4,5 -> bits 2..5
// mid   = seats 4,5,6,7 -> bits 4..7
// right = seats 6,7,8,9 -> bits 6..9
const LEFT_MASK = 0b0000111100;
const MID_MASK = 0b0011110000;
const RIGHT_MASK = 0b1111000000;
const LEFT_SEATS = [2, 3, 4, 5];
const RIGHT_SEATS = [6, 7, 8, 9];

interface CinemaState {
  n: number;
  row: number | null; // row currently inspected (null before/after loop)
  mask: number; // bitmask of reserved seats in the current row
  reservedInRow: number[]; // seat numbers reserved in current row (for highlight)
  left: boolean; // seats 2-5 all free
  mid: boolean; // seats 4-7 all free
  right: boolean; // seats 6-9 all free
  granted: number[]; // seat numbers of groups placed this row (for green highlight)
  res: number; // running answer
  processed: [number, number][]; // [row, delta] log of decisions so far
  done: boolean;
}

function record({ n, reservedSeats }: CinemaInput): Frame<CinemaState>[] {
  // Build one bitmask per row that has any reserved seat (mirrors the Go map).
  const rows = new Map<number, number>();
  for (const [r, seat] of reservedSeats) {
    rows.set(r, (rows.get(r) ?? 0) | (1 << seat));
  }
  const rowList = [...rows.entries()].sort((a, b) => a[0]! - b[0]!);

  let res = 2 * n;
  const processed: [number, number][] = [];

  const { emit, frames } = createPrepRecorder<CinemaState>(() => ({
    n,
    row: null,
    mask: 0,
    reservedInRow: [],
    left: false,
    mid: false,
    right: false,
    granted: [],
    res,
    processed: processed.map((p) => [p[0]!, p[1]!] as [number, number]),
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    'Start at 2 families per row. Seats 2-5 and 6-9 together keep 2. One open window among 2-5, 4-7, and 6-9 keeps 1. None keeps 0.',
    { res: 2 * n },
  );

  for (const [row, mask] of rowList) {
    const reservedInRow: number[] = [];
    for (let seat = 1; seat <= 10; seat++) {
      if (mask & (1 << seat)) reservedInRow.push(seat);
    }

    emit(
      'ROW',
      `row ${row}`,
      `Row ${row} has reserved seats { ${reservedInRow.join(', ')} }. Encode them as a bitmask, then test whether each 4-seat window is still fully open.`,
      { row, mask, reservedInRow },
    );

    const left = (mask & LEFT_MASK) === 0; // seats 2-5 free
    const mid = (mask & MID_MASK) === 0; // seats 4-7 free
    const right = (mask & RIGHT_MASK) === 0; // seats 6-9 free

    emit(
      'CHECK',
      `L=${left ? 1 : 0} M=${mid ? 1 : 0} R=${right ? 1 : 0}`,
      `Test the three windows against row ${row}: left seats 2-5 ${left ? 'free' : 'blocked'}, middle seats 4-7 ${mid ? 'free' : 'blocked'}, right seats 6-9 ${right ? 'free' : 'blocked'}.`,
      { row, mask, reservedInRow, left, mid, right },
    );

    if (left && right) {
      // Both non-overlapping windows fit -> 2 groups, already counted.
      processed.push([row, 0]);
      emit(
        'KEEP',
        `row ${row} keeps 2`,
        `Both the left (2-5) and right (6-9) windows are free and don't overlap, so 2 families still fit in row ${row}. No change — it was already counted as 2.`,
        {
          row,
          mask,
          reservedInRow,
          left,
          mid,
          right,
          granted: [...LEFT_SEATS, ...RIGHT_SEATS],
        },
        'good',
      );
    } else if (left || mid || right) {
      res -= 1;
      processed.push([row, -1]);
      const granted = left ? LEFT_SEATS : right ? RIGHT_SEATS : [4, 5, 6, 7];
      const free = [left && 'left 2-5', mid && 'middle 4-7', right && 'right 6-9'].filter(Boolean);
      const why =
        free.length === 1
          ? `Only one window survives in row ${row} (${free[0]})`
          : `Windows ${free.join(' and ')} are both free in row ${row}, but they share seats`;
      emit(
        'ONE',
        'res-1',
        `${why}. That fits a single family instead of two, so subtract 1 -> res = ${res}.`,
        { row, mask, reservedInRow, left, mid, right, granted },
      );
    } else {
      res -= 2;
      processed.push([row, -2]);
      emit(
        'NONE',
        'res-2',
        `Every window in row ${row} is blocked — no family fits. This row contributes 0 instead of 2, so subtract 2 -> res = ${res}.`,
        { row, mask, reservedInRow, left, mid, right, granted: [] },
        'bad',
      );
    }
  }

  emit(
    'DONE',
    `${res} families`,
    `All reserved rows handled (each in O(1) work). The remaining ${n - rowList.length} untouched rows still hold 2 families each. Final answer: ${res} families.`,
    { res, done: true },
    'good',
  );

  return frames;
}

const SEAT_COUNT = 10;

function View({ frame }: PluginViewProps<CinemaState>) {
  const s = frame.state;
  // 10 seats, 1-indexed on the board; index 0 of the array maps to seat 1.
  const values = Array.from({ length: SEAT_COUNT }, (_, k) => k + 1);
  const grantedSet = new Set(s.granted);
  const reservedSet = new Set(s.reservedInRow);

  const cellTone = (i: number): string => {
    const seat = i + 1;
    if (reservedSet.has(seat)) return 'dead';
    if (grantedSet.has(seat)) return 'found';
    // Highlight the candidate windows so the 2-5 / 4-7 / 6-9 shape is visible.
    if (seat >= 2 && seat <= 9 && s.row !== null) return 'in-window';
    return '';
  };

  const pointers: ArrayPointer[] = [];
  if (s.row !== null && s.reservedInRow.length > 0) {
    pointers.push({ i: s.reservedInRow[0]! - 1, label: 'X', tone: 'bad', place: 'above' });
  }

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        n = <span className="font-mono text-ink">{s.n}</span> rows · answer ={' '}
        <span className="font-mono text-ink">{s.res}</span>
        {s.row !== null && !s.done && (
          <>
            {' · '}row <span className="font-mono text-ink">{s.row}</span>
          </>
        )}
      </div>
      <ArrayRow
        values={values}
        cellTone={cellTone}
        pointers={pointers}
        windowRange={null}
        label={(i) => `s${i + 1}`}
      />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        windows: left 2-5 ={' '}
        <span className={s.left ? 'text-good' : 'text-bad'}>{s.left ? 'free' : 'blocked'}</span>
        {' · '}mid 4-7 ={' '}
        <span className={s.mid ? 'text-good' : 'text-bad'}>{s.mid ? 'free' : 'blocked'}</span>
        {' · '}right 6-9 ={' '}
        <span className={s.right ? 'text-good' : 'text-bad'}>{s.right ? 'free' : 'blocked'}</span>
      </div>
      {s.processed.length > 0 && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
          decisions: {s.processed.map(([r, d]) => `r${r}:${d > 0 ? '+' : ''}${d}`).join(', ')}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<CinemaState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const bits = s.row !== null ? s.mask.toString(2).padStart(11, '0') : '—';
  return (
    <VizInspector>
      <VizStatRow k="n (rows)" v={s.n} />
      <VizStatRow k="row" v={s.row ?? '—'} />
      <VizStatRow
        k="reserved"
        v={s.reservedInRow.length ? `{${s.reservedInRow.join(',')}}` : '—'}
      />
      <VizStatRow k="mask" v={bits} />
      <VizStatRow k="left 2-5" v={s.row !== null ? (s.left ? 'free' : 'blocked') : '—'} />
      <VizStatRow k="mid 4-7" v={s.row !== null ? (s.mid ? 'free' : 'blocked') : '—'} />
      <VizStatRow k="right 6-9" v={s.row !== null ? (s.right ? 'free' : 'blocked') : '—'} />
      <VizStatRow k="res" v={s.res} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-cinema-seat-allocation';
export const title = 'Cinema Seat Allocation';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'n = 3. Reserved seats: (1, 2), (1, 3), (1, 8), (2, 6), (3, 1), (3, 10). How many families sit?',
    choices: [
      { label: '4. Start at 6; row 1 and row 2 each lose one; row 3 keeps both', correct: true },
      { label: '6. Reserved seats never change the starting count' },
      { label: '2. Every reserved row seats nobody' },
      { label: '3. Row 3 loses a family because seats 1 and 10 are taken' },
    ],
    explain:
      'Row 1 keeps only 4-7. Row 2 keeps only 2-5. Seats 1 and 10 sit outside every window, so row 3 stays at 2.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'n = 3 starts at 6. Row 1 has seats 2, 3, and 8 reserved. What changes?',
    choices: [
      { label: 'Subtract 1. Windows 2-5 and 6-9 are blocked, and 4-7 is open', correct: true },
      { label: 'Subtract 2. Any reserved seat empties the row' },
      { label: 'Keep 2. The middle window alone seats two families' },
      { label: 'Skip row 1 and inspect row 2 first' },
    ],
    explain:
      'One surviving window seats one family. The row was counted as 2, so the running total falls to 5.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'A row has only seat 8 reserved. Windows 2-5 and 4-7 are both free. How many families does that row seat?',
    choices: [
      { label: '1. Those windows share seats 4 and 5, so they cannot both be used', correct: true },
      { label: '2. Each free window seats its own family' },
      { label: '0. A reserved seat blocks the whole row' },
      { label: '2. Seat 8 is outside 6-9' },
    ],
    explain:
      'Both outer windows are required for two families. Left and middle overlap, and the right window is blocked.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'n = 1000000000. Reserved seats are (1, 5) and (1000000000, 10). What is the answer?',
    choices: [
      { label: '1999999999. Subtract 1 for seat 5; seat 10 blocks nothing', correct: true },
      { label: '2000000000. Walk an array of every row and keep 2 each' },
      { label: '1999999998. Seat 5 blocks every window, and seat 10 closes 6-9' },
      { label: '2. Only the two reserved rows can hold families' },
    ],
    explain:
      'Only reserved rows are examined. Seat 5 leaves 6-9 open. Seat 10 is outside every window.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each reserved row is handled once, and untouched rows stay in the starting total. What is the cost?',
    choices: [
      { label: 'O(reservations) time and O(reserved rows) space', correct: true },
      { label: 'O(n) time — every row is visited, even when n is 1000000000' },
      { label: 'O(reservations) time and O(n) space — store a seat array for every row' },
      { label: 'O(1) time and O(1) space — the answer is always 2n' },
    ],
    explain:
      'The map holds only rows that contain a reservation. Each of those rows updates the count in constant work.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'csa1',
      label: 'n=3, reservedSeats=[[1,2],[1,3],[1,8],[2,6],[3,1],[3,10]]',
      value: {
        n: 3,
        reservedSeats: [
          [1, 2],
          [1, 3],
          [1, 8],
          [2, 6],
          [3, 1],
          [3, 10],
        ],
      },
    },
    {
      id: 'csa2',
      label: 'n=2, reservedSeats=[[2,1],[1,8],[2,6]]',
      value: {
        n: 2,
        reservedSeats: [
          [2, 1],
          [1, 8],
          [2, 6],
        ],
      },
    },
    {
      id: 'csa3',
      label: 'n=4, two dead rows',
      value: {
        n: 4,
        reservedSeats: [
          [4, 3],
          [1, 4],
          [4, 6],
          [1, 7],
        ],
      },
      hint: 'Expected 4: row 1 (seats 4, 7) and row 4 (seats 3, 6) block all three blocks and seat nobody, while the untouched rows 2 and 3 still seat 2 families each.',
    },
    {
      id: 'csa4',
      label: 'n=1000000000, 2 reserved',
      value: {
        n: 1000000000,
        reservedSeats: [
          [1, 5],
          [1000000000, 10],
        ],
      },
      hint: 'Expected 1999999999: 2 × 10⁹ families minus 1 for row 1, where seat 5 leaves only 6–9 free; seat 10 blocks nothing. Only the two reserved rows are examined — an array of 10⁹ rows would not fit in memory.',
    },
  ] satisfies SampleInput<CinemaInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CinemaState | undefined;
    const v = s ? s.res : 0;
    return { ok: true, label: `${v} families` };
  },
};
