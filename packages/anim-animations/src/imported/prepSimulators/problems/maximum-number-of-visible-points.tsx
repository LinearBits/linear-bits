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
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface VisibleInput {
  points: [number, number][];
  angle: number;
  location: [number, number];
}

interface VisibleState {
  angle: number;
  location: [number, number];
  same: number; // points sitting exactly on the location — always visible
  angles: number[]; // sorted polar angles (degrees), then duplicated +360
  i: number | null; // window left (inclusive)
  j: number | null; // window right (exclusive)
  best: number; // best window width seen (max points inside angle)
  bestRange: [number, number] | null; // [i, j-1] cells that produced best
  answer: number | null; // best + same once finished
  done: boolean;
}

// Faithful port of the Go solution: bucket points equal to the location as
// `same`, convert the rest to atan2 degrees, sort, duplicate the list shifted
// by 360 to handle wrap-around, then slide a window whose span stays <= angle
// (plus the same 1e-12 slack), with left edges on the original angles only.
function record({ points, angle, location }: VisibleInput): Frame<VisibleState>[] {
  let same = 0;
  const angles: number[] = [];
  for (const p of points) {
    if (p[0]! === location[0]! && p[1]! === location[1]!) {
      same++;
    } else {
      const a = (Math.atan2(p[1]! - location[1]!, p[0]! - location[0]!) * 180) / Math.PI;
      angles.push(a);
    }
  }
  angles.sort((x, y) => x - y);
  const base = angles.length;
  for (let k = 0; k < base; k++) angles.push(angles[k]! + 360);

  const round1 = (x: number) => Math.round(x * 10) / 10;
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

  const { emit, frames } = createPrepRecorder<VisibleState>(() => ({
    angle,
    location,
    same,
    angles,
    i: null,
    j: null,
    best: 0,
    bestRange: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `angle=${angle}, same=${same}`,
    `Maximum Number of Visible Points: standing at [${location[0]!}, ${location[1]!}] we can rotate a field of view ${angle}° wide. ${same === 0 ? 'No point stands on our location.' : `${same === 1 ? '1 point stands' : `${same} points stand`} on our location: always visible, so counted separately.`}${base > 0 ? ` The other ${plural(base, 'point')} become sorted polar angles: ${angles.slice(0, base).map(round1).join('°, ')}°.` : ''}`,
    { best: 0 },
  );

  if (base === 0) {
    emit(
      'DONE',
      `${same} visible`,
      `Every point stands on our location, so all ${same} are visible whatever the direction. Answer = ${same}.`,
      { answer: same, done: true },
      'good',
    );
    return frames;
  }

  emit(
    'DUP',
    'wrap +360',
    `To handle wrap-around, append a copy of each sorted angle shifted by +360°. Now any ${angle}° wedge maps to a contiguous slice of this doubled list. The left edge only visits the ${plural(base, 'original angle')}; the copies let a window run past 180° onto the next lap.`,
    { i: 0, j: 0 },
  );

  const limit = angle + 1e-12;
  let best = 0;
  let bestRange: [number, number] | null = null;
  let j = 0;

  for (let i = 0; i < base; i++) {
    // Grow j while the window span stays within the viewing angle (at most `base` cells).
    while (j < i + base && angles[j]! - angles[i]! <= limit) {
      emit(
        'GROW',
        `j→${j + 1}`,
        `Left edge at cell ${i} (${round1(angles[i]!)}°). Cell ${j} is ${round1(angles[j]!)}°; span ${round1(angles[j]! - angles[i]!)}° ≤ ${angle}°, so it fits — extend the window and advance j to ${j + 1}.`,
        { i, j: j + 1, best, bestRange },
      );
      j++;
    }
    const width = j - i;
    if (width > best) {
      best = width;
      bestRange = [i, j - 1];
      emit(
        'BEST',
        `best=${best}`,
        `Window [${i}, ${j - 1}] holds ${plural(width, 'point')} within ${angle}° — a new maximum. best = ${best}.`,
        { i, j, best, bestRange },
        'good',
      );
    } else {
      emit(
        'SHRINK',
        i + 1 < base ? `slide i→${i + 1}` : 'last left edge',
        `Window [${i}, ${j - 1}] holds ${plural(width, 'point')}, not better than best = ${best}. ${i + 1 < base ? `Slide the left edge forward to drop cell ${i}.` : 'That was the last original angle.'}`,
        { i, j, best, bestRange },
      );
    }
  }

  const answer = best + same;
  emit(
    'DONE',
    `${answer} visible`,
    `The best wedge holds ${plural(best, 'point')}; add the ${same} standing on our location: ${best} + ${same} = ${answer} visible.`,
    {
      i: bestRange ? bestRange[0]! : null,
      j: bestRange ? bestRange[1]! + 1 : null,
      best,
      bestRange,
      answer,
      done: true,
    },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<VisibleState>) {
  const s = frame.state;
  const round1 = (x: number) => Math.round(x * 10) / 10;
  const cells = s.angles.map((a) => `${round1(a)}°`);
  const pointers: ArrayPointer[] = [];
  if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
  if (s.j !== null) pointers.push({ i: s.j, label: 'j', tone: 'warn', place: 'above' });
  const win: [number, number] | null =
    s.done && s.bestRange
      ? s.bestRange
      : s.i !== null && s.j !== null && s.j > s.i
        ? [s.i, s.j - 1]
        : null;
  const tone = (idx: number) =>
    s.done && s.bestRange && idx >= s.bestRange[0]! && idx <= s.bestRange[1]! ? 'found' : '';
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        angle = <span className="font-mono text-ink">{s.angle}°</span>
        {' · '}same = <span className="font-mono text-ink">{s.same}</span>
        {' · '}best = <span className="font-mono text-ink">{s.best}</span>
      </div>
      {s.angles.length > 0 ? (
        <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={win} />
      ) : (
        <div className={cn('mt-1 font-mono text-ink3', vizText.sm)}>no angled points</div>
      )}
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        window width ={' '}
        <span className="text-ink">
          {s.i !== null && s.j !== null ? Math.max(0, s.j - s.i) : 0}
        </span>
      </div>
      {s.answer !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ {s.answer} visible</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<VisibleState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const width = s.i !== null && s.j !== null ? Math.max(0, s.j - s.i) : 0;
  return (
    <VizInspector>
      <VizStatRow k="angle" v={`${s.angle}°`} />
      <VizStatRow k="same (on point)" v={s.same} />
      <VizStatRow k="angles (n)" v={s.angles.length} />
      <VizStatRow k="i (left)" v={s.i ?? '—'} />
      <VizStatRow k="j (right)" v={s.j ?? '—'} />
      <VizStatRow k="window width" v={width} />
      <VizStatRow k="best" v={s.best} />
      <VizStatRow k="answer" v={s.answer !== null ? `${s.answer} visible` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-maximum-number-of-visible-points';
export const title = 'Maximum Number of Visible Points';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-maximum-number-of-visible-points');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'vp1',
      label: '[[2,1],[2,2],[3,3]] a=90 @ [1,1]',
      value: {
        points: [
          [2, 1],
          [2, 2],
          [3, 3],
        ],
        angle: 90,
        location: [1, 1],
      },
    },
    {
      id: 'vp2',
      label: '[[1,0],[2,1]] a=13 @ [1,1]',
      value: {
        points: [
          [1, 0],
          [2, 1],
        ],
        angle: 13,
        location: [1, 1],
      },
    },
    {
      id: 'vp3',
      label: '[[2,1],[0,2],[1,1],[0,1],[0,0]] a=90 @ [1,1]',
      value: {
        points: [
          [2, 1],
          [0, 2],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
        angle: 90,
        location: [1, 1],
      },
      hint: '4: (1,1) stands on the location and always counts; 135°, 180° and −135° fit one 90° wedge across the ±180° seam, because the copy of −135° is 225°, exactly 90° past 135°.',
    },
    {
      id: 'vp4',
      label: '[[2,1],[1,3]] a=45 @ [0,0]',
      value: {
        points: [
          [2, 1],
          [1, 3],
        ],
        angle: 45,
        location: [0, 0],
      },
      hint: '2: the directions 26.57° and 71.57° are exactly 45° apart (their slopes 1/2 and 3 give tan(difference) = 1), so both fit one wedge, one on each edge.',
    },
  ] satisfies SampleInput<VisibleInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as VisibleState | undefined;
    return s && s.answer !== null
      ? { ok: true, label: `${s.answer} visible` }
      : { ok: false, label: 'no result' };
  },
};
