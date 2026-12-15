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
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface Point {
  x: number;
  y: number;
}

// Two axis-aligned rectangles, each given by a bottom-left (p1/q1) and a
// top-right (p2/q2) corner.
interface OverlapInput {
  p1: Point;
  p2: Point;
  q1: Point;
  q2: Point;
}

type Axis = 'x' | 'y';

interface OverlapState {
  // Span of each rectangle on each axis: [left, right].
  rxA: [number, number];
  rxB: [number, number];
  ryA: [number, number];
  ryB: [number, number];
  axis: Axis | null; // axis currently under inspection
  maxLeft: number | null; // max(lefts) on the active axis
  minRight: number | null; // min(rights) on the active axis
  xPass: boolean | null; // does the X projection intersect?
  yPass: boolean | null; // does the Y projection intersect?
  result: boolean | null; // final overlap verdict
  done: boolean;
}

// Inclusive timeline bounds for the ArrayRow track so both rectangles fit.
const TRACK_LO = 0;
const TRACK_HI = 10;

function record({ p1, p2, q1, q2 }: OverlapInput): Frame<OverlapState>[] {
  const rxA: [number, number] = [p1.x, p2.x];
  const rxB: [number, number] = [q1.x, q2.x];
  const ryA: [number, number] = [p1.y, p2.y];
  const ryB: [number, number] = [q1.y, q2.y];

  const base: OverlapState = {
    rxA,
    rxB,
    ryA,
    ryB,
    axis: null,
    maxLeft: null,
    minRight: null,
    xPass: null,
    yPass: null,
    result: null,
    done: false,
  };

  const { emit, frames } = createPrepRecorder<OverlapState>(() => ({
    ...base,
  }));

  emit(
    'INIT',
    'two rectangles',
    `Is Overlapped: two axis-aligned rectangles share positive area exactly when their X projections AND their Y projections overlap with positive length. Rectangle A spans X[${p1.x},${p2.x}] Y[${p1.y},${p2.y}]; rectangle B spans X[${q1.x},${q2.x}] Y[${q1.y},${q2.y}]. We test each axis separately.`,
    {},
  );

  // --- X axis ---
  const maxLeftX = Math.max(p1.x, q1.x);
  const minRightX = Math.min(p2.x, q2.x);
  emit(
    'AXIS_X',
    'project on X',
    `Project both rectangles onto the X axis. A covers [${p1.x},${p2.x}], B covers [${q1.x},${q2.x}]. The overlap test is min(rights) > max(lefts).`,
    { axis: 'x' },
  );
  emit(
    'EDGES_X',
    `max(${p1.x},${q1.x})=${maxLeftX}`,
    `Take the rightmost left edge: max(${p1.x}, ${q1.x}) = ${maxLeftX}. This is where any shared X range must start.`,
    { axis: 'x', maxLeft: maxLeftX },
  );
  emit(
    'EDGES_X',
    `min(${p2.x},${q2.x})=${minRightX}`,
    `Take the leftmost right edge: min(${p2.x}, ${q2.x}) = ${minRightX}. This is where any shared X range must end.`,
    { axis: 'x', maxLeft: maxLeftX, minRight: minRightX },
  );
  const xPass = minRightX > maxLeftX;
  emit(
    xPass ? 'X_OK' : 'X_FAIL',
    xPass ? `${minRightX} > ${maxLeftX}` : `${minRightX} ≤ ${maxLeftX}`,
    xPass
      ? `min(rights)=${minRightX} > max(lefts)=${maxLeftX}, so the X projections overlap on (${maxLeftX}, ${minRightX}). The X test passes — keep going to Y.`
      : `min(rights)=${minRightX} is not greater than max(lefts)=${maxLeftX}, so the X projections share no positive length. Without a shared X range the rectangles cannot share area — answer is false.`,
    { axis: 'x', maxLeft: maxLeftX, minRight: minRightX, xPass },
  );

  if (!xPass) {
    emit(
      'DONE',
      'no overlap',
      `The X projections share no positive length, so the rectangles are separated horizontally and the Y axis is never checked. isOverlapped = false. (Time O(1), Space O(1).)`,
      {
        axis: 'x',
        maxLeft: maxLeftX,
        minRight: minRightX,
        xPass: false,
        result: false,
        done: true,
      },
      'bad',
    );
    return frames;
  }

  // --- Y axis ---
  const maxLeftY = Math.max(p1.y, q1.y);
  const minRightY = Math.min(p2.y, q2.y);
  emit(
    'AXIS_Y',
    'project on Y',
    `X passed. Now project onto the Y axis. A covers [${p1.y},${p2.y}], B covers [${q1.y},${q2.y}]. Apply the same test: min(tops) > max(bottoms).`,
    { axis: 'y', xPass: true },
  );
  emit(
    'EDGES_Y',
    `max(${p1.y},${q1.y})=${maxLeftY}`,
    `Take the highest bottom edge: max(${p1.y}, ${q1.y}) = ${maxLeftY}. This is where any shared Y range must start.`,
    { axis: 'y', xPass: true, maxLeft: maxLeftY },
  );
  emit(
    'EDGES_Y',
    `min(${p2.y},${q2.y})=${minRightY}`,
    `Take the lowest top edge: min(${p2.y}, ${q2.y}) = ${minRightY}. This is where any shared Y range must end.`,
    { axis: 'y', xPass: true, maxLeft: maxLeftY, minRight: minRightY },
  );
  const yPass = minRightY > maxLeftY;
  emit(
    yPass ? 'Y_OK' : 'Y_FAIL',
    yPass ? `${minRightY} > ${maxLeftY}` : `${minRightY} ≤ ${maxLeftY}`,
    yPass
      ? `min(tops)=${minRightY} > max(bottoms)=${maxLeftY}, so the Y projections overlap on (${maxLeftY}, ${minRightY}). The Y test passes too.`
      : `min(tops)=${minRightY} is not greater than max(bottoms)=${maxLeftY}, so the Y projections share no positive length. The rectangles are separated vertically — answer is false.`,
    { axis: 'y', xPass: true, maxLeft: maxLeftY, minRight: minRightY, yPass },
  );

  const result = xPass && yPass;
  emit(
    'DONE',
    result ? 'overlap' : 'no overlap',
    result
      ? `Both axes intersect, so the rectangles share a region of positive area. isOverlapped = true. (Time O(1), Space O(1).)`
      : `The Y projections share no positive length, so despite overlapping in X the rectangles do not share area. isOverlapped = false. (Time O(1), Space O(1).)`,
    { axis: 'y', xPass: true, yPass, maxLeft: maxLeftY, minRight: minRightY, result, done: true },
    result ? 'good' : 'bad',
  );
  return frames;
}

function computeResult(frames: Frame<OverlapState>[]): boolean {
  const s = frames[frames.length - 1]?.state as OverlapState | undefined;
  return s?.result === true;
}

function View({ frame }: PluginViewProps<OverlapState>) {
  const s = frame.state;
  const axis = s.axis ?? 'x';
  const spanA = axis === 'x' ? s.rxA : s.ryA;
  const spanB = axis === 'x' ? s.rxB : s.ryB;

  // Build a fixed integer track and tint the cells each rectangle covers.
  const track: number[] = [];
  for (let v = TRACK_LO; v <= TRACK_HI; v++) track.push(v);

  const inSpan = (span: [number, number], v: number) => v >= span[0]! && v <= span[1]!;

  const tone = (i: number) => {
    const v = track[i]!;
    const inA = inSpan(spanA, v!);
    const inB = inSpan(spanB, v!);
    if (
      s.maxLeft !== null &&
      s.minRight !== null &&
      s.minRight > s.maxLeft &&
      v! > s.maxLeft &&
      v! < s.minRight
    )
      return 'found'; // the proven shared interval
    if (inA && inB) return 'match'; // both cover this point
    if (inA || inB) return 'in-window'; // exactly one rectangle
    return 'dead';
  };

  const pointers: ArrayPointer[] = [];
  if (s.maxLeft !== null) {
    const idx = s.maxLeft - TRACK_LO;
    if (idx >= 0 && idx < track.length)
      pointers.push({ i: idx, label: 'max(L)', tone: 'warn', place: 'above' });
  }
  if (s.minRight !== null) {
    const idx = s.minRight - TRACK_LO;
    if (idx >= 0 && idx < track.length)
      pointers.push({ i: idx, label: 'min(R)', tone: 'accent', place: 'below' });
  }

  const axisLabel = axis === 'x' ? 'X axis' : 'Y axis';

  const rail = (
    <>
      <RailGroup label={axisLabel}>
        <RailStat k="max(L)" v={s.maxLeft ?? '—'} tone="warn" />
        <RailStat k="min(R)" v={s.minRight ?? '—'} tone="accent" />
      </RailGroup>
      <RailGroup label="axes">
        <RailStat
          k="X"
          v={s.xPass === null ? '…' : s.xPass ? '✓' : '✗'}
          tone={s.xPass === null ? undefined : s.xPass ? 'good' : 'bad'}
        />
        <RailStat
          k="Y"
          v={s.yPass === null ? '…' : s.yPass ? '✓' : '✗'}
          tone={s.yPass === null ? undefined : s.yPass ? 'good' : 'bad'}
        />
      </RailGroup>
      {s.done && (
        <RailResult
          label="overlap"
          value={s.result ? 'true' : 'false'}
          tone={s.result ? 'good' : 'bad'}
        />
      )}
    </>
  );

  return (
    <VizStage rail={rail}>
      <ArrayRow values={track} cellTone={tone} pointers={pointers} windowRange={null} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<OverlapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="axis" v={s.axis ?? '—'} />
      <VizStatRow k="max(lefts)" v={s.maxLeft ?? '—'} />
      <VizStatRow k="min(rights)" v={s.minRight ?? '—'} />
      <VizStatRow
        k="min > max?"
        v={s.maxLeft === null || s.minRight === null ? '—' : s.minRight > s.maxLeft ? 'yes' : 'no'}
      />
      <VizStatRow k="X passed" v={s.xPass === null ? '…' : s.xPass ? 'yes' : 'no'} />
      <VizStatRow k="Y passed" v={s.yPass === null ? '…' : s.yPass ? 'yes' : 'no'} />
      <VizStatRow
        k="overlap"
        v={s.result === null ? (s.done ? 'false' : '…') : s.result ? 'true' : 'false'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-intervals-is-overlapped';
export const title = 'Is overlapped';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-intervals-is-overlapped');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'ov-yes',
      label: 'A[1..6]×[1..6] vs B[4..9]×[3..7] → overlap',
      value: {
        p1: { x: 1, y: 1 },
        p2: { x: 6, y: 6 },
        q1: { x: 4, y: 3 },
        q2: { x: 9, y: 7 },
      },
    },
    {
      id: 'ov-no',
      label: 'A[1..3]×[1..8] vs B[5..9]×[2..6] → no overlap',
      value: {
        p1: { x: 1, y: 1 },
        p2: { x: 3, y: 8 },
        q1: { x: 5, y: 2 },
        q2: { x: 9, y: 6 },
      },
    },
    {
      id: 'ov-y-touch',
      label: 'A[1..6]×[1..4] vs B[3..8]×[4..7] → no overlap (edges touch)',
      hint: 'No overlap → false: the X shadows share (3, 6), but the Y shadows [1,4] and [4,7] only touch at 4, and min(4, 7) = 4 is not > max(1, 4) = 4. A shared edge has zero area.',
      value: {
        p1: { x: 1, y: 1 },
        p2: { x: 6, y: 4 },
        q1: { x: 3, y: 4 },
        q2: { x: 8, y: 7 },
      },
    },
    {
      id: 'ov-cross',
      label: 'A[0..6]×[2..4] vs B[2..4]×[0..6] → overlap (a plus sign)',
      hint: 'Overlap → true: X gives min(6, 4) = 4 > max(0, 2) = 2 and Y gives min(4, 6) = 4 > max(2, 0) = 2, so the bars share the square (2..4)×(2..4) even though no corner of either lies inside the other.',
      value: {
        p1: { x: 0, y: 2 },
        p2: { x: 6, y: 4 },
        q1: { x: 2, y: 0 },
        q2: { x: 4, y: 6 },
      },
    },
  ] satisfies SampleInput<OverlapInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const ok = computeResult(frames);
    return { ok, label: ok ? 'overlap' : 'no overlap' };
  },
};
