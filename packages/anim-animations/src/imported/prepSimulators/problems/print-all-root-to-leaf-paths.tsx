import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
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
import { TreeBoard } from '@linear-anim/runtime';

interface PathsInput {
  // Level-order array; null marks an absent child. Children of i are 2i+1, 2i+2.
  tree: (number | null)[];
}

interface PathsState {
  tree: (number | null)[];
  current: number | null; // index of node being visited (ring)
  visited: number[]; // indices already fully processed
  path: number[]; // node indices on the current root→node path
  out: number[][]; // collected root→leaf paths (as value arrays)
  done: boolean;
}

const LEFT = (i: number) => 2 * i + 1;
const RIGHT = (i: number) => 2 * i + 2;

function record({ tree }: PathsInput): Frame<PathsState>[] {
  const visited: number[] = [];
  const path: number[] = [];
  const out: number[][] = [];

  const { emit, frames } = createPrepRecorder<PathsState>(() => ({
    tree,
    current: null,
    visited: visited.slice(),
    path: path.slice(),
    out: out.map((p) => p.slice()),
    done: false,
  }));

  const exists = (i: number) => i >= 0 && i < tree.length && tree[i]! !== null;
  const val = (i: number) => tree[i]! as number;
  const pathVals = () => path.map((i) => val(i));

  emit(
    'INIT',
    'dfs(root)',
    'Print all root→leaf paths: DFS from the root, pushing each node value onto the running path. At every leaf we snapshot a copy of the path into the output. We always pop the node on the way back up so siblings start clean.',
    { current: exists(0) ? 0 : null },
  );

  const dfs = (i: number) => {
    if (!exists(i)) return;

    path.push(i);
    emit(
      'PUSH',
      `push ${val(i)}`,
      `Enter node ${val(i)}: push it onto the path, which is now [${pathVals().join(', ')}].`,
      { current: i },
    );

    const isLeaf = !exists(LEFT(i)) && !exists(RIGHT(i));
    if (isLeaf) {
      out.push(pathVals());
      emit(
        'LEAF',
        `path [${pathVals().join(', ')}]`,
        `Node ${val(i)} is a leaf (no children), so this root→leaf path is complete. Copy [${pathVals().join(', ')}] into the output.`,
        { current: i },
        'good',
      );
    } else {
      if (exists(LEFT(i))) {
        emit(
          'GO_LEFT',
          `→ ${val(LEFT(i))}`,
          `Node ${val(i)} has a left child ${val(LEFT(i))}. Recurse left before right.`,
          { current: i },
        );
        dfs(LEFT(i));
      }
      if (exists(RIGHT(i))) {
        emit(
          'GO_RIGHT',
          `→ ${val(RIGHT(i))}`,
          exists(LEFT(i))
            ? `Back at node ${val(i)}; now recurse into its right child ${val(RIGHT(i))}.`
            : `Node ${val(i)} has no left child but is still not a leaf, so recurse straight into its right child ${val(RIGHT(i))}.`,
          { current: i },
        );
        dfs(RIGHT(i));
      }
    }

    path.pop();
    visited.push(i);
    emit(
      'POP',
      `pop ${val(i)}`,
      path.length > 0
        ? `Done with node ${val(i)}'s subtree: pop it so the path becomes [${pathVals().join(', ')}] before we return to its parent.`
        : `Done with the root ${val(i)}: pop it, leaving the path empty — every root→leaf path has been copied out.`,
      { current: path.length > 0 ? path[path.length - 1]! : i },
    );
  };

  dfs(0);

  emit(
    'DONE',
    `${out.length} path${out.length === 1 ? '' : 's'}`,
    out.length === 0
      ? 'Traversal finished. The tree is empty, so there are no root→leaf paths: return an empty list.'
      : `Traversal finished. We collected ${out.length} root→leaf path${out.length === 1 ? '' : 's'}: ${out
          .map((p) => `[${p.join('→')}]`)
          .join(', ')}.`,
    { done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<PathsState>) {
  const s = frame.state;
  const onPath = new Set(s.path);
  const visitedSet = new Set(s.visited);
  const nodeClass = (i: number) => {
    if (s.current === i || onPath.has(i)) return 'team-1';
    if (visitedSet.has(i)) return 'team-2';
    return 'team-0';
  };
  const pathVals = s.path.map((i) => s.tree[i]! as number);
  const outLabels = s.out.map((p) => p.join('→'));
  return (
    <VizStage
      rail={
        <>
          <RailStack label="path" items={pathVals.map(String)} />
          <RailStack label="out" items={outLabels} />
          <RailGroup label="scan">
            <RailStat k="depth" v={s.path.length} />
          </RailGroup>
          {s.done && <RailResult label="paths" value={s.out.length} tone="good" />}
        </>
      }
    >
      <TreeBoard tree={s.tree} nodeClass={nodeClass} activeNode={s.current} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<PathsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.current !== null ? (s.tree[s.current]! as number) : '—';
  const pathVals = s.path.map((i) => s.tree[i]! as number);
  return (
    <VizInspector>
      <VizStatRow k="current node" v={cur} />
      <VizStatRow k="depth" v={s.path.length} />
      <VizStatRow k="path" v={pathVals.length ? `[${pathVals.join(', ')}]` : '—'} />
      <VizStatRow k="paths found" v={s.out.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-print-all-root-to-leaf-paths';
export const title = 'Print all root to leaf paths';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-print-all-root-to-leaf-paths');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'rl1',
      label: '1(2(4,5),3(_,6))',
      value: { tree: [1, 2, 3, 4, 5, null, 6] },
    },
    {
      id: 'rl2',
      label: '1(2,3)',
      value: { tree: [1, 2, 3] },
    },
    {
      id: 'rl3',
      label: '1(2(4,_),3)',
      value: { tree: [1, 2, 3, 4] },
      hint: 'Answer [[1,2,4],[1,3]]: node 2 has only a left child, so it is not a leaf and its path runs on to 4. A leaf test that checks only right == null would stop at 2 and emit [1,2].',
    },
  ] satisfies SampleInput<PathsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PathsState | undefined;
    const n = s ? s.out.length : 0;
    return { ok: n > 0, label: `${n} path${n === 1 ? '' : 's'}` };
  },
};
