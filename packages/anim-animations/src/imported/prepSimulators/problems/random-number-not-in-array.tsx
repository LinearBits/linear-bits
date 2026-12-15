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
import { goSeededIntn } from './random-number';

interface RandInput {
  maxVal: number;
  blocked: number[];
  /** Seed for Go's math/rand; the animation replays the reference's exact draw. */
  seed: number;
}

interface RandState {
  maxVal: number;
  blocked: number[]; // original blocked list (for display)
  blockedSet: number[]; // unique blocked values inside [0, maxVal]
  available: number | null; // max+1 - |blockedSet|
  k0: number | null; // the drawn kth slot (fixed)
  v: number | null; // value being scanned in 0..max
  kLeft: number | null; // remaining free slots to skip
  answer: number | null; // returned value
  done: boolean;
}

function record({ maxVal, blocked, seed }: RandInput): Frame<RandState>[] {
  const blockedSet = new Set<number>(blocked.filter((x) => x >= 0 && x <= maxVal));
  const uniq = [...blockedSet].sort((a, b) => a - b);
  const ignored = [...new Set(blocked.filter((x) => x < 0 || x > maxVal))];
  const duplicates = blocked.length - ignored.length - blockedSet.size;
  const isBlocked = (x: number) => blockedSet.has(x);

  const { emit, frames } = createPrepRecorder<RandState>(() => ({
    maxVal,
    blocked,
    blockedSet: uniq,
    available: null,
    k0: null,
    v: null,
    kLeft: null,
    answer: null,
    done: false,
  }));

  emit(
    'INIT',
    `max=${maxVal}`,
    `Random number not in array: pick a uniformly random value in [0, ${maxVal}] that is not blocked (blocked = [${blocked.join(', ')}]). Plan: count the free values, draw a random rank k among them with a generator seeded by ${seed}, then walk to the kth free value — no re-rolling against the blocked list.`,
    {},
  );

  const available = maxVal + 1 - blockedSet.size;
  const inRange = `${blockedSet.size} distinct blocked value${blockedSet.size === 1 ? ' falls' : 's fall'}`;
  const skipped = [
    duplicates > 0 ? ' (repeated blocked values count once)' : '',
    ignored.length > 0 ? `; ${ignored.join(', ')} lie outside the range and block nothing` : '',
  ].join('');
  const slots = `${available} free slot${available === 1 ? '' : 's'}`;
  const tail = available > 0 ? ', and one random rank among them is all we need' : '';
  emit(
    'COUNT',
    `available=${available}`,
    `There are ${maxVal + 1} values in 0..${maxVal}, and ${inRange} among them${skipped}. So available = ${maxVal} + 1 − ${blockedSet.size} = ${slots}${tail}.`,
    { available },
  );

  if (available <= 0) {
    emit(
      'EMPTY',
      'no free value',
      `available = ${available} ≤ 0 — every value in [0, ${maxVal}] is blocked, so there is nothing to return. Answer −1.`,
      { available, answer: -1, done: true },
      'bad',
    );
    return frames;
  }

  // The reference's exact draw: rand.New(rand.NewSource(seed)).Intn(available).
  const k0 = goSeededIntn(seed, available).value;
  emit(
    'DRAW',
    `k=${k0}`,
    `Seed Go's generator with ${seed} and draw k = rng.Intn(${available}) = ${k0}, a uniform rank in [0, ${available}). We now want the kth (0-indexed) free value — walk 0..${maxVal}, skip blocked ones, and count k down.`,
    { available, k0, kLeft: k0 },
  );

  let kLeft = k0;
  for (let v = 0; v <= maxVal; v++) {
    if (isBlocked(v)) {
      emit(
        'SKIP',
        `${v} blocked`,
        `Value ${v} is blocked, so it is not a free slot — skip it without touching k (still ${kLeft} to go).`,
        { available, k0, v, kLeft },
      );
      continue;
    }
    if (kLeft === 0) {
      emit(
        'HIT',
        `→ ${v}`,
        `Value ${v} is free and k has reached 0 — this is exactly the k-th free slot. Return ${v}.`,
        { available, k0, v, kLeft, answer: v, done: true },
        'good',
      );
      return frames;
    }
    emit(
      'STEP',
      `pass ${v}`,
      `Value ${v} is free but k = ${kLeft} > 0, so this is not yet our slot. Consume one free slot: k becomes ${kLeft - 1}.`,
      { available, k0, v, kLeft },
    );
    kLeft--;
  }

  // Unreachable for valid input; guard mirrors the Go `return -1`.
  emit(
    'DONE',
    'not found',
    `Walked past ${maxVal} without landing on the k-th free slot — should not happen for valid input. Answer −1.`,
    { available, k0, answer: -1, done: true },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<RandState>) {
  const s = frame.state;
  const values = Array.from({ length: s.maxVal + 1 }, (_, i) => i);
  const blockedSet = new Set(s.blockedSet);

  const pointers: ArrayPointer[] = [];
  if (s.v !== null && !s.done)
    pointers.push({ i: s.v, label: 'v', tone: 'accent', place: 'above' });
  if (s.answer !== null && s.answer >= 0)
    pointers.push({ i: s.answer, label: 'pick', tone: 'good', place: 'below' });

  const tone = (i: number) => {
    if (s.answer !== null && s.answer >= 0 && i === s.answer) return 'found';
    if (blockedSet.has(i)) return 'dead';
    if (s.v === i && !s.done) return 'match';
    return '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        range = <span className="font-mono text-ink">[0, {s.maxVal}]</span>
        {s.available !== null && (
          <>
            {' · '}available = <span className="font-mono text-ink">{s.available}</span>
          </>
        )}
        {s.k0 !== null && (
          <>
            {' · '}k = <span className="font-mono text-ink">{s.done ? s.k0 : s.kLeft}</span>
            <span className="text-ink3">{s.done ? '' : ` of ${s.k0}`}</span>
          </>
        )}
      </div>
      <ArrayRow values={values} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        blocked {'{'}
        {s.blockedSet.join(', ')}
        {'}'} — dead cells are skipped, not counted
      </div>
      {s.answer !== null && (
        <div
          className={cn('mt-1 font-mono', vizText.base, s.answer >= 0 ? 'text-good' : 'text-bad')}
        >
          → {s.answer}
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<RandState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="max" v={s.maxVal} />
      <VizStatRow k="blocked" v={`{${s.blockedSet.join(', ')}}`} />
      <VizStatRow k="available" v={s.available ?? '—'} />
      <VizStatRow k="k drawn" v={s.k0 ?? '—'} />
      <VizStatRow k="v (scan)" v={s.v ?? '—'} />
      <VizStatRow k="k left" v={s.kLeft ?? '—'} />
      <VizStatRow k="answer" v={s.answer !== null ? s.answer : s.done ? 'none' : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-math-random-number-not-in-array';
export const title = 'Random number not in array';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-math-random-number-not-in-array');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rn1',
      label: 'max=6, blocked=[1,3,5], seed=2',
      value: { maxVal: 6, blocked: [1, 3, 5], seed: 2 },
    },
    {
      id: 'rn2',
      label: 'max=4, blocked=[0,2], seed=3',
      value: { maxVal: 4, blocked: [0, 2], seed: 3 },
    },
    {
      id: 'rn3',
      label: 'max=3, blocked=[1,1,7,-2], seed=1',
      value: { maxVal: 3, blocked: [1, 1, 7, -2], seed: 1 },
      hint: '3 with Go’s math/rand: only 1 is really blocked, so 3 values are free (0, 2, 3) and Intn(3) = 2 picks 3. Counting the out-of-range 7 and -2 would leave available = 1, and the answer would always be 0.',
    },
    {
      id: 'rn4',
      label: 'max=1, blocked=[0,1], seed=5 (all blocked)',
      value: { maxVal: 1, blocked: [0, 1], seed: 5 },
      hint: '-1: every value in [0, 1] is blocked, so available = 0 and there is nothing to draw; a re-roll loop would spin forever.',
    },
  ] satisfies SampleInput<RandInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RandState | undefined;
    if (!s || s.answer === null) return { ok: false, label: 'no result' };
    if (s.answer < 0) return { ok: true, label: '-1 (no free value)' };
    return { ok: true, label: `${s.answer}` };
  },
};
