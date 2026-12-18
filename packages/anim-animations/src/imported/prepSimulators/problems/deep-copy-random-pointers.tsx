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

/**
 * Each input node is described positionally: its value, the index of its Next
 * node (or null for end of list), and the index of its Random target (or null).
 * The list order in `nodes` is the Next-chain order, so node i links to i+1
 * unless `next` says otherwise — but we keep `next` explicit to stay faithful
 * to the Go pointer model.
 */
interface NodeSpec {
  val: number;
  next: number | null;
  random: number | null;
}

interface DeepCopyInput {
  nodes: NodeSpec[];
}

interface DeepCopyState {
  nodeIds: number[]; // stable original-node ids; clone i uses the same logical id in the clone lane
  cloneIds: number[]; // stable clone-node ids, created progressively according to `cloned`
  vals: number[]; // original node values, in chain order — the visible array
  next: (number | null)[]; // next index per node
  random: (number | null)[]; // random index per node
  originalNext: (number | null)[]; // immutable original Next topology
  originalRandom: (number | null)[]; // immutable original Random topology
  cloneNext: (number | null)[]; // clone Next targets, indexed by original/clone logical id
  cloneRandom: (number | null)[]; // clone Random targets, indexed by original/clone logical id
  nextWired: boolean[]; // distinguishes an unwired edge from a wired nil edge
  randomWired: boolean[]; // distinguishes an unwired edge from a wired nil edge
  cur: number | null; // node currently being cloned
  from: number | null; // node whose pointer we are following into `cur`
  link: 'next' | 'random' | null; // which pointer we are following
  cloned: boolean[]; // cloned[i]! = original i already has a clone in `seen`
  seen: number[]; // indices currently stored in the clone cache (order of insertion)
  cacheHit: boolean; // this step returned an existing clone instead of building
  done: boolean;
}

function record({ nodes }: DeepCopyInput): Frame<DeepCopyState>[] {
  const vals = nodes.map((n) => n.val);
  const next = nodes.map((n) => n.next);
  const random = nodes.map((n) => n.random);
  const cloned = new Array<boolean>(nodes.length).fill(false);
  const cloneNext = new Array<number | null>(nodes.length).fill(null);
  const cloneRandom = new Array<number | null>(nodes.length).fill(null);
  const nextWired = new Array<boolean>(nodes.length).fill(false);
  const randomWired = new Array<boolean>(nodes.length).fill(false);
  const nodeIds = nodes.map((_, index) => index);
  const seenOrder: number[] = []; // insertion order of cache keys (original indices)
  const seen = new Map<number, number>(); // original index -> 1 (presence only)

  const label = (i: number | null) => (i === null ? 'nil' : `node ${i} (val ${vals[i]!})`);

  const { emit, frames } = createPrepRecorder<DeepCopyState>(() => ({
    nodeIds: nodeIds.slice(),
    cloneIds: nodeIds.slice(),
    vals,
    next,
    random,
    originalNext: next.slice(),
    originalRandom: random.slice(),
    cloneNext: cloneNext.slice(),
    cloneRandom: cloneRandom.slice(),
    nextWired: nextWired.slice(),
    randomWired: randomWired.slice(),
    cur: null,
    from: null,
    link: null,
    cloned: cloned.slice(),
    seen: seenOrder.slice(),
    cacheHit: false,
    done: false,
  }));

  if (nodes.length === 0) {
    emit(
      'DONE',
      'empty',
      'The list is empty (head is nil), so the deep copy is also nil. Nothing to clone.',
      { done: true },
      'good',
    );
    return frames;
  }

  emit(
    'INIT',
    `${nodes.length} nodes`,
    'Cache the clone before following next or random, so a later link returns that same clone.',
    {},
  );

  // clone(from, link, n): mirror of the Go recursion. `from`/`link` describe the
  // pointer being resolved so the View can highlight the edge being copied.
  const clone = (from: number | null, link: 'next' | 'random' | null, n: number | null): void => {
    if (n === null) {
      emit(
        'NIL',
        'nil',
        `Following the ${link ?? 'head'} pointer from ${label(from)} leads to nil. A nil pointer copies straight to nil — nothing to build here.`,
        { from, link, cur: null },
      );
      return;
    }

    if (seen.has(n)) {
      emit(
        'CACHE_HIT',
        `seen[${n}]`,
        `The ${link ?? 'head'} pointer from ${label(from)} reaches ${label(n)}, which is already in the cache. Return its existing clone instead of building a duplicate — this is what stops Random cycles from looping forever.`,
        { from, link, cur: n, cacheHit: true },
        'good',
      );
      return;
    }

    // Build the clone and cache it BEFORE recursing, exactly like the Go code.
    cloned[n]! = true;
    seen.set(n, 1);
    seenOrder.push(n);
    emit(
      'CLONE',
      `clone ${n}`,
      `First time we reach ${label(n)}. Allocate a fresh clone with the same value (${vals[n]!}) and store seen[${n}] = clone right away, before recursing — caching up front is what makes the Random pointers safe.`,
      { from, link, cur: n },
    );

    // c.Next = clone(n.Next)
    const nx = next[n]!;
    emit(
      'FOLLOW_NEXT',
      nx === null ? 'next nil' : `next → ${nx}`,
      `Now wire the clone's Next pointer: follow ${label(n)}'s Next, which goes to ${label(nx!)}.`,
      { from: n, link: 'next', cur: n },
    );
    clone(n, 'next', nx!);
    cloneNext[n] = nx!;
    nextWired[n] = true;

    // c.Random = clone(n.Random)
    const rd = random[n]!;
    emit(
      'FOLLOW_RANDOM',
      rd === null ? 'random nil' : `random → ${rd}`,
      `Next wire the clone's Random pointer: follow ${label(n)}'s Random, which goes to ${label(rd!)}.`,
      { from: n, link: 'random', cur: n },
    );
    clone(n, 'random', rd!);
    cloneRandom[n] = rd!;
    randomWired[n] = true;
  };

  clone(null, null, 0);

  emit(
    'DONE',
    `${seenOrder.length} cloned`,
    `Every reachable node has been cloned once and both its Next and Random links rewired to point at clones — the cache holds ${seenOrder.length} entries. The deep copy is complete and fully independent of the original.`,
    { cur: 0, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<DeepCopyState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.cur !== null) {
    pointers.push({
      i: s.cur,
      label: s.cacheHit ? 'cached' : 'clone',
      tone: s.cacheHit ? 'good' : 'accent',
      place: 'above',
    });
  }
  if (s.from !== null && s.from !== s.cur) {
    pointers.push({ i: s.from, label: 'from', tone: 'warn', place: 'below' });
  }
  const tone = (i: number) => (s.cur === i ? 'match' : s.cloned[i]! ? 'found' : '');

  const chain = s.vals.map((v, i) => `${v}${s.next[i]! === null ? '' : ' →'}`).join(' ');
  const randomLine = s.random
    .map((r, i) => (r === null ? null : `${s.vals[i]!}⤳${s.vals[r]!}`))
    .filter((x): x is string => x !== null)
    .join('  ');

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        cloned <span className="font-mono text-ink">{s.seen.length}</span> / {s.vals.length}
        {s.link && !s.done && (
          <>
            {' · '}following <span className="font-mono text-ink">{s.link}</span>
          </>
        )}
      </div>
      <ArrayRow values={s.vals} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>next: {chain}</div>
      {randomLine && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>random: {randomLine}</div>
      )}
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        seen {'{'}
        {s.seen.map((i) => `${i}`).join(', ')}
        {'}'}
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → deep copy of {s.vals.length} node(s)
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DeepCopyState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const nodeLabel = (i: number | null) => (i === null ? 'nil' : `${i} (val ${s.vals[i]!})`);
  return (
    <VizInspector>
      <VizStatRow k="nodes" v={s.vals.length} />
      <VizStatRow k="cur" v={nodeLabel(s.cur)} />
      <VizStatRow k="following" v={s.link ?? '—'} />
      <VizStatRow k="from" v={nodeLabel(s.from)} />
      <VizStatRow k="cache hit" v={s.cacheHit ? 'yes' : 'no'} />
      <VizStatRow k="seen size" v={s.seen.length} />
      <VizStatRow k="result" v={s.done ? `copy of ${s.vals.length}` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-deep-copy-random-pointers';
export const title = 'Deep copy random pointers';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The list is 7→13→11→10→1, and 13 random aims at 7. What is copied?',
    choices: [
      { label: 'A new chain of 5 clones. 13 random aims at the clone of 7', correct: true },
      { label: 'The original 7. Random links stay on the source nodes' },
      { label: '7→13 only. A random that points backward stops the copy' },
      { label: 'One node. Equal visits of 7 collapse the chain' },
    ],
    explain:
      'Next walks 7, 13, 11, 10, then 1, and each is cached on first sight. 13 random then finds the clone of 7.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '13 is cached, its next is 11, and its random is 7. What happens next?',
    choices: [
      { label: 'Cache 11, then return the existing clone of 7 for 13 random', correct: true },
      { label: 'Allocate a second 7 for the random link' },
      { label: 'Skip 11 because 13 random already points backward' },
      { label: 'Copy 13 random onto the original 7' },
    ],
    explain:
      'Next is followed before random. 11 is new, so it is allocated. 7 is already cached, so random reuses that clone.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just before 13 follows random back to 7, what is cached?',
    choices: [
      { label: 'The clone of 7 is already cached, and 13 itself is cached too', correct: true },
      { label: '7 is not cached yet, because random is copied before next' },
      { label: 'The value 7 is the key, so any later 7 is the same node' },
      { label: '7 was dropped when 13 was allocated' },
    ],
    explain:
      'The walk reached 13 by following 7 next, and 7 was cached before that call. 13 is cached before its own random call.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'Two nodes are both valued 5, their randoms cross, and the map is keyed by value. What is missed?',
    choices: [
      {
        label: 'Both clones stay distinct because the map keys by node, not by value 5',
        correct: true,
      },
      { label: 'Nothing. The second 5 is already in the map, so one clone is correct' },
      { label: 'Two clones are built, but both random pointers still target original 1' },
      { label: 'The second 5 is dropped because duplicate values are ignored' },
    ],
    explain:
      'Both nodes have value 5, but they are different nodes. A value-keyed map treats the second visit as a cache hit and merges them.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each node is allocated once and each link is followed once. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n) time and O(1) space — nothing is stored beyond the current node' },
      { label: 'O(n²) time and O(n) space — every random restarts the walk' },
      { label: 'O(1) time and O(n) space — only the head is cloned' },
    ],
    explain:
      'The cache holds one clone per node. A random cycle returns the cached clone instead of walking forever.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'dc1',
      // 7 -> 13 -> 11 -> 10 -> 1, with random pointers forming a small web.
      label: '5 nodes w/ random web',
      value: {
        nodes: [
          { val: 7, next: 1, random: null },
          { val: 13, next: 2, random: 0 },
          { val: 11, next: 3, random: 4 },
          { val: 10, next: 4, random: 2 },
          { val: 1, next: null, random: 0 },
        ],
      },
    },
    {
      id: 'dc2',
      // 1 -> 2 -> 3, randoms point forward, backward and at the node itself.
      label: '3 nodes, random fwd/back/self',
      value: {
        nodes: [
          { val: 1, next: 1, random: 1 },
          { val: 2, next: 2, random: 0 },
          { val: 3, next: null, random: 2 },
        ],
      },
    },
    {
      id: 'dc3',
      label: '2 nodes, both val 5',
      hint: 'The copy is two distinct nodes with value 5 whose randoms cross (first → second, second → first). The map must be keyed by node identity; keying it by value merges both nodes into one clone.',
      value: {
        nodes: [
          { val: 5, next: 1, random: 1 },
          { val: 5, next: null, random: 0 },
        ],
      },
    },
  ] satisfies SampleInput<DeepCopyInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DeepCopyState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    const total = s.vals.length;
    const clonedCount = s.cloned.filter(Boolean).length;
    const ok = s.done && clonedCount === total;
    return { ok, label: total === 0 ? 'nil' : `copied ${clonedCount}/${total}` };
  },
};
