import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { createPrepRecorder } from '@linear-anim/runtime';
import { cn } from '@linear-anim/runtime';
import {
  vizText,
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface SuccessorInput {
  /** BST in level-order; null marks an absent child slot. Children of i are 2i+1, 2i+2. */
  tree: (number | null)[];
  /** Value of the node p whose in-order successor we want. */
  p: number;
}

interface SuccessorState {
  tree: (number | null)[];
  p: number;
  cur: number | null; // index of the node we are standing on (null once we fall off)
  res: number | null; // index of the best successor candidate so far
  path: number[]; // indices already visited along the walk
  done: boolean;
}

/** In-order sequence of node VALUES, used only to explain the answer in captions. */
function inorderValues(tree: (number | null)[]): number[] {
  const out: number[] = [];
  const walk = (i: number) => {
    if (i >= tree.length || tree[i]! == null) return;
    walk(2 * i + 1);
    out.push(tree[i]! as number);
    walk(2 * i + 2);
  };
  walk(0);
  return out;
}

function record({ tree, p }: SuccessorInput): Frame<SuccessorState>[] {
  const path: number[] = [];
  let res: number | null = null;

  const { emit, frames } = createPrepRecorder<SuccessorState>(() => ({
    tree,
    p,
    cur: null,
    res,
    path: path.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `p=${p}`,
    `Inorder Successor in BST: find the node with the smallest value strictly greater than ${p}. No parent pointers are needed — we just walk down from the root using the BST order. Whenever p < cur, cur is a candidate and a smaller one can only be on the left, so we record it and go left; otherwise cur ≤ p cannot be the answer, so we go right.`,
    { cur: 0 },
  );

  let cur = 0; // index into the level-order array (root)
  while (cur < tree.length && tree[cur]! != null) {
    const curVal = tree[cur]! as number;
    path.push(cur);
    if (p < curVal) {
      res = cur;
      const left = 2 * cur + 1;
      emit(
        'CANDIDATE',
        `res=${curVal}`,
        `p (${p}) < cur (${curVal}), so ${curVal} is greater than p and is a valid successor candidate — remember it as res. A smaller-but-still-greater value can only sit in the left subtree, so move left.`,
        { cur },
      );
      cur = left;
    } else {
      const right = 2 * cur + 2;
      emit(
        'GO_RIGHT',
        `skip ${curVal}`,
        `p (${p}) ≥ cur (${curVal}), so ${curVal} is not greater than p and cannot be the successor. Any larger value lies in the right subtree, so move right and keep the current res.`,
        { cur },
      );
      cur = right;
    }
  }

  const seq = inorderValues(tree);
  if (res !== null) {
    const ans = tree[res]! as number;
    emit(
      'DONE',
      `succ=${ans}`,
      `We walked off the tree. The last candidate we saved is ${ans}, which is the in-order successor of ${p}. (In-order values: ${seq.join(', ')} — right after ${p} comes ${ans}.)`,
      { done: true },
      'good',
    );
  } else {
    emit(
      'DONE',
      'succ=null',
      `We walked off the tree without ever finding cur > ${p}, so ${p} is the largest value and has no in-order successor: the answer is null. (In-order values: ${seq.join(', ')}.)`,
      { done: true },
      'good',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<SuccessorState>) {
  const s = frame.state;
  const visited = new Set(s.path);
  const nodeClass = (i: number) => {
    if (s.cur === i) return 'team-1';
    if (visited.has(i)) return 'team-2';
    return 'team-0';
  };
  const resVal = s.res !== null ? (s.tree[s.res]! as number) : null;
  const curVal = s.cur !== null && s.tree[s.cur]! != null ? (s.tree[s.cur]! as number) : null;
  const rule = curVal !== null ? (s.p < curVal ? '← left' : '→ right') : '—';
  // Tag the query node on the board itself: "p:8".
  const tagged = s.tree.map((v) => (v === s.p ? `p:${v}` : v));
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="p" v={s.p} />
            <RailStat k="cur" v={curVal ?? '—'} tone="accent" />
            <RailStat k="rule" v={rule} />
          </RailGroup>
          <RailGroup label="candidate">
            <RailStat k="res" v={resVal ?? '—'} tone={resVal !== null ? 'good' : undefined} />
            <RailStat k="steps" v={s.path.length} />
          </RailGroup>
          {s.done && (
            <RailResult label="successor" value={resVal !== null ? resVal : 'null'} tone="good" />
          )}
        </>
      }
    >
      <div className={cn(vizText.sm, 'text-ink3')}>
        p = <span className="font-mono text-ink">{s.p}</span>
        {s.done ? ' · successor = ' : ' · res = '}
        <span className={cn('font-mono', s.done ? 'text-good' : 'text-ink')}>
          {resVal ?? (s.done ? 'null' : '—')}
        </span>
      </div>
      <TreeBoard tree={tagged} nodeClass={nodeClass} activeNode={s.cur} pickedNode={s.res} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        bright = cur · ringed = walked · thick ring = res
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SuccessorState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curVal = s.cur !== null && s.tree[s.cur]! != null ? (s.tree[s.cur]! as number) : '—';
  const resVal = s.res !== null ? (s.tree[s.res]! as number) : s.done ? 'null' : '…';
  return (
    <VizInspector>
      <VizStatRow k="p" v={s.p} />
      <VizStatRow k="cur (value)" v={curVal} />
      <VizStatRow
        k="rule"
        v={
          s.cur !== null && typeof curVal === 'number'
            ? s.p < curVal
              ? 'p < cur → left'
              : 'p ≥ cur → right'
            : '—'
        }
      />
      <VizStatRow k="res (candidate)" v={resVal} />
      <VizStatRow k="steps walked" v={s.path.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-inorder-successor-in-bst';
export const title = 'Inorder Successor in BST';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-inorder-successor-in-bst');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'isb1',
      label: 'succ of 8',
      value: { tree: [20, 8, 22, 4, 12, null, null, null, null, 10, 14], p: 8 },
    },
    {
      id: 'isb2',
      label: 'succ of 14',
      value: { tree: [20, 8, 22, 4, 12, null, null, null, null, 10, 14], p: 14 },
    },
    {
      id: 'isb3',
      label: 'succ of 22 (the max)',
      hint: 'No successor: 22 is the largest value, so the walk turns right at 20 and again at 22 without ever saving a candidate, and the answer is null.',
      value: { tree: [20, 8, 22, 4, 12, null, null, null, null, 10, 14], p: 22 },
    },
  ] satisfies SampleInput<SuccessorInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SuccessorState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    if (s.res === null) return { ok: true, label: 'successor = null' };
    return { ok: true, label: `successor = ${s.tree[s.res]!}` };
  },
};
