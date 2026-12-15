import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { GridBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface MeetInput {
  grid: number[][];
}

type Axis = 'rows' | 'cols';

interface MeetState {
  grid: number[][];
  rows: number; // grid height
  cols: number; // grid width
  people: [number, number][]; // (r,c) of every 1-cell
  axis: Axis | null; // which 1-D sweep is running
  sorted: number[]; // the sorted coords for the current axis
  lo: number | null; // two-pointer low index into `sorted`
  hi: number | null; // two-pointer high index into `sorted`
  loCoord: number | null; // sorted[lo]! (the coordinate value at lo)
  hiCoord: number | null; // sorted[hi]! (the coordinate value at hi)
  pairCost: number | null; // a[hi] - a[lo] added this step
  rowDist: number; // running distance accumulated on the row axis
  colDist: number; // running distance accumulated on the col axis
  median: number | null; // median coord on the current axis (meeting line)
  meet: [number, number] | null; // (median row, median column) once both axes are done
  done: boolean;
}

// Faithful re-implementation of minDist1D from the Go solution, but emitting a
// frame at each two-pointer step so the sweep can be animated.
function record({ grid }: MeetInput): Frame<MeetState>[] {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;

  // Collect every 1-cell, mirroring the row/col append loop in Go.
  const people: [number, number][] = [];
  const rowCoords: number[] = [];
  const colCoords: number[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r]![c] === 1) {
        people.push([r, c]);
        rowCoords.push(r);
        colCoords.push(c);
      }
    }
  }

  let rowDist = 0;
  let colDist = 0;

  const { emit, frames } = createPrepRecorder<MeetState>(() => ({
    grid,
    rows,
    cols,
    people,
    axis: null,
    sorted: [],
    lo: null,
    hi: null,
    loCoord: null,
    hiCoord: null,
    pairCost: null,
    rowDist,
    colDist,
    median: null,
    meet: null,
    done: false,
  }));

  emit(
    'INIT',
    `${people.length} people`,
    `Every 1-cell is a person who must walk (Manhattan steps) to one shared meeting cell. Manhattan distance splits cleanly: total cost = (cost along rows) + (cost along columns), so we solve each axis independently. There are ${people.length} people on this ${rows}×${cols} grid.`,
    {},
  );

  // Run minDist1D on one axis, emitting a frame per two-pointer contraction.
  const sweep = (axis: Axis, coords: number[]): number | null => {
    const a = coords.slice().sort((x, y) => x - y);
    const axisName = axis === 'rows' ? 'row' : 'column';
    const median = a.length ? a[Math.floor((a.length - 1) / 2)]! : null;

    emit(
      'SORT',
      `sort ${axisName}s`,
      `Project each person onto the ${axisName} axis and sort those coordinates: [${a.join(', ')}]. The cost-minimizing meeting line on a single axis is the median, and two pointers can total that cost without ever computing the median explicitly.`,
      { axis, sorted: a, median },
    );

    let lo = 0;
    let hi = a.length - 1;
    let dist = 0;
    while (lo < hi) {
      // Any meeting line between a[lo] and a[hi] costs this pair exactly a[hi] - a[lo].
      const pairCost = a[hi]! - a[lo]!;
      dist += pairCost;
      if (axis === 'rows') rowDist = dist;
      else colDist = dist;

      emit(
        'PINCH',
        `+${pairCost}`,
        `Pair the outermost ${axisName}s a[lo]=${a[lo]!} and a[hi]=${a[hi]!}. Wherever the meeting line sits between them, these two people walk ${a[hi]!} − ${a[lo]!} = ${pairCost} step${pairCost === 1 ? '' : 's'} in total along this axis, so add ${pairCost}. Running ${axisName} distance = ${dist}. Then move both pointers inward.`,
        { axis, sorted: a, lo, hi, loCoord: a[lo]!, hiCoord: a[hi]!, pairCost, median },
      );

      lo++;
      hi--;
    }

    const upper = a.length ? a[Math.floor(a.length / 2)]! : null;
    const where =
      median === null
        ? 'There is nobody to move on this axis.'
        : median === upper
          ? `Meeting at ${axisName} ${median}, the median, achieves this minimum.`
          : `Any ${axisName} from ${median} to ${upper} (between the two middle values) achieves this minimum.`;
    emit(
      'AXIS-DONE',
      `${axisName} = ${dist}`,
      `The two pointers met, so every pair on the ${axisName} axis is counted: total ${axisName} travel = ${dist}. ${where}`,
      { axis, sorted: a, median, [axis === 'rows' ? 'rowDist' : 'colDist']: dist },
      'good',
    );
    return median;
  };

  const medianRow = sweep('rows', rowCoords);
  const medianCol = sweep('cols', colCoords);

  const total = rowDist + colDist;
  emit(
    'DONE',
    `min = ${total}`,
    medianRow === null || medianCol === null
      ? `Nobody lives on this grid, so the total distance is 0.`
      : `Add the two axes: minimum total distance = rowDist (${rowDist}) + colDist (${colDist}) = ${total}. One best meeting point is (median row, median column) = (${medianRow}, ${medianCol}). Time O(m·n + P log P) for P people, space O(P).`,
    {
      done: true,
      median: null,
      meet: medianRow === null || medianCol === null ? null : [medianRow, medianCol],
    },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<MeetState>) {
  const s = frame.state;

  // Mark the two cells the active pointers correspond to (any person on that
  // row/col line), plus the median meeting line, plus all people.
  const onLo = (r: number, c: number) =>
    s.axis === 'rows' ? r === s.loCoord : s.axis === 'cols' ? c === s.loCoord : false;
  const onHi = (r: number, c: number) =>
    s.axis === 'rows' ? r === s.hiCoord : s.axis === 'cols' ? c === s.hiCoord : false;
  const onMedian = (r: number, c: number) =>
    s.median === null
      ? false
      : s.axis === 'rows'
        ? r === s.median
        : s.axis === 'cols'
          ? c === s.median
          : false;

  const isPerson = (r: number, c: number) => s.grid[r]![c] === 1;

  const tone = (r: number, c: number): string => {
    if (s.meet && r === s.meet[0] && c === s.meet[1]) return isPerson(r, c) ? 'path' : 'fill';
    if (onLo(r, c) || onHi(r, c)) return isPerson(r, c) ? 'path' : 'active';
    if (onMedian(r, c)) return 'fill';
    if (isPerson(r, c)) return 'land';
    return 'water';
  };

  const label = (r: number, c: number) => (s.grid[r]![c] === 1 ? '1' : '0');

  const total = s.rowDist + s.colDist;
  const axisLabel = s.axis === 'rows' ? 'row' : s.axis === 'cols' ? 'column' : null;

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.done ? (
          <>
            min total distance = <span className="font-mono text-good">{total}</span>
          </>
        ) : axisLabel ? (
          <>
            sweeping <span className="font-mono text-ink">{axisLabel}</span> axis
            {s.median !== null && (
              <>
                {' · median '}
                {axisLabel} = <span className="font-mono text-ink">{s.median}</span>
              </>
            )}
          </>
        ) : (
          <>1 = person, 0 = empty</>
        )}
      </div>
      <GridBoard grid={s.grid} cellTone={tone} label={label} active={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        rowDist = <span className="text-ink">{s.rowDist}</span> · colDist ={' '}
        <span className="text-ink">{s.colDist}</span>
        {s.sorted.length > 0 && !s.done && (
          <>
            {' · sorted ['}
            {s.sorted.map((v, i) => (
              <span key={i} className={cn(i === s.lo || i === s.hi ? 'text-accent' : 'text-ink3')}>
                {v}
                {i < s.sorted.length - 1 ? ',' : ''}
              </span>
            ))}
            {']'}
          </>
        )}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<MeetState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const total = s.rowDist + s.colDist;
  return (
    <VizInspector>
      <VizStatRow k="people (1-cells)" v={s.people.length} />
      <VizStatRow k="axis" v={s.axis ?? '—'} />
      <VizStatRow k="lo / hi" v={s.lo !== null && s.hi !== null ? `${s.lo} / ${s.hi}` : '—'} />
      <VizStatRow
        k="a[lo] / a[hi]"
        v={s.loCoord !== null && s.hiCoord !== null ? `${s.loCoord} / ${s.hiCoord}` : '—'}
      />
      <VizStatRow k="pair cost" v={s.pairCost ?? '—'} />
      <VizStatRow k="median" v={s.median ?? '—'} />
      <VizStatRow k="rowDist" v={s.rowDist} />
      <VizStatRow k="colDist" v={s.colDist} />
      <VizStatRow k="total" v={s.done ? total : '…'} />
    </VizInspector>
  );
}

// Compute the real answer (sum of the two 1-D median costs) for the verdict.
function solve(grid: number[][]): number {
  const rowCoords: number[] = [];
  const colCoords: number[] = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < (grid[r]?.length ?? 0); c++) {
      if (grid[r]![c] === 1) {
        rowCoords.push(r);
        colCoords.push(c);
      }
    }
  }
  const oneD = (coords: number[]): number => {
    const a = coords.slice().sort((x, y) => x - y);
    let lo = 0;
    let hi = a.length - 1;
    let dist = 0;
    while (lo < hi) {
      dist += a[hi]! - a[lo]!;
      lo++;
      hi--;
    }
    return dist;
  };
  return oneD(rowCoords) + oneD(colCoords);
}

export const manifestId = 'prep-matrices-min-distance-of-meeting-point';
export const title = 'Min distance of meeting point';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-matrices-min-distance-of-meeting-point');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'md1',
      label: '3×3, three people',
      value: {
        grid: [
          [1, 0, 0],
          [0, 0, 1],
          [0, 1, 0],
        ],
      },
    },
    {
      id: 'md2',
      label: '4×4, four people',
      value: {
        grid: [
          [1, 0, 0, 0],
          [0, 0, 0, 0],
          [0, 0, 0, 1],
          [1, 0, 1, 0],
        ],
      },
    },
    {
      id: 'md3',
      label: '3×6, one far home',
      hint: 'Expected 8: rows 0, 1, 2, 2 cost 3 and columns 0, 0, 0, 5 cost 5. The far home at column 5 pulls the mean column to 1.25, and meeting at column 1 costs 7 instead of 5, so a mean-based meeting point totals 10.',
      value: {
        grid: [
          [1, 0, 0, 0, 0, 0],
          [1, 0, 0, 0, 0, 0],
          [1, 0, 0, 0, 0, 1],
        ],
      },
    },
  ] satisfies SampleInput<MeetInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as MeetState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const total = solve(s.grid);
    return { ok: true, label: `min distance = ${total}` };
  },
};
