import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';

interface StrPermInput {
  s: string;
}

interface StrPermState {
  chars: string[];
  low: number;
  high: number;
  swap: [number, number] | null;
  results: string[];
  done: boolean;
}

function record({ s }: StrPermInput): Frame<StrPermState>[] {
  const chars = s.split('');
  const results: string[] = [];

  const { emit, frames } = createRecorder<StrPermState>(() => ({
    chars: chars.slice(),
    results: results.slice(),
    swap: null,
    low: 0,
    high: 0,
    done: false,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Swap-backtracking on "${s}" with low = 0 and high = ${chars.length - 1}: for position low, swap each chars[i] with low ≤ i ≤ high into place, recurse on low + 1, then swap back. A string is recorded when low == high.`,
    { swap: null, low: 0, high: chars.length - 1 },
  );

  const bt = (low: number, high: number) => {
    if (low === high) {
      const perm = chars.join('');
      results.push(perm);
      emit(
        'RECORD',
        perm,
        `low == high — record permutation "${perm}" (${results.length} total).`,
        { swap: null, low: low, high: high },
        'good',
      );
      return;
    }
    for (let i = low; i <= high; i++) {
      [chars[low]!, chars[i]!] = [chars[i]!, chars[low]!];
      emit(
        'SWAP',
        `swap ${low}↔${i}`,
        i === low
          ? `i = ${low}: keep '${chars[low]}' at position ${low} (a swap with itself) → "${chars.join('')}"; recurse on low = ${low + 1}.`
          : `Swap chars[${low}] and chars[${i}] to try '${chars[low]}' at position ${low} → "${chars.join('')}"; recurse on low = ${low + 1}.`,
        { swap: [low, i], low: low, high: high },
      );
      bt(low + 1, high);
      [chars[low]!, chars[i]!] = [chars[i]!, chars[low]!];
      const next =
        i < high
          ? `before trying the next candidate at position ${low}`
          : `— position ${low} has no candidates left, so return`;
      emit(
        'UNDO',
        `undo ${low}↔${i}`,
        `Swap back → "${chars.join('')}", restoring the slice ${next}.`,
        { swap: [low, i], low: low, high: high },
      );
    }
  };

  bt(0, chars.length - 1);
  const n = results.length;
  emit(
    'DONE',
    `${n} perm${n === 1 ? '' : 's'}`,
    `All ${n} permutation${n === 1 ? '' : 's'} of "${s}" collected.`,
    { swap: null, low: 0, high: chars.length - 1, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<StrPermState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.swap) {
    pointers.push({ i: s.swap[0], label: 'low', tone: 'warn', place: 'above' });
    if (s.swap[1] !== s.swap[0]) {
      pointers.push({ i: s.swap[1], label: 'i', tone: 'accent', place: 'below' });
    }
  }
  // Fixed prefix [0, low) is committed; the free window low..high is tinted.
  const tone = (i: number) => {
    if (s.done) return '';
    if (s.swap && (s.swap[0] === i || s.swap[1] === i)) return 'mid';
    if (i < s.low) return 'match';
    return '';
  };
  const rail = (
    <>
      <RailGroup label="window">
        <RailStat k="low" v={s.low} />
        <RailStat k="high" v={s.high} />
      </RailGroup>
      <RailStack label="results" items={s.results} />
      {s.done && <RailResult label="found" value={s.results.length} tone="good" />}
    </>
  );
  return (
    <VizStage rail={rail}>
      <ArrayRow
        values={s.chars}
        cellTone={tone}
        pointers={pointers}
        windowRange={!s.done && s.low <= s.high ? [s.low, s.high] : null}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<StrPermState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="string" v={s.chars.join('')} />
      <VizStatRow k="low" v={s.low} />
      <VizStatRow k="high" v={s.high} />
      <VizStatRow k="found" v={s.results.length} />
    </VizInspector>
  );
}

export const manifestId = 'imp-43-permutations';
export const title = 'Permutations (string)';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'abc', label: 's="abc"', value: { s: 'abc' } },
    { id: 'ab', label: 's="ab"', value: { s: 'ab' } },
    {
      id: 'single',
      label: 's="z"',
      value: { s: 'z' },
      hint: '1 permutation: "z". low == high already holds at the first call, so the string is recorded before any swap.',
    },
  ] satisfies SampleInput<StrPermInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const st = frames[frames.length - 1]?.state as StrPermState | undefined;
    const n = st ? st.results.length : 0;
    return { ok: true, label: `${n} perm${n === 1 ? '' : 's'}` };
  },
};
