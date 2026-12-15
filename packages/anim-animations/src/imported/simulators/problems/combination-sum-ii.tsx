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

interface CombSumInput {
  candidates: number[];
  target: number;
}

interface DecisionTrailNode {
  id: string;
  parentId: string | null;
  label: string;
  depth: number;
  status: 'active' | 'explored' | 'accepted' | 'rejected';
}

interface CombSumState {
  pool: number[]; // sorted candidates
  cur: number[]; // values chosen on the current path
  remaining: number; // target minus what is chosen
  pick: number | null; // pool index just chosen
  probe: { i: number; label: string } | null; // pool index skipped (twin) or stopping the level
  results: number[][];
  decisionTrail: DecisionTrailNode[];
  done: boolean;
}

function record({ candidates, target }: CombSumInput): Frame<CombSumState>[] {
  const pool = candidates.slice().sort((a, b) => a - b);
  const cur: number[] = [];
  const results: number[][] = [];
  const trailPath: number[] = [];
  const decisionTrail: DecisionTrailNode[] = [
    { id: 'root', parentId: null, label: `target ${target}`, depth: 0, status: 'active' },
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

  const { emit, frames } = createRecorder<CombSumState>(() => ({
    pool: pool.slice(),
    cur: cur.slice(),
    results: results.map((r) => r.slice()),
    decisionTrail: decisionTrail.map((node) => ({ ...node })),
    pick: null,
    probe: null,
    remaining: 0,
    done: false,
  }));

  const fmt = (xs: number[]) => `[${xs.join(', ')}]`;

  emit(
    'INIT',
    `target ${target}`,
    'Sort the pool. Each element is used at most once. An equal value at the same depth is skipped, so each combination is recorded once.',
    { pick: null, remaining: target },
  );

  const btCombSum = (idx: number, remaining: number) => {
    if (remaining === 0) {
      results.push(cur.slice());
      setTrailStatus(trailId(), 'accepted');
      emit(
        'RECORD',
        `+${fmt(cur)}`,
        `remaining hit 0 — record the combination ${fmt(cur)} (${results.length} so far).`,
        { pick: null, remaining: 0 },
        'good',
      );
      return;
    }
    let i = idx;
    for (; i < pool.length && remaining >= pool[i]!; i++) {
      if (i > idx && pool[i] === pool[i - 1]) {
        emit(
          'SKIP',
          `skip twin ${pool[i]}`,
          `Skip pool[${i}] = ${pool[i]}: it equals the value just before it at this level, and the first ${pool[i]} here already opened every combination this copy would. cur = ${fmt(cur)}.`,
          { pick: null, probe: { i, label: 'twin' }, remaining },
        );
        continue;
      }
      const parentId = trailId();
      trailPath.push(i);
      const id = trailId();
      cur.push(pool[i]!);
      setTrailStatus(parentId, 'explored');
      pushTrail({
        id,
        parentId,
        label: `${pool[i]} · rem ${remaining - pool[i]!}`,
        depth: trailPath.length,
        status: 'active',
      });
      emit(
        'CHOOSE',
        `pick ${pool[i]}`,
        `Pick pool[${i}] = ${pool[i]}; remaining ${remaining} - ${pool[i]} = ${remaining - pool[i]!}. cur = ${fmt(cur)}.`,
        { pick: i, remaining: remaining - pool[i]! },
      );
      btCombSum(i + 1, remaining - pool[i]!);
      setTrailStatus(id, 'explored');
      cur.pop();
      trailPath.pop();
      emit(
        'BACKTRACK',
        `undo ${pool[i]}`,
        `Backtrack: remove pool[${i}] = ${pool[i]}, restoring remaining to ${remaining}, and move right along this level. cur = ${fmt(cur)}.`,
        { pick: i, remaining: remaining },
      );
    }
    if (i < pool.length) {
      emit(
        'BREAK',
        `break at ${pool[i]}`,
        `Stop this level: pool[${i}] = ${pool[i]} is more than remaining ${remaining}, and every value after it in the sorted pool is at least as large. cur = ${fmt(cur)}.`,
        { pick: null, probe: { i, label: 'too big' }, remaining },
      );
    }
  };

  btCombSum(0, target);
  setTrailStatus('root', 'explored');
  emit(
    'DONE',
    `${results.length} combos`,
    `Search finished — ${results.length} combination${results.length === 1 ? '' : 's'} of ${fmt(pool)} summing to ${target}.`,
    { pick: null, remaining: target, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CombSumState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.pick !== null) pointers.push({ i: s.pick, label: 'pick', tone: 'warn', place: 'above' });
  if (s.probe) pointers.push({ i: s.probe.i, label: s.probe.label, tone: 'bad', place: 'above' });
  // Mark the deepest occurrences contributing to cur (left-to-right, no reuse).
  const inCur = new Array(s.pool.length).fill(false);
  let j = 0;
  for (let i = 0; i < s.pool.length && j < s.cur.length; i++) {
    if (s.pool[i] === s.cur[j]) {
      inCur[i] = true;
      j++;
    }
  }
  const tone = (i: number) => {
    if (s.pick === i) return 'mid';
    if (inCur[i]) return 'match';
    return '';
  };
  const resultItems = s.results.map((r) => `[${r.join(', ')}]`);
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="path">
            <RailStat k="chosen" v={s.cur.length ? `[${s.cur.join(', ')}]` : '[]'} tone="accent" />
            <RailStat k="remaining" v={s.remaining} />
          </RailGroup>
          <RailStack label="found" items={resultItems} highlightEnd="bottom" />
          {s.done && (
            <RailResult
              label="combos"
              value={s.results.length}
              tone={s.results.length > 0 ? 'good' : 'bad'}
            />
          )}
        </>
      }
    >
      <ArrayRow values={s.pool} cellTone={tone} pointers={pointers} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CombSumState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="pool (sorted)" v={`[${s.pool.join(', ')}]`} />
      <VizStatRow k="chosen" v={`[${s.cur.join(', ')}]`} />
      <VizStatRow k="remaining" v={s.remaining} />
      <VizStatRow k="found" v={s.results.length} />
    </VizInspector>
  );
}

export const manifestId = 'imp-29-combination-sum-ii';
export const title = 'Combination Sum II';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'classic',
      label: 'cand=[10,1,2,7,6,1,5], t=8',
      value: { candidates: [10, 1, 2, 7, 6, 1, 5], target: 8 },
      hint: '4 combinations: [1,1,6], [1,2,5], [1,7], [2,6]. The two 1s may share a combination, but [1,2,5] and [1,7] are listed once each.',
    },
    {
      id: 'dups',
      label: 'cand=[2,5,2,1,2], t=5',
      value: { candidates: [2, 5, 2, 1, 2], target: 5 },
      hint: '2 combinations: [1,2,2] and [5]. Three 2s allow [1,2,2] once, not once per pair of 2s.',
    },
    {
      id: 'ones11',
      label: 'cand=[1,1,1,1,5,5,1,1], t=11',
      value: { candidates: [1, 1, 1, 1, 5, 5, 1, 1], target: 11 },
      hint: '2 combinations: [1,1,1,1,1,1,5] and [1,5,5]. Six equal 1s still give each combination once, and the seven-number row must be stored as a copy of the path.',
    },
  ] satisfies SampleInput<CombSumInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CombSumState | undefined;
    return { ok: true, label: `${s ? s.results.length : 0} combos` };
  },
};
