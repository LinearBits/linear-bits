import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
  vizText,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface RaceInput {
  target: number;
}

interface DistanceState {
  target: number;
  /** moves[d] = fewest instructions for distance d; -1 = not solved yet. */
  moves: number[];
  distance: number | null;
  accelerations: number | null;
  fullDistance: number | null;
  best: number | null;
  /** Smaller distance whose answer the current step reuses. */
  reuse: number | null;
  tries: number;
  done: boolean;
}

const EMPTY = -1;
const aText = (count: number) => `${count} A${count === 1 ? '' : "'s"}`;

function record({ target }: RaceInput): Frame<DistanceState>[] {
  const moves = new Array<number>(target + 1).fill(EMPTY);
  let distance: number | null = null;
  let accelerations: number | null = null;
  let fullDistance: number | null = null;
  let best: number | null = null;
  let reuse: number | null = null;
  let tries = 0;
  let done = false;
  const { emit, frames } = createRecorder<DistanceState>(() => ({
    target,
    moves: moves.slice(),
    distance,
    accelerations,
    fullDistance,
    best,
    reuse,
    tries,
    done,
  }));

  if (target === 0) {
    moves[0] = 0;
    emit('INIT', 'target=0', `The car already sits on target 0, so no instruction is needed.`, {});
    done = true;
    emit('DONE', '0 instructions', `Return 0.`, {}, 'good');
    return frames;
  }

  moves[0] = 0;
  emit(
    'INIT',
    `target=${target}`,
    `Distance DP: moves[d] = fewest instructions to cover distance d from speed +1. Make moves[0..${target}] and fill d = 1..${target}, each from smaller distances already solved.`,
    {},
  );

  for (let d = 1; d <= target; d++) {
    distance = d;
    best = null;
    reuse = null;
    let k = 1;
    while ((1 << k) - 1 < d) k++;
    accelerations = k;
    fullDistance = (1 << k) - 1;
    emit(
      'SPAN',
      `d=${d} k=${k}`,
      `distance ${d}: accelerations = ${k} is the fewest A's that get there, since fullDistance = 2^${k} − 1 = ${fullDistance} ≥ ${d}.`,
      {},
    );
    if (fullDistance === d) {
      moves[d] = k;
      emit(
        'EXACT',
        `moves[${d}]=${k}`,
        `fullDistance ${fullDistance} == ${d}: accelerating ${k}× stops right on it, so moves[${d}] = ${k}. Skip to the next distance.`,
        {},
      );
      continue;
    }
    const back = fullDistance - d;
    reuse = back;
    best = k + 1 + moves[back]!;
    emit(
      'OVER',
      `best=${best}`,
      `Overshoot: ${aText(k)} to ${fullDistance}, R, then cover ${fullDistance} − ${d} = ${back} back: best = ${k} + 1 + moves[${back}] = ${k} + 1 + ${moves[back]} = ${best}.`,
      {},
    );
    const forward = k - 1;
    const forwardDistance = (1 << forward) - 1;
    for (let r = 0; r < forward; r++) {
      const backward = (1 << r) - 1;
      const remaining = d - forwardDistance + backward;
      const candidate = forward + 1 + r + 1 + moves[remaining]!;
      reuse = remaining;
      tries += 1;
      const head = `Stop short: ${aText(forward)} to ${forwardDistance}, R, ${aText(r)} back to ${forwardDistance - backward}, R, then moves[${remaining}] = ${moves[remaining]}: ${forward} + 1 + ${r} + 1 + ${moves[remaining]} = ${candidate}`;
      if (candidate < best) {
        const was = best;
        best = candidate;
        emit('BACK', `cand ${candidate}`, `${head}, below best ${was}: new best = ${best}.`, {});
      } else {
        emit('BACK', `cand ${candidate}`, `${head}, not below best ${best}.`, {});
      }
    }
    moves[d] = best;
    reuse = null;
    emit(
      'STORE',
      `moves[${d}]=${best}`,
      `Every way to cover ${d} is priced, so moves[${d}] = best = ${best}.`,
      {},
    );
  }

  distance = target;
  accelerations = null;
  fullDistance = null;
  reuse = null;
  done = true;
  const answer = moves[target]!;
  emit(
    'DONE',
    `${answer} instructions`,
    `Return moves[${target}] = ${answer}: the fewest instructions to stop on ${target}, after solving all ${target} distances up to it.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DistanceState>) {
  const s = frame.state;
  const type = frame.move.type;
  const tone = (i: number) => {
    if (s.done && i === s.target) return 'match';
    if (i === s.distance && !s.done) return 'mid';
    if (i === s.reuse) return 'found';
    if (s.moves[i] === EMPTY) return 'dead';
    return '';
  };
  const pointers: ArrayPointer[] = [];
  if (s.distance !== null && !s.done)
    pointers.push({ i: s.distance, label: 'd', tone: 'accent', place: 'above' });
  if (s.reuse !== null && !s.done)
    pointers.push({ i: s.reuse, label: 'reuse', tone: 'good', place: 'below' });
  const rail = (
    <>
      <RailGroup label="distance">
        <RailStat k="d" v={s.distance ?? '—'} tone="accent" />
        <RailStat k="k" v={s.accelerations ?? '—'} />
        <RailStat k="best" v={s.best ?? '—'} />
        <RailStat k="tries" v={s.tries} />
      </RailGroup>
      <RailResult
        label="answer"
        value={s.done ? s.moves[s.target]! : '…'}
        tone={s.done ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className={cn('w-14 shrink-0 text-ink3', vizText.xs)}>moves</span>
          <ArrayRow
            values={s.moves.map((value) => (value === EMPTY ? '·' : value))}
            cellTone={tone}
            pointers={pointers}
          />
        </div>
        <span className={cn('text-ink3', vizText.xs)}>
          {s.done
            ? `moves[${s.target}] = ${s.moves[s.target]}`
            : s.distance === null
              ? `fill distances 1..${s.target}`
              : type === 'SPAN' || type === 'EXACT'
                ? `${s.accelerations ?? 0} A's reach ${s.fullDistance ?? 0}`
                : `distance ${s.distance}: best so far ${s.best ?? '—'}`}
        </span>
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DistanceState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="distance" v={s.distance ?? '—'} />
      <VizStatRow k="accelerations" v={s.accelerations ?? '—'} />
      <VizStatRow k="fullDistance" v={s.fullDistance ?? '—'} />
      <VizStatRow k="best" v={s.best ?? '—'} />
      <VizStatRow k="answer" v={s.done ? `${s.moves[s.target]} instructions` : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-80-race-car';
export const approachId = 'distance-decomposition-dp';

export const simulator: AlternativeSimulator = {
  time: 'O(T log T)',
  space: 'O(T)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DistanceState | undefined;
    return { ok: true, label: `${s ? s.moves[s.target] : 0} instructions` };
  },
};
