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
  VizInspector,
  VizEmpty,
  VizStage,
  RailStack,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface PermInput {
  nums: number[];
}

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: 'active' | 'explored' | 'accepted' | 'rejected';
}

interface PermState {
  nums: number[];
  arr: number[]; // the shared array, in its current swap order
  depth: number; // slot being filled; arr[0..depth) is the fixed prefix
  pick: number | null; // index i swapped with slot `depth`
  results: number[][];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function record({ nums }: PermInput): Frame<PermState>[] {
  // Mirrors the reference: swap each candidate into slot d, recurse on d + 1, swap back.
  const arr = nums.slice();
  const results: number[][] = [];
  const trailPath: number[] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: 'slot 0 open', depth: 0, status: 'active' },
  ];
  // Settling a decision looks it up by id; a scan per settle made recording quadratic.
  const trailById = new Map<string, DecisionTrailNode>();
  for (const node of decisionTrail) {
    if (!trailById.has(node.id)) trailById.set(node.id, node);
  }
  const pushTrail = (node: DecisionTrailNode) => {
    decisionTrail.push(node);
    if (!trailById.has(node.id)) trailById.set(node.id, node);
  };
  const trailId = () => (trailPath.length ? `root/${trailPath.join('.')}` : 'root');
  const setTrailStatus = (id: string, status: DecisionTrailNode['status']) => {
    const item = trailById.get(id);
    if (item && item.status !== 'accepted' && item.status !== 'rejected') item.status = status;
  };

  const { emit, frames } = createRecorder<PermState>(() => ({
    nums: nums.slice(),
    arr: arr.slice(),
    depth: 0,
    results: results.map((r) => r.slice()),
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    pick: null,
    done: false,
  }));

  const fmt = (xs: number[]) => `[${xs.join(', ')}]`;
  const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
  const n = arr.length;
  const swap = (x: number, y: number) => {
    const t = arr[x]!;
    arr[x] = arr[y]!;
    arr[y] = t;
  };

  emit(
    'INIT',
    `${n}! perms`,
    `Generate every ordering of ${fmt(nums)} in place: for slot d, swap each a[i] with i ≥ d into slot d, recurse on slot d + 1, then swap back. a[0..d) is the fixed prefix and a[d..] holds exactly the values not yet placed, so no used[] array is needed. There are ${n}! = ${fact(n)} permutations.`,
    { depth: 0, pick: null },
  );

  const btPerm = (d: number) => {
    if (d === n) {
      results.push(arr.slice());
      setTrailStatus(trailId(), 'accepted');
      emit(
        'RECORD',
        `+${fmt(arr)}`,
        `d = ${n}: every slot is fixed — copy the row ${fmt(arr)} into the results (${results.length} so far).`,
        { depth: d, pick: null },
        'good',
      );
      return;
    }
    for (let i = d; i < n; i++) {
      const parentId = trailId();
      trailPath.push(i);
      const id = trailId();
      swap(d, i);
      setTrailStatus(parentId, 'explored');
      pushTrail({
        id,
        parentId,
        label: `slot ${d} = ${arr[d]}`,
        depth: trailPath.length,
        status: 'active',
      });
      const rest =
        d + 1 < n
          ? `recurse on slot ${d + 1} with tail ${fmt(arr.slice(d + 1))}`
          : `recurse on d = ${n}`;
      emit(
        'CHOOSE',
        `slot ${d} = ${arr[d]}`,
        i === d
          ? `Slot ${d}: i = ${d}, so ${arr[d]} stays put (swap with itself). a = ${fmt(arr)}; ${rest}.`
          : `Slot ${d}: swap a[${d}] and a[${i}], so ${arr[d]} moves into slot ${d}. a = ${fmt(arr)}; ${rest}.`,
        { depth: d, pick: i },
      );
      btPerm(d + 1);
      setTrailStatus(id, 'explored');
      swap(d, i);
      trailPath.pop();
      const next =
        i + 1 < n
          ? `try the next candidate for slot ${d}`
          : `slot ${d} has no candidates left, so return`;
      emit(
        'BACKTRACK',
        i === d ? `keep ${arr[d]}` : `swap back ${arr[i]}`,
        i === d
          ? `Back at slot ${d}: nothing moved for i = ${d}, so a = ${fmt(arr)} is already as this level received it; ${next}.`
          : `Swap a[${d}] and a[${i}] back: a = ${fmt(arr)}, exactly as this level received it; ${next}.`,
        { depth: d, pick: i },
      );
    }
  };

  btPerm(0);
  setTrailStatus('root', 'explored');
  emit(
    'DONE',
    `${results.length} perms`,
    `All orderings explored — ${results.length} permutations of ${fmt(nums)}.`,
    { depth: 0, pick: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<PermState>) {
  const s = frame.state;
  const n = s.arr.length;
  const pointers: ArrayPointer[] = [];
  if (!s.done && s.depth < n) {
    pointers.push({ i: s.depth, label: `slot ${s.depth}`, tone: 'warn', place: 'above' });
  }
  if (s.pick !== null && s.pick !== s.depth) {
    pointers.push({ i: s.pick, label: `i = ${s.pick}`, tone: 'accent', place: 'below' });
  }
  const tone = (i: number) => {
    if (s.done) return '';
    if (i < s.depth) return 'match';
    if (s.pick !== null && (i === s.depth || i === s.pick)) return 'mid';
    return '';
  };
  const tailFrom = s.pick !== null ? s.depth + 1 : s.depth;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="current">
            <RailStat k="a" v={`[${s.arr.join(', ')}]`} tone="accent" />
            <RailStat k="slot d" v={s.done ? '—' : s.depth} />
            <RailStat k="i" v={s.pick !== null ? s.pick : '—'} />
          </RailGroup>
          <RailStack label="results" items={s.results.map((r) => `[${r.join(', ')}]`)} />
          {s.done && <RailResult label="found" value={s.results.length} tone="good" />}
        </>
      }
    >
      <ArrayRow
        values={s.arr}
        cellTone={tone}
        pointers={pointers}
        windowRange={!s.done && tailFrom < n ? [tailFrom, n - 1] : null}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PermState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
  return (
    <VizInspector>
      <VizStatRow k="nums" v={`[${s.nums.join(', ')}]`} />
      <VizStatRow k="a (current order)" v={`[${s.arr.join(', ')}]`} />
      <VizStatRow k="fixed prefix" v={`[${s.arr.slice(0, s.depth).join(', ')}]`} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="target n!" v={fact(s.nums.length)} />
    </VizInspector>
  );
}

export const manifestId = 'imp-41-permutations';
export const title = 'Permutations';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: '123', label: 'nums=[1,2,3]', value: { nums: [1, 2, 3] } },
    { id: '12', label: 'nums=[1,2]', value: { nums: [1, 2] } },
    {
      id: 'zero-neg',
      label: 'nums=[0,-1,1]',
      value: { nums: [0, -1, 1] },
      hint: '6 orderings: [0,-1,1], [0,1,-1], [-1,0,1], [-1,1,0], [1,-1,0] and [1,0,-1]. Zero and negatives are ordinary values, so never mark a placed value by overwriting it with 0 or -1.',
    },
  ] satisfies SampleInput<PermInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PermState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} perms` };
  },
};
