import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizEmpty,
  VizInspector,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';
import { cn, vizText } from '@linear-anim/runtime';
import type { WindowInput } from '../max-subarray-sum-k';
import type { AlternativeSimulator } from '../imported/simulators/types';

type Phase = 'init' | 'alloc' | 'build' | 'seed' | 'query' | 'done';

interface PrefixState {
  values: number[];
  k: number;
  /** prefix[i] = sum of values[0..i-1]; null = not written yet. */
  prefix: (number | null)[];
  /** values index being folded into the prefix array. */
  index: number | null;
  /** Window end (exclusive) being queried: window = values[end-k .. end-1]. */
  end: number | null;
  windowSum: number | null;
  best: number | null;
  /** Exclusive end of the best window so far. */
  bestEnd: number | null;
  phase: Phase;
}

const signed = (v: number) => (v < 0 ? `(${v})` : `${v}`);

function record({ values, k }: WindowInput): Frame<PrefixState>[] {
  const n = values.length;
  const prefix: (number | null)[] = [];
  let best: number | null = null;
  let bestEnd: number | null = null;
  const { emit, frames } = createPrepRecorder<PrefixState>(() => ({
    values,
    k,
    prefix: prefix.slice(),
    index: null,
    end: null,
    windowSum: null,
    best,
    bestEnd,
    phase: 'init',
  }));

  if (k <= 0 || k > n) {
    emit(
      'INIT',
      `k=${k}`,
      `Guard: k = ${k} does not fit in ${n} value${n === 1 ? '' : 's'}, so there is no window at all.`,
    );
    emit(
      'DONE',
      'best 0',
      `No window of width ${k} exists, so return 0.`,
      { best: 0, phase: 'done' },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `k=${k}`,
    `Guard: k = ${k} fits inside ${n} values, so go on. This method stores every prefix sum first, then reads each window of width ${k} as the difference of two of them.`,
  );

  for (let i = 0; i <= n; i++) prefix.push(i === 0 ? 0 : null);
  emit(
    'ALLOC',
    `${n + 1} cells`,
    `Start the prefix array with prefix[0] = 0, the empty sum. It will hold n + 1 = ${n + 1} sums, prefix[i] = sum of the first i values: that is the extra O(n) memory.`,
    { prefix: prefix.slice(), phase: 'alloc' },
  );

  for (let index = 0; index < n; index++) {
    const before = prefix[index]!;
    prefix[index + 1] = before + values[index]!;
    emit(
      'PREFIX',
      `p[${index + 1}]=${prefix[index + 1]}`,
      `prefix[${index + 1}] = prefix[${index}] + values[${index}] = ${before} + ${signed(values[index]!)} = ${prefix[index + 1]}.`,
      { prefix: prefix.slice(), index, phase: 'build' },
    );
  }

  best = prefix[k]!;
  bestEnd = k;
  emit(
    'SEED',
    `best ${best}`,
    `best starts as prefix[${k}] = ${best}: the sum of the first window [0, ${k - 1}].`,
    { prefix: prefix.slice(), end: k, windowSum: best, best, bestEnd, phase: 'seed' },
  );

  for (let end = k + 1; end <= n; end++) {
    const windowSum = prefix[end]! - prefix[end - k]!;
    const read = `Window [${end - k}, ${end - 1}] = prefix[${end}] − prefix[${end - k}] = ${prefix[end]} − ${signed(prefix[end - k]!)} = ${windowSum}`;
    if (windowSum > best) {
      best = windowSum;
      bestEnd = end;
      emit('BEST', `best ${best}`, `${read}, above the old best. New best = ${best}.`, {
        prefix: prefix.slice(),
        end,
        windowSum,
        best,
        bestEnd,
        phase: 'query',
      });
    } else {
      emit('QUERY', `sum ${windowSum}`, `${read}, not above best ${best}, so best stays.`, {
        prefix: prefix.slice(),
        end,
        windowSum,
        best,
        bestEnd,
        phase: 'query',
      });
    }
  }

  emit(
    'DONE',
    `best ${best}`,
    `Every window was read with one subtraction. Return ${best}, the sum of window [${bestEnd - k}, ${bestEnd - 1}].`,
    { prefix: prefix.slice(), best, bestEnd, phase: 'done' },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<PrefixState>) {
  const s = frame.state;
  const done = s.phase === 'done';
  const windowRange: [number, number] | null = s.end !== null ? [s.end - s.k, s.end - 1] : null;
  const valuePointers: ArrayPointer[] =
    s.index !== null ? [{ i: s.index, label: 'index', tone: 'accent', place: 'below' }] : [];
  const valueTone = (i: number) => {
    if (done && s.bestEnd !== null && i >= s.bestEnd - s.k && i < s.bestEnd) return 'match';
    if (s.index === i) return 'mid';
    return '';
  };
  const prefixPointers: ArrayPointer[] = [];
  if (s.end !== null) {
    prefixPointers.push({ i: s.end, label: 'end', tone: 'accent', place: 'below' });
    if (s.phase !== 'seed') {
      prefixPointers.push({ i: s.end - s.k, label: 'end−k', tone: 'warn', place: 'below' });
    }
  }
  const prefixTone = (i: number) => {
    if (s.prefix[i] === null) return 'dead';
    if (s.phase === 'build' && s.index !== null) {
      if (i === s.index + 1) return 'match';
      if (i === s.index) return 'mid';
    }
    if (s.end !== null && (i === s.end || (s.phase !== 'seed' && i === s.end - s.k))) return 'mid';
    return '';
  };
  const filled = s.prefix.filter((v) => v !== null).length;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="prefix">
            <RailStat k="cells" v={s.prefix.length ? `${filled}/${s.prefix.length}` : '—'} />
            <RailStat k="window" v={s.windowSum ?? '—'} tone="accent" />
            <RailStat k="best" v={s.best ?? '—'} tone={done ? 'good' : undefined} />
          </RailGroup>
          {done && <RailResult label="answer" value={s.best ?? 0} tone="good" />}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>values</div>
      <ArrayRow
        values={s.values}
        windowRange={windowRange}
        cellTone={valueTone}
        pointers={valuePointers}
      />
      {s.prefix.length > 0 && (
        <>
          <div className={cn(vizText.sm, 'text-ink3')}>prefix (sum of the first i values)</div>
          <ArrayRow
            values={s.prefix.map((v) => (v === null ? '·' : v))}
            cellTone={prefixTone}
            pointers={prefixPointers}
          />
        </>
      )}
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PrefixState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="prefix" v={s.prefix.map((v) => (v === null ? '·' : v)).join(', ') || '—'} />
      <VizStatRow k="window" v={s.end !== null ? `[${s.end - s.k}, ${s.end - 1}]` : '—'} />
      <VizStatRow k="window sum" v={s.windowSum ?? '—'} />
      <VizStatRow k="best" v={s.best ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'max-subarray-sum-k';
export const approachId = 'prefix-sum-window-query';

export const simulator: AlternativeSimulator = {
  time: 'O(n)',
  space: 'O(n)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const best = (frames[frames.length - 1]?.state as PrefixState | undefined)?.best ?? 0;
    return { ok: true, label: `best ${best}` };
  },
};
