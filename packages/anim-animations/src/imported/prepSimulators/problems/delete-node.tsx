import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface DeleteNodeInput {
  /** The linked-list values, left → right (head first). */
  list: number[];
  /** Index (0-based) of the node we are handed a pointer to and must delete. */
  target: number;
}

interface DeleteNodeState {
  /** Current chain of values, head → tail. Shrinks by one once we skip. */
  chain: number[];
  /** Index of the node we must delete (the pointer we were handed). */
  node: number | null;
  /** Index of node.Next — the value we steal / the link we skip over. */
  next: number | null;
  /** True once the value copy has happened (node now holds next's value). */
  copied: boolean;
  /** True once the next node has been spliced out of the chain. */
  removed: boolean;
  done: boolean;
}

function record({ list, target }: DeleteNodeInput): Frame<DeleteNodeState>[] {
  const { emit, frames } = createPrepRecorder<DeleteNodeState>(() => ({
    chain: list.slice(),
    node: null,
    next: null,
    copied: false,
    removed: false,
    done: false,
  }));

  // Work on a mutable copy so the View can show the chain shrinking.
  const chain = list.slice();
  const node = target;
  const next = target + 1;

  emit(
    'INIT',
    `delete node ${target}`,
    'Copy the next value onto this node, then skip that next node.',
    { chain: chain.slice(), node },
  );

  emit(
    'INSPECT',
    `next = ${list[next]!}`,
    `Look at node.Next (value ${list[next]!}). Because we can overwrite this node's data, deleting "this" node really means making it impersonate its successor.`,
    { chain: chain.slice(), node, next },
  );

  // node.Val = node.Next.Val
  chain[node]! = list[next]!;
  emit(
    'COPY',
    `node.Val = ${list[next]!}`,
    `Steal the successor's value: node.Val = node.Next.Val, so the node at index ${target} now holds ${list[next]!}. The original value ${list[target]!} is gone, but a duplicate of ${list[next]!} now sits at two places.`,
    { chain: chain.slice(), node, next, copied: true },
  );

  // node.Next = node.Next.Next  — splice out the (now duplicate) next node.
  chain.splice(next, 1);
  emit(
    'SKIP',
    `node.Next = node.Next.Next`,
    `Now relink past the successor: node.Next = node.Next.Next. The duplicate node is unlinked, leaving exactly one copy of ${list[next]!}. The list is one shorter and the target is effectively deleted.`,
    { chain: chain.slice(), node, next: null, copied: true, removed: true, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<DeleteNodeState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.node !== null) pointers.push({ i: s.node, label: 'node', tone: 'accent', place: 'above' });
  if (s.next !== null) pointers.push({ i: s.next, label: 'next', tone: 'warn', place: 'below' });

  const tone = (i: number) => {
    if (s.done && i === s.node) return 'found';
    if (i === s.node) return 'match';
    if (i === s.next) return 'dead';
    return '';
  };

  const arrows = s.chain.map((v) => String(v)).join(' → ');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        delete the node at <span className="font-mono text-ink">node</span> using only that pointer
      </div>
      <ArrayRow values={s.chain} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        {s.removed ? 'list' : 'chain'}: {arrows || '∅'}
      </div>
      {s.copied && !s.removed && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
          node.Val ← node.Next.Val (now duplicated)
        </div>
      )}
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>→ {arrows || '∅'}</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DeleteNodeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="node idx" v={s.node ?? '—'} />
      <VizStatRow
        k="node.Val"
        v={s.node !== null && s.node < s.chain.length ? s.chain[s.node]! : '—'}
      />
      <VizStatRow k="next idx" v={s.next ?? '—'} />
      <VizStatRow
        k="next.Val"
        v={s.next !== null && s.next < s.chain.length ? s.chain[s.next]! : '—'}
      />
      <VizStatRow k="copied" v={s.copied ? 'yes' : 'no'} />
      <VizStatRow k="list length" v={s.chain.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-delete-node';
export const title = 'Delete node';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The list is [4,5,1,9], and the only pointer is the node that holds 5. What remains?',
    choices: [
      { label: '[4, 1, 9]. The given node takes the value 1, then skips the old 1', correct: true },
      { label: '[4, 5, 9]. The next node is skipped and 5 stays' },
      { label: '[4, 1, 1, 9]. The value is copied and the extra node stays' },
      { label: '[4, 5, 1, 9]. A node with no previous pointer cannot change the list' },
    ],
    explain:
      'The given node cannot be unlinked, because the previous node is unknown. It impersonates 1, and the original 1 is the node that is unlinked.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The list is [4, 1, 1, 9], and the given node is the first 1. What is the relink?',
    choices: [
      { label: 'Point that node at 9. The list becomes [4, 1, 9]', correct: true },
      { label: 'Point 4 at 9. Both ones are removed' },
      { label: 'Point the given node at the second 1. The duplicate stays' },
      { label: 'Restore 5 onto the given node' },
    ],
    explain:
      'The next of the given node is the duplicate 1. Skipping that node leaves one 1, then 9.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'Just after the node that held 5 copies the next value in [4,5,1,9], what does the list read?',
    choices: [
      { label: '[4, 1, 1, 9]. The given node and the next node both hold 1', correct: true },
      { label: '[4, 1, 9]. The skip happens in the same write as the copy' },
      { label: '[4, 5, 5, 9]. The given node writes its own value forward' },
      { label: '[4, 5, 1, 9]. The next value is only inspected' },
    ],
    explain:
      'The first write replaces 5 with 1 and leaves the successor in place, so 1 occupies two nodes until the skip.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The only pointer is the first node of [1,2,3,4], and you try to unlink that node. What is missed?',
    choices: [
      {
        label: 'The same node stays and its value becomes 2, so the list is [2, 3, 4]',
        correct: true,
      },
      { label: 'Nothing. Unlinking the first node is possible without a previous node' },
      { label: 'Skip the next node and keep 1, leaving [1, 3, 4]' },
      { label: 'The list stays [1, 2, 3, 4] because the first node cannot change' },
    ],
    explain:
      'There is no previous node to retarget. The given node takes 2, and the old node that held 2 is the one unlinked.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'The node and its next are rewritten once. What is the cost?',
    choices: [
      { label: 'O(1) time and O(1) space', correct: true },
      { label: 'O(n) time and O(1) space — walk from head to locate the predecessor' },
      { label: 'O(1) time and O(n) space — a replacement list is allocated' },
      { label: 'O(n) time and O(n) space — every later node is copied' },
    ],
    explain: 'Two writes are enough: the value, then the next pointer. No earlier node is visited.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'dn1', label: '[4,5,1,9] delete idx 1', value: { list: [4, 5, 1, 9], target: 1 } },
    { id: 'dn2', label: '[1,2,3,4] delete idx 0', value: { list: [1, 2, 3, 4], target: 0 } },
  ] satisfies SampleInput<DeleteNodeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DeleteNodeState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: true, label: `[${s.chain.join(',')}]` };
  },
};
