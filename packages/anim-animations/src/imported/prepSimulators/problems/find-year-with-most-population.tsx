import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { diffMap, HashRow, MapShelf, type RowCell, type TileTone } from './hash-family-kit';

interface PopulationInput {
  years: [number, number][]; // [birth, death] intervals
}

interface PopulationState {
  intervals: [number, number][]; // the raw input intervals
  delta: [number, number][]; // sorted [year, delta] entries built so far
  yearKeys: number[]; // sorted unique years (axis the View renders)
  prefix: (number | null)[]; // running population after sweeping each year (null = not swept yet)
  i: number | null; // index into yearKeys currently being swept
  buildPair: number | null; // index into intervals currently being folded into delta
  pop: number; // running population at the current sweep step
  bestPop: number; // best population seen so far
  bestYear: number | null; // year that achieved bestPop
  phase: 'build' | 'sweep' | 'done';
}

function record({ years }: PopulationInput): Frame<PopulationState>[] {
  const delta = new Map<number, number>();

  // We keep yearKeys / prefix stable across frames so the axis does not jump.
  // They are computed once the delta map is fully built; before that the
  // sweep-only fields stay null/empty.
  const deltaEntries = (): [number, number][] => [...delta.entries()].sort((a, b) => a[0]! - b[0]!);

  const { emit, frames } = createPrepRecorder<PopulationState>(() => ({
    intervals: years,
    delta: deltaEntries(),
    yearKeys: [],
    prefix: [],
    i: null,
    buildPair: null,
    pop: 0,
    bestPop: 0,
    bestYear: null,
    phase: 'build',
  }));

  emit(
    'INIT',
    `${years.length} people`,
    `Find the year with the most people alive. Each person spans [birth, death]. Instead of touching every year of every life, we record only the changes: +1 the year someone is born, −1 the year after they die. Then a single sweep of the change points gives the running population.`,
    {},
  );

  // Build the delta map.
  for (let p = 0; p < years.length; p++) {
    const [birth, death] = years[p]!;
    delta.set(birth, (delta.get(birth) ?? 0) + 1);
    emit(
      'BIRTH',
      `+1 @${birth}`,
      `Person ${p} lives [${birth}, ${death}]. Mark a birth: delta[${birth}] += 1 — one more person is alive from year ${birth} onward.`,
      { buildPair: p, phase: 'build' },
    );
    delta.set(death + 1, (delta.get(death + 1) ?? 0) - 1);
    emit(
      'DEATH',
      `-1 @${death + 1}`,
      `They are alive through year ${death}, so the population drops the year after: delta[${death + 1}] −= 1. Using death+1 keeps the person counted in their final year.`,
      { buildPair: p, phase: 'build' },
    );
  }

  // Finalize the swept axis now that delta is complete.
  const finalDelta = deltaEntries();
  const yearKeys = finalDelta.map(([yr]) => yr);
  const prefix: (number | null)[] = yearKeys.map(() => null);

  emit(
    'SORT',
    `${yearKeys.length} change years`,
    `The delta map is complete. Collect its keys and sort them: [${yearKeys.join(', ')}]. These are the only years where the population can change, so we sweep them left to right with a prefix sum.`,
    { yearKeys, prefix: prefix.slice(), phase: 'sweep' },
  );

  // Sweep.
  let pop = 0;
  let bestPop = 0;
  let bestYear = 0;
  for (let i = 0; i < yearKeys.length; i++) {
    const yr = yearKeys[i]!;
    const d = finalDelta[i]![1];
    pop += d;
    prefix[i]! = pop;
    if (pop > bestPop) {
      const prevBest = bestPop;
      bestPop = pop;
      bestYear! = yr;
      emit(
        'PEAK',
        `${yr}: pop ${pop}`,
        `Add delta[${yr}] (=${d >= 0 ? '+' : ''}${d}) to the running population → ${pop}. That beats the previous best (${prevBest}), so the new peak year is ${yr} with ${pop} ${pop === 1 ? 'person' : 'people'} alive.`,
        { i, yearKeys, prefix: prefix.slice(), pop, bestPop, bestYear, phase: 'sweep' },
        'good',
      );
    } else {
      emit(
        'STEP',
        `${yr}: pop ${pop}`,
        `Add delta[${yr}] (=${d >= 0 ? '+' : ''}${d}) → running population ${pop}. This does not exceed the current best of ${bestPop} (year ${bestYear}), so the peak year is unchanged.`,
        { i, yearKeys, prefix: prefix.slice(), pop, bestPop, bestYear, phase: 'sweep' },
      );
    }
  }

  emit(
    'DONE',
    `year ${bestYear}`,
    `The sweep is finished. The maximum running population was ${bestPop}, first reached in year ${bestYear}. Return ${bestYear}.`,
    {
      // The sweep is over: only the peak marker stays on the axis.
      i: null,
      yearKeys,
      prefix: prefix.slice(),
      pop,
      bestPop,
      bestYear,
      phase: 'done',
    },
    'good',
  );

  return frames;
}

function deltaAt(s: PopulationState, yr: number): number {
  const hit = s.delta.find(([k]) => k === yr);
  return hit ? hit[1]! : 0;
}

const POPULATION_STEPS = [
  { id: 'build', label: 'Build delta' },
  { id: 'sort', label: 'Sort years' },
  { id: 'sweep', label: 'Sweep' },
  { id: 'answer', label: 'Answer' },
] as const;

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

function View({ frame, previousFrame }: PluginViewProps<PopulationState>) {
  const s = frame.state;
  const move = frame.move.type;
  const done = s.phase === 'done';
  const building = s.phase === 'build' || s.yearKeys.length === 0;
  const step = done ? 3 : move === 'SORT' ? 1 : s.phase === 'sweep' ? 2 : 0;
  const diff = diffMap(s.delta, previousFrame?.state.delta);
  const person = s.buildPair !== null ? s.intervals[s.buildPair] : undefined;
  // The year this build frame just wrote: a birth, or the year after a death.
  const touched = person ? (move === 'DEATH' ? person[1] + 1 : person[0]) : null;
  const year = s.i !== null ? s.yearKeys[s.i] : undefined;
  const bestIdx = s.bestYear === null ? -1 : s.yearKeys.indexOf(s.bestYear);
  const story = done
    ? `peak ${s.bestPop} in ${s.bestYear ?? '—'}`
    : move === 'SORT'
      ? `sweep ${s.yearKeys.length} change years`
      : year !== undefined
        ? move === 'PEAK'
          ? `${year}: pop ${s.pop} · new peak`
          : `${year}: pop ${s.pop} ≤ ${s.bestPop}`
        : touched !== null
          ? `delta[${touched}] ${move === 'DEATH' ? '−=' : '+='} 1 → ${signed(deltaAt(s, touched))}`
          : `${s.intervals.length} people → delta map`;
  const people: RowCell[] = s.intervals.map(([birth, death], p) => {
    const now = p === s.buildPair;
    return {
      value: `${birth}–${death}`,
      index: `p${p}`,
      tone: now ? 'now' : s.buildPair !== null && p < s.buildPair ? 'mem' : '',
      ...(now
        ? { sub: move === 'DEATH' ? `−1 @${death + 1}` : `+1 @${birth}`, subTone: 'now' as const }
        : {}),
    };
  });
  const years: RowCell[] = s.yearKeys.map((yr, j) => {
    const pop = s.prefix[j];
    const best = j === bestIdx;
    const now = j === s.i;
    return {
      value: signed(deltaAt(s, yr)),
      index: String(yr),
      tone: best ? 'good' : now ? 'now' : done ? 'dim' : '',
      ...(pop !== null && pop !== undefined
        ? {
            sub: `Σ${pop}`,
            subTone: best ? ('good' as const) : now ? ('now' as const) : ('mem' as const),
          }
        : {}),
    };
  });
  const tileTone = (yr: number): TileTone | undefined => {
    if (building) {
      if (yr !== touched) return undefined;
      return diff.added.has(yr) ? 'new' : diff.was.has(yr) ? 'bump' : undefined;
    }
    if (done) return yr === s.bestYear ? 'hit' : 'dim';
    return yr === year ? 'look' : undefined;
  };
  return (
    <ArrayCanvas
      className="hk-board"
      steps={POPULATION_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'people', v: String(s.intervals.length) },
        { k: 'pop', v: String(s.pop) },
        { k: 'best', v: s.bestYear !== null ? `${s.bestPop} @${s.bestYear}` : '—' },
        {
          k: 'year',
          v: done && s.bestYear !== null ? String(s.bestYear) : '…',
          ...(done ? { tone: s.bestYear !== null ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      {building ? (
        <HashRow cells={people} pointers={[{ at: s.buildPair, label: 'p' }]} />
      ) : (
        <HashRow
          cells={years}
          pointers={[
            { at: s.i, label: 'i', ...(move === 'PEAK' ? { tone: 'good' as const } : {}) },
          ]}
          spans={
            done && bestIdx >= 0
              ? [{ l: bestIdx, r: bestIdx, tone: 'good', label: `peak ${s.bestPop}` }]
              : []
          }
        />
      )}
      <MapShelf
        label="delta"
        kv="year → change"
        limit={8}
        tiles={s.delta.map(([yr, d]) => ({
          id: String(yr),
          k: yr,
          v: signed(d),
          tone: tileTone(yr),
          ...(building && diff.was.has(yr) ? { was: signed(diff.was.get(yr) as number) } : {}),
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PopulationState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curYear = s.i !== null && s.i < s.yearKeys.length ? s.yearKeys[s.i]! : null;
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="people" v={s.intervals.length} />
      <VizStatRow k="delta keys" v={s.delta.length} />
      <VizStatRow k="sweep year" v={curYear ?? '—'} />
      <VizStatRow
        k="delta[year]"
        v={
          curYear !== null ? `${deltaAt(s, curYear!) >= 0 ? '+' : ''}${deltaAt(s, curYear!)}` : '—'
        }
      />
      <VizStatRow k="pop (running)" v={s.pop} />
      <VizStatRow k="best pop" v={s.bestPop} />
      <VizStatRow k="best year" v={s.bestYear ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-hash-maps-find-year-with-most-population';
export const title = 'Find year with most population';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-hash-maps-find-year-with-most-population',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'pop1',
      label: '[[1993,1999],[2000,2010]]',
      value: {
        years: [
          [1993, 1999],
          [2000, 2010],
        ],
      },
    },
    {
      id: 'pop2',
      label: '[[1950,1961],[1960,1971],[1960,1971]]',
      value: {
        years: [
          [1950, 1961],
          [1960, 1971],
          [1960, 1971],
        ],
      },
    },
    {
      id: 'pop3',
      label: '[[1990,2000],[2000,2010]]',
      value: {
        years: [
          [1990, 2000],
          [2000, 2010],
        ],
      },
      hint: 'Person 0 is still alive in 2000, the year person 1 is born, so 2000 has 2 people alive. Subtracting in the death year instead of the year after would never see them overlap and return 1990.',
    },
  ] satisfies SampleInput<PopulationInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PopulationState | undefined;
    return s && s.bestYear !== null
      ? { ok: true, label: `year ${s.bestYear}` }
      : { ok: false, label: 'no data' };
  },
};
