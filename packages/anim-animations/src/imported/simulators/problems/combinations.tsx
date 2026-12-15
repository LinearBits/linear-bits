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
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';

interface CombInput {
  n: number;
  k: number;
}

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: 'active' | 'explored' | 'accepted' | 'rejected';
}

interface CombState {
  n: number;
  k: number;
  cur: number[]; // chosen values (1..n)
  pick: number | null; // value currently under consideration
  results: number[][];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function record({ n, k }: CombInput): Frame<CombState>[] {
  const cur: number[] = [];
  const results: number[][] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: `choose ${k} from 1..${n}`, depth: 0, status: 'active' },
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
  const trailId = (values: number[]) => (values.length ? `root/${values.join('.')}` : 'root');
  const setTrailStatus = (id: string, status: DecisionTrailNode['status']) => {
    const item = trailById.get(id);
    if (item && item.status !== 'accepted' && item.status !== 'rejected') item.status = status;
  };

  const { emit, frames } = createRecorder<CombState>(() => ({
    n: n,
    k: k,
    cur: cur.slice(),
    results: results.map((r) => r.slice()),
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    pick: null,
    done: false,
  }));

  const fmt = (xs: number[]) => `[${xs.join(', ')}]`;

  emit(
    'INIT',
    `${n} choose ${k}`,
    'Pick numbers in increasing order from 1..n. Record a row when its length is k. A level stops when too few larger numbers remain.',
    { pick: null },
  );

  const backtrack = (start: number) => {
    if (cur.length === k) {
      results.push(cur.slice());
      setTrailStatus(trailId(cur), 'accepted');
      emit(
        'RECORD',
        `+${fmt(cur)}`,
        `cur has ${k} numbers — record the combination ${fmt(cur)} (${results.length} so far).`,
        { pick: null },
        'good',
      );
      return;
    }
    // Past `last`, too few larger numbers remain to reach length k.
    const last = n - (k - cur.length) + 1;
    for (let v = start; v <= last; v++) {
      const parentId = trailId(cur);
      cur.push(v);
      const id = trailId(cur);
      setTrailStatus(parentId, 'explored');
      pushTrail({ id, parentId, label: `pick ${v}`, depth: cur.length, status: 'active' });
      emit(
        'CHOOSE',
        `pick ${v}`,
        `Pick ${v} and recurse on values greater than ${v}. cur = ${fmt(cur)}.`,
        { pick: v },
      );
      backtrack(v + 1);
      setTrailStatus(id, 'explored');
      cur.pop();
      emit(
        'BACKTRACK',
        `undo ${v}`,
        v < last
          ? `Backtrack: remove ${v} so this level can try ${v + 1} next. cur = ${fmt(cur)}.`
          : `Backtrack: remove ${v} — it was this level's last useful value. cur = ${fmt(cur)}.`,
        { pick: v },
      );
    }
    if (last < n) {
      const need = k - cur.length - 1;
      emit(
        'PRUNE',
        `stop at ${last}`,
        start > last
          ? `No value can open this level: ${k} numbers cannot be chosen from 1..${n}.`
          : `Stop this level at ${last}: a pick of ${last + 1 < n ? `${last + 1} or more` : n} would leave ${
              need === 1 ? 'no larger number' : `fewer than ${need} larger numbers`
            } to finish a combination of ${k}.`,
        { pick: null },
      );
    }
  };

  backtrack(1);
  setTrailStatus('root', 'explored');
  emit(
    'DONE',
    `${results.length} combos`,
    `Search finished — ${results.length} combinations of ${k} from 1..${n}.`,
    { pick: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CombState>) {
  const s = frame.state;
  const values = Array.from({ length: s.n }, (_, i) => i + 1);
  const inCur = new Set(s.cur);
  const pointers: ArrayPointer[] = [];
  if (s.pick !== null)
    pointers.push({ i: s.pick - 1, label: 'pick', tone: 'warn', place: 'above' });
  const tone = (i: number) => {
    if (s.pick === i + 1) return 'mid';
    if (inCur.has(i + 1)) return 'match';
    return '';
  };
  const choose = (a: number, b: number) => {
    let r = 1;
    for (let i = 0; i < b; i++) r = (r * (a - i)) / (i + 1);
    return Math.round(r);
  };
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="path">
            <RailStat k="cur" v={s.cur.length ? `[${s.cur.join(', ')}]` : '[]'} tone="accent" />
            <RailStat k="pick" v={s.pick ?? '—'} />
          </RailGroup>
          <RailStack label="results" items={s.results.map((r) => `[${r.join(', ')}]`)} />
          {s.done && (
            <RailResult
              label="total"
              value={`${s.results.length} / ${choose(s.n, s.k)}`}
              tone="good"
            />
          )}
        </>
      }
    >
      <ArrayRow values={values} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CombState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const choose = (a: number, b: number) => {
    let r = 1;
    for (let i = 0; i < b; i++) r = (r * (a - i)) / (i + 1);
    return Math.round(r);
  };
  return (
    <VizInspector>
      <VizStatRow k="n / k" v={`${s.n} / ${s.k}`} />
      <VizStatRow k="current" v={`[${s.cur.join(', ')}]`} />
      <VizStatRow k="found" v={s.results.length} />
      <VizStatRow k="target C(n,k)" v={choose(s.n, s.k)} />
    </VizInspector>
  );
}

export const manifestId = 'imp-27-combinations';
export const title = 'Combinations';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: '4c2',
      label: 'n=4, k=2',
      value: { n: 4, k: 2 },
      hint: 'C(4,2) = 6 combinations: [1,2], [1,3], [1,4], [2,3], [2,4], [3,4] — any order is accepted.',
    },
    {
      id: '5c3',
      label: 'n=5, k=3',
      value: { n: 5, k: 3 },
      hint: 'C(5,3) = 10 combinations, from [1,2,3] to [3,4,5]; no combination starts with 4 or 5, so the root stops at 3.',
    },
    {
      id: '5c4',
      label: 'n=5, k=4',
      value: { n: 5, k: 4 },
      hint: 'C(5,4) = 5 combinations: [1,2,3,4], [1,2,3,5], [1,2,4,5], [1,3,4,5], [2,3,4,5]; each row must be its own copy of the path.',
    },
  ] satisfies SampleInput<CombInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CombState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} combos` };
  },
};
