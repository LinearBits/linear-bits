import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { TreeBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface IsCompleteInput {
  // Level-order array; null marks a missing node. Children of i are 2i+1, 2i+2.
  tree: (number | null)[];
}

interface IsCompleteState {
  tree: (number | null)[];
  queue: (number | null)[]; // remaining BFS queue (node indices; null = missing-child marker)
  visited: number[]; // real node indices already dequeued
  current: number | null; // real node index currently being processed
  end: boolean; // a gap (null) has been seen — no real node may follow
  result: boolean | null; // final answer once decided
  done: boolean;
}

// The Go solution enqueues node.Left and node.Right (which may be nil). We mirror
// that by enqueuing child *indices* into the level-order array; a child slot that
// is out of range or holds null becomes a `null` queue entry (the "nil" marker).
function record({ tree }: IsCompleteInput): Frame<IsCompleteState>[] {
  const visited: number[] = [];
  let queue: (number | null)[] = [];
  let end = false;

  const { emit, frames } = createPrepRecorder<IsCompleteState>(() => ({
    tree,
    queue: [...queue],
    visited: [...visited],
    current: null,
    end,
    result: null,
    done: false,
  }));

  if (tree.length === 0 || tree[0]! == null) {
    emit(
      'DONE',
      'empty',
      'The tree is empty, and an empty tree is trivially complete. Return true.',
      { result: true, done: true },
      'good',
    );
    return frames;
  }

  queue = [0];
  emit(
    'INIT',
    'root queued',
    'Is Complete: a binary tree is complete when every level except possibly the last is full, and the last level fills left-to-right with no gaps. We run a BFS that also enqueues missing children as "nil" markers. Start with the root in the queue.',
    { current: null },
  );

  while (queue.length > 0) {
    const node = queue.shift()!;
    if (node == null) {
      // Dequeued a "nil" — mark that a gap has been seen.
      const firstGap = !end;
      end = true;
      emit(
        'GAP',
        firstGap ? 'nil seen' : `nil (${queue.length} queued)`,
        firstGap
          ? 'We dequeued a nil (a missing child). From now on the completeness flag is set: any real node we meet after this gap would break the left-to-right fill.'
          : `Another nil after the gap — still complete, since only nils have followed it. ${queue.length === 0 ? 'The queue is now empty.' : `${queue.length} entr${queue.length === 1 ? 'y' : 'ies'} left to check.`}`,
        { current: null, end: true },
      );
      continue;
    }

    if (end) {
      // A real node appeared after a gap — not complete.
      emit(
        'BREAK',
        'node after gap',
        `We dequeued real node ${tree[node]!} after already seeing a gap. A real node after a nil means an earlier slot in level order is empty, so the tree is NOT complete. Return false.`,
        { current: node, end: true, result: false, done: true },
        'bad',
      );
      return frames;
    }

    // Process this real node: record it and enqueue both children (nil-aware).
    visited.push(node);
    const left = 2 * node + 1;
    const right = 2 * node + 2;
    const leftEntry = left < tree.length && tree[left]! != null ? left : null;
    const rightEntry = right < tree.length && tree[right]! != null ? right : null;
    queue.push(leftEntry, rightEntry);
    emit(
      'VISIT',
      `visit ${tree[node]!}`,
      `Dequeued real node ${tree[node]!}. Enqueue its children: left ${
        leftEntry != null ? `= ${tree[leftEntry]!}` : 'is nil'
      } and right ${
        rightEntry != null ? `= ${tree[rightEntry]!}` : 'is nil'
      }. Nil children stay in the queue as gap markers.`,
      { current: node, end: false },
    );
  }

  emit(
    'DONE',
    'complete',
    'The queue is empty and we never saw a real node after a gap. Every level filled left-to-right without holes, so the tree IS complete. Return true.',
    { current: null, result: true, done: true },
    'good',
  );
  return frames;
}

function nodeClassFor(s: IsCompleteState, i: number): string {
  if (s.current === i) return 'team-1';
  if (s.visited.includes(i)) return 'team-2';
  return 'team-0';
}

function View({ frame }: PluginViewProps<IsCompleteState>) {
  const s = frame.state;
  const queueLabel = s.queue.map((q) => (q == null ? 'nil' : String(s.tree[q]!))).join(', ');
  const verdictText = s.result === null ? '…' : s.result ? 'complete' : 'NOT complete';
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        end flag ={' '}
        <span className={cn('font-mono', s.end ? 'text-warn' : 'text-ink')}>{String(s.end)}</span>
        {' · '}answer ={' '}
        <span
          className={cn(
            'font-mono',
            s.result === null ? 'text-ink' : s.result ? 'text-good' : 'text-bad',
          )}
        >
          {verdictText}
        </span>
      </div>
      <TreeBoard tree={s.tree} nodeClass={(i) => nodeClassFor(s, i)} activeNode={s.current} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>queue [{queueLabel}]</div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<IsCompleteState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current node" v={s.current !== null ? (s.tree[s.current]! ?? '—') : '—'} />
      <VizStatRow k="visited" v={s.visited.length} />
      <VizStatRow k="queue size" v={s.queue.length} />
      <VizStatRow k="end flag" v={String(s.end)} />
      <VizStatRow
        k="result"
        v={s.result === null ? (s.done ? '—' : '…') : s.result ? 'complete' : 'not complete'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-trees-is-complete';
export const title = 'Is complete';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-trees-is-complete');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    // Complete: every level full, last level fills left-to-right (no gaps).
    { id: 'ic1', label: '[1,2,3,4,5,6] → complete', value: { tree: [1, 2, 3, 4, 5, 6] } },
    // Not complete: node 3 has no left child but has a right child → gap then real node.
    {
      id: 'ic2',
      label: '[1,2,3,4,null,null,7] → not',
      value: { tree: [1, 2, 3, 4, null, null, 7] },
    },
    // Not complete: node 2 is a leaf while node 3 has a left child. No node has a right
    // child without a left one, so only the level-order gap check rejects it.
    {
      id: 'ic3',
      label: '[1,2,3,null,null,6] → not',
      value: { tree: [1, 2, 3, null, null, 6] },
      hint: 'Not complete → false. Node 2 has no children but node 3 has a left child, so the last level reads hole, hole, 6. No node has a right child without a left one, so a per-node check misses this; the level-order gap check does not.',
    },
  ] satisfies SampleInput<IsCompleteInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as IsCompleteState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'complete' : 'not complete' };
  },
};
