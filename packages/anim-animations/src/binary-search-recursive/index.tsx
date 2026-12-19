/**
 * A SECOND animation for the `binary-search` problem — the recursive framing.
 * Shares the problem; adds a recursion-depth rail. Registered as a variant in
 * ../../problemVariants.json.
 */
import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { verdictLastFrameTone } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import { quiz } from './practice';
import {
  VizStatRow,
  VizEmpty,
  VizInspector,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

export interface BinInput {
  values: number[];
  target: number;
}

export interface BinState {
  values: number[];
  target: number;
  lo: number;
  hi: number;
  mid: number | null;
  found: number | null;
  dead: boolean[];
  done: boolean;
  depth: number;
}

function record({ values, target }: BinInput): Frame<BinState>[] {
  const frames: Frame<BinState>[] = [];
  const dead = new Array(values.length).fill(false);
  let found: number | null = null;

  const emit = (
    type: string,
    note: string,
    caption: string,
    lo: number,
    hi: number,
    mid: number | null,
    depth: number,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: { values, target, lo, hi, mid, found, dead: dead.slice(), done: tone != null, depth },
    });

  function rec(lo: number, hi: number, depth: number): number {
    if (lo > hi) {
      emit(
        'MISS',
        'absent',
        `Window [${lo}, ${hi}] is empty — ${target} is absent. Return -1.`,
        lo,
        hi,
        null,
        depth,
        'bad',
      );
      return -1;
    }
    const mid = (lo + hi) >> 1;
    const midVal = values[mid]!;
    emit(
      'CALL',
      `search(${lo}, ${hi})`,
      `Recurse on [${lo}, ${hi}] at depth ${depth}. Middle mid=${mid}, value ${midVal}.`,
      lo,
      hi,
      mid,
      depth,
    );
    if (midVal === target) {
      found = mid;
      emit(
        'FOUND',
        `found @${mid}`,
        `values[${mid}] = ${target}. Found at index ${mid} — recursion unwinds.`,
        lo,
        hi,
        mid,
        depth,
        'good',
      );
      return mid;
    }
    if (midVal < target) {
      for (let i = lo; i <= mid; i++) dead[i] = true;
      emit(
        'RIGHT',
        `→ search(${mid + 1}, ${hi})`,
        `${midVal} < ${target}: recurse into the right half [${mid + 1}, ${hi}].`,
        lo,
        hi,
        mid,
        depth,
      );
      return rec(mid + 1, hi, depth + 1);
    }
    for (let i = mid; i <= hi; i++) dead[i] = true;
    emit(
      'LEFT',
      `→ search(${lo}, ${mid - 1})`,
      `${midVal} > ${target}: recurse into the left half [${lo}, ${mid - 1}].`,
      lo,
      hi,
      mid,
      depth,
    );
    return rec(lo, mid - 1, depth + 1);
  }

  emit(
    'INIT',
    `search(0, ${values.length - 1})`,
    'Each call checks the middle, then recurses into the surviving half. An empty window returns -1.',
    0,
    values.length - 1,
    null,
    0,
  );
  rec(0, values.length - 1, 0);
  return frames;
}

function View({ frame }: PluginViewProps<BinState>) {
  const s = frame.state;
  const live = s.lo <= s.hi;
  const pointers: ArrayPointer[] = [];
  if (s.mid !== null) pointers.push({ i: s.mid, label: 'mid', tone: 'warn', place: 'above' });
  if (live) {
    pointers.push({ i: s.lo, label: 'low', tone: 'accent', place: 'below' });
    pointers.push({ i: s.hi, label: 'high', tone: 'bad', place: 'below' });
  }
  const tone = (i: number) => {
    if (s.found === i) return 'found';
    if (s.mid === i) return 'mid';
    if (s.dead[i]) return 'dead';
    return '';
  };
  const resultValue = s.found !== null ? `index ${s.found}` : s.done ? '-1 (absent)' : '…';
  const resultTone = s.found !== null ? 'good' : s.done ? 'bad' : 'accent';
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="recursion">
            <RailStat k="target" v={s.target} tone="accent" />
            <RailStat k="depth" v={s.depth} tone="warn" />
            <RailStat k="low" v={s.lo} />
            <RailStat k="high" v={s.hi} />
            <RailStat k="mid" v={s.mid ?? '—'} />
          </RailGroup>
          {s.done && <RailResult label="result" value={resultValue} tone={resultTone} />}
        </>
      }
    >
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<BinState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="target" v={s.target} />
      <VizStatRow k="recursion depth" v={s.depth} />
      <VizStatRow k="low" v={s.lo} />
      <VizStatRow k="high" v={s.hi} />
      <VizStatRow k="mid" v={s.mid ?? '—'} />
      <VizStatRow
        k="result"
        v={s.found !== null ? `index ${s.found}` : s.done ? '-1 (absent)' : '…searching'}
      />
    </VizInspector>
  );
}

const goSolution = `func search(nums []int, target int) int {
	var rec func(lo, hi int) int
	rec = func(lo, hi int) int {
		if lo > hi {
			return -1
		}
		mid := lo + (hi-lo)/2
		switch {
		case nums[mid] == target:
			return mid
		case nums[mid] < target:
			return rec(mid+1, hi)
		default:
			return rec(lo, mid-1)
		}
	}
	return rec(0, len(nums)-1)
}
`;

const inputs: SampleInput<BinInput>[] = [
  {
    id: 'hit',
    label: 'find 9 · present',
    value: { values: [1, 3, 4, 6, 8, 9, 11, 14, 17], target: 9 },
  },
  {
    id: 'miss',
    label: 'find 7 · absent',
    value: { values: [1, 3, 4, 6, 8, 9, 11, 14, 17], target: 7 },
  },
  {
    id: 'first',
    label: 'find 2 · edge',
    value: { values: [2, 5, 8, 12, 16, 23, 38, 56, 72, 91], target: 2 },
  },
  {
    id: 'above',
    label: 'find 20 · above every value',
    value: { values: [1, 3, 4, 6, 8, 9, 11, 14, 17], target: 20 },
    hint: 'Expected -1: 20 is larger than every value, so every frame recurses right until search(9, 8) finds an empty window.',
  },
];

const verdict = verdictLastFrameTone('found', 'absent');

export const binarySearchRecursivePlugin = definePlugin<BinInput, BinState>({
  meta: {
    id: 'binary-search-recursive',
    title: 'Binary Search (Recursive)',
    difficulty: 'Easy',
    tags: ['array', 'binary-search', 'recursion'],
    summary:
      'Each call checks the middle, then recurses into the surviving half. An empty window returns -1.',
    timeComplexity: 'O(log n)',
    spaceComplexity: 'O(log n)',
  },
  inputs,
  quiz,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  editable: [
    { key: 'values', label: 'Sorted array', type: 'numberArray', min: 0, max: 99 },
    { key: 'target', label: 'Target', type: 'number', min: 0, max: 99 },
  ],
  inputBuilders: ['pad', 'arpeggiator', 'custom'],
});
