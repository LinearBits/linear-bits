import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizEmpty, VizInspector } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../canvas';
import {
  ArrayCanvas,
  Cell,
  Cells,
  Hopper,
  Track,
} from '../imported/prepSimulators/problems/array-canvas';
import type { TwoSumInput } from '../two-sum-sorted';
import type { AlternativeSimulator } from '../imported/simulators/types';

type Phase = 'init' | 'pick' | 'probe' | 'check' | 'done';

interface SearchState {
  values: number[];
  target: number;
  left: number | null;
  complement: number | null;
  /** Half-open search range [low, high) after `left`. */
  low: number | null;
  high: number | null;
  middle: number | null;
  /** Binary-search probes so far, across every left index: the extra work. */
  probes: number;
  found: [number, number] | null;
  phase: Phase;
}

function record({ values, target }: TwoSumInput): Frame<SearchState>[] {
  const n = values.length;
  let probes = 0;
  const { emit, frames } = createPrepRecorder<SearchState>(() => ({
    values,
    target,
    left: null,
    complement: null,
    low: null,
    high: null,
    middle: null,
    probes,
    found: null,
    phase: 'init',
  }));

  emit(
    'INIT',
    `t=${target}`,
    `Walk left over every index. For each value, binary search the sorted part after it for target − value. Up to ${n} searches of about log n probes each, no extra memory.`,
  );

  for (let left = 0; left < n; left++) {
    const value = values[left]!;
    const complement = target - value;
    let low = left + 1;
    let high = n;
    emit(
      'PICK',
      `need ${complement}`,
      low < high
        ? `left = ${left} (value ${value}): its partner must be ${target} − ${value} = ${complement}. Binary search indices [${low}, ${high}) for it.`
        : `left = ${left} (value ${value}) needs ${complement}, but no index comes after it, so the range [${low}, ${high}) is empty.`,
      { left, complement, low, high, probes, phase: 'pick' },
    );
    while (low < high) {
      const middle = low + Math.floor((high - low) / 2);
      const probe = values[middle]!;
      probes += 1;
      if (probe < complement) {
        low = middle + 1;
        emit(
          'GO_RIGHT',
          `low → ${low}`,
          `middle = ${middle}: ${probe} < ${complement}, so the partner can only be to its right. Set low = ${low}; range is now [${low}, ${high}).`,
          { left, complement, low, high, middle, probes, phase: 'probe' },
        );
      } else {
        high = middle;
        emit(
          'GO_LEFT',
          `high → ${high}`,
          `middle = ${middle}: ${probe} ≥ ${complement}, so the first value ≥ ${complement} is at ${middle} or before it. Set high = ${high}; range is now [${low}, ${high}).`,
          { left, complement, low, high, middle, probes, phase: 'probe' },
        );
      }
    }
    if (low < n && values[low] === complement) {
      emit(
        'FOUND',
        `[${left + 1}, ${low + 1}]`,
        `The search stops at low = ${low}, and ${values[low]} is the partner: ${value} + ${values[low]} = ${target}. Return the 1-based positions [${left + 1}, ${low + 1}] after ${probes} probe${probes === 1 ? '' : 's'}.`,
        { left, complement, low, high, middle: null, probes, found: [left, low], phase: 'done' },
        'good',
      );
      return frames;
    }
    emit(
      'NO_PARTNER',
      `no ${complement}`,
      low < n
        ? `The search stops at low = ${low}, but ${values[low]} ≠ ${complement}: no partner for left = ${left}. Move left on.`
        : `low = ${low} ran past the end, so nothing after left = ${left} equals ${complement}. Move left on.`,
      { left, complement, low, high, middle: null, probes, phase: 'check' },
    );
  }

  emit(
    'MISS',
    'no pair',
    `Every left index was searched (${probes} probe${probes === 1 ? '' : 's'} in all) and none found its complement, so no two numbers sum to ${target}: return no pair.`,
    { probes, phase: 'done' },
    'bad',
  );
  return frames;
}

const SEARCH_STEPS = [
  { id: 'fix', label: 'Fix left' },
  { id: 'search', label: 'Binary search' },
  { id: 'check', label: 'Check low' },
] as const;

function View({ frame }: PluginViewProps<SearchState>) {
  const s = frame.state;
  const done = s.phase === 'done';
  const step = done || s.phase === 'check' ? 2 : s.phase === 'probe' ? 1 : 0;
  const story = s.found
    ? `${s.values[s.found[0]]} + ${s.values[s.found[1]]} = ${s.target}`
    : done
      ? 'no pair'
      : s.left === null
        ? `target ${s.target}`
        : `${s.values[s.left]} needs ${s.complement}`;
  // A search that runs off the end stops at low = n, which has no cell to point at.
  const lowCell = s.low !== null && s.low < s.values.length ? s.low : null;
  const range = s.low !== null && s.high !== null && s.low < s.high ? `[${s.low}, ${s.high})` : '∅';
  return (
    <ArrayCanvas
      steps={SEARCH_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'target', v: String(s.target) },
        { k: 'need', v: s.complement === null ? '—' : String(s.complement) },
        { k: 'range', v: s.left === null || done ? '—' : range },
        { k: 'probes', v: String(s.probes) },
        {
          k: 'answer',
          v: s.found ? `[${s.found[0] + 1}, ${s.found[1] + 1}]` : done ? 'none' : '…',
          ...(s.found ? { tone: 'yes' as const } : done ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <Track n={s.values.length}>
        <Cells n={s.values.length}>
          {s.values.map((value, index) => {
            const pair = s.found && (index === s.found[0] || index === s.found[1]);
            const inRange =
              !done && s.low !== null && s.high !== null && index >= s.low && index < s.high;
            const tone = pair
              ? 'is-good'
              : done
                ? ''
                : index === s.left
                  ? 'is-now'
                  : index === s.middle
                    ? 'is-bad'
                    : s.phase === 'check' && index === s.low
                      ? 'is-bad'
                      : inRange
                        ? 'is-window'
                        : s.left !== null && index < s.left
                          ? 'is-dim'
                          : '';
            return <Cell key={index} i={index} value={value} tone={tone} />;
          })}
        </Cells>
        <Hopper at={s.left} label="left" side="left" />
        <Hopper
          at={s.phase === 'probe' ? s.middle : s.phase === 'check' || s.found ? lowCell : null}
          label={s.phase === 'probe' ? 'mid' : 'low'}
          tone={s.found ? 'good' : 'bad'}
          side="right"
        />
      </Track>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SearchState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="left" v={s.left ?? '—'} />
      <VizStatRow k="complement" v={s.complement ?? '—'} />
      <VizStatRow k="low / high" v={s.low === null ? '—' : `${s.low} / ${s.high}`} />
      <VizStatRow k="middle" v={s.middle ?? '—'} />
      <VizStatRow k="probes" v={s.probes} />
      <VizStatRow
        k="result"
        v={s.found ? `[${s.found[0] + 1}, ${s.found[1] + 1}]` : s.phase === 'done' ? 'none' : '…'}
      />
    </VizInspector>
  );
}

export const manifestId = 'two-sum-sorted';
export const approachId = 'per-index-complement-search';

export const simulator: AlternativeSimulator = {
  time: 'O(n log n)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const found = (frames[frames.length - 1]?.state as SearchState | undefined)?.found;
    return { ok: true, label: found ? `[${found[0] + 1}, ${found[1] + 1}]` : 'null' };
  },
};
