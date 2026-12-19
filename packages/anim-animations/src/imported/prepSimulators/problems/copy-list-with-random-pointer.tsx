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

// The input describes a list by its node values plus, for each node, the index
// of the node its Random pointer targets (or null). e.g. random[0]! = 2 means
// node 0's random points at node 2; null means it points at nothing.
interface CopyListInput {
  vals: number[];
  random: (number | null)[];
}

// We model the interweaved chain as a flat array of "slots". Each slot is either
// an original node or its freshly inserted clone. orig[k]! = true when slot k is
// an original. The Random pointers are stored as slot-index targets so the View
// can draw an arrow line.
interface Slot {
  id: number; // stable physical slot id used by topology edges
  val: number;
  orig: boolean; // true = original node, false = clone
  random: number | null; // target slot index for this node's Random pointer
}

interface CopyListState {
  slots: Slot[];
  nodeIds: number[]; // every physical slot id in the woven structure
  originalIds: number[]; // original node slot ids (0, 2, 4, ...)
  cloneIds: number[]; // clone node slot ids (1, 3, 5, ...)
  next: (number | null)[]; // current physical Next target for every slot
  random: (number | null)[]; // current physical Random target for every slot
  originalNext: (number | null)[]; // current Next target for each original id
  originalRandom: (number | null)[]; // Random target for each original id
  cloneNext: (number | null)[]; // current Next target for each clone id
  cloneRandom: (number | null)[]; // progressively wired Random target for each clone id
  pass: 1 | 2 | 3;
  cur: number | null; // current slot under inspection
  ranSrc: number | null; // slot whose random we are wiring (pass 2)
  ranDst: number | null; // slot the random points to (pass 2)
  cloneVals: number[]; // values of the separated clone list (pass 3 output)
  done: boolean;
}

function record({ vals, random }: CopyListInput): Frame<CopyListState>[] {
  const n = vals.length;

  // Build the interweaved slot model up front so the View always has a stable
  // array; passes mutate `slots[].random` and we snapshot per frame.
  const slots: Slot[] = [];
  for (let i = 0; i < n; i++) {
    slots.push({ id: 2 * i, val: vals[i]!, orig: true, random: null }); // original
    slots.push({ id: 2 * i + 1, val: vals[i]!, orig: false, random: null }); // clone (inserted)
  }
  // Original slot for original index i sits at 2*i; its clone at 2*i + 1.
  const nodeIds = slots.map((slot) => slot.id);
  const originalIds = vals.map((_, index) => 2 * index);
  const cloneIds = vals.map((_, index) => 2 * index + 1);
  const next: (number | null)[] = slots.map((_, index) =>
    index + 1 < slots.length ? index + 1 : null,
  );
  const randomBySlot = new Array<number | null>(slots.length).fill(null);
  for (let i = 0; i < n; i++) {
    const target = random[i];
    if (target === null || target === undefined) continue;
    const targetSlot = 2 * target;
    slots[2 * i]!.random = targetSlot;
    randomBySlot[2 * i] = targetSlot;
  }
  const cloneVals: number[] = [];

  const linksFor = (ids: number[], links: (number | null)[]): (number | null)[] =>
    ids.map((id) => links[id] ?? null);

  const { emit, frames } = createPrepRecorder<CopyListState>(() => ({
    slots: slots.map((sl) => ({ ...sl })),
    nodeIds: nodeIds.slice(),
    originalIds: originalIds.slice(),
    cloneIds: cloneIds.slice(),
    next: next.slice(),
    random: randomBySlot.slice(),
    originalNext: linksFor(originalIds, next),
    originalRandom: linksFor(originalIds, randomBySlot),
    cloneNext: linksFor(cloneIds, next),
    cloneRandom: linksFor(cloneIds, randomBySlot),
    pass: 1,
    cur: null,
    ranSrc: null,
    ranDst: null,
    cloneVals: cloneVals.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    'Insert each clone immediately after its original. Point a clone random at the clone that follows the original random target. Then unzip the two lists. A null random stays null.',
    { pass: 1 },
  );

  // Pass 1: interweave clones after originals. (Already materialised in `slots`,
  // so here we just narrate node by node.)
  for (let i = 0; i < n; i++) {
    const origSlot = 2 * i;
    const cloneSlot = 2 * i + 1;
    emit(
      'WEAVE',
      `clone(${vals[i]!})`,
      `Pass 1 — insert a clone of node ${vals[i]!} immediately after it: cur.Next = clone, clone.Next = old next. Now slot ${cloneSlot} holds the copy of slot ${origSlot}.`,
      { pass: 1, cur: cloneSlot },
    );
  }

  // Pass 2: assign random pointers. For each original at 2*i, if it has a random
  // to original index r, the clone's random is the node right after that target:
  // cur.Next.Random = cur.Random.Next  ->  slot (2*r + 1).
  emit(
    'PASS2',
    'wire randoms',
    `Pass 2 — wire each clone's Random. Because every clone sits right after its original, the copy of original r is exactly one step past it. So clone.Random = original.Random.Next.`,
    { pass: 2, cur: 0 },
  );
  for (let i = 0; i < n; i++) {
    const origSlot = 2 * i;
    const cloneSlot = 2 * i + 1;
    const r = random[i]!;
    if (r === null || r === undefined) {
      emit(
        'RANDOM',
        `node ${vals[i]!} rand=∅`,
        `Original ${vals[i]!} has no Random pointer, so its clone keeps Random = null. Move two slots forward (skip the clone).`,
        { pass: 2, cur: origSlot },
      );
      continue;
    }
    const targetCloneSlot = 2 * r + 1;
    slots[cloneSlot]!.random = targetCloneSlot;
    randomBySlot[cloneSlot] = targetCloneSlot;
    emit(
      'RANDOM',
      `clone→${vals[r]!}`,
      `Original ${vals[i]!}.Random points at original ${vals[r]!} (slot ${2 * r}). Its clone must point at the COPY of ${vals[r]!}, which is the next slot (${targetCloneSlot}). Set clone.Random = original.Random.Next.`,
      { pass: 2, cur: origSlot, ranSrc: cloneSlot, ranDst: targetCloneSlot },
    );
  }

  // Pass 3: separate the two interleaved lists.
  emit(
    'PASS3',
    'unzip lists',
    `Pass 3 — unzip. Walk the woven chain, detaching every other node so the originals reform their list and the clones form the deep copy. We collect the clone values left to right.`,
    { pass: 3, cur: 0 },
  );
  for (let i = 0; i < n; i++) {
    const origSlot = 2 * i;
    const cloneSlot = 2 * i + 1;
    next[origSlot] = i + 1 < n ? 2 * (i + 1) : null;
    next[cloneSlot] = i + 1 < n ? 2 * (i + 1) + 1 : null;
    cloneVals.push(slots[cloneSlot]!.val);
    emit(
      'SPLIT',
      `take ${vals[i]!}'`,
      `Detach the clone of ${vals[i]!} (slot ${cloneSlot}) into the copy list, and relink original ${vals[i]!}.Next to the following original. Copy list so far: [${cloneVals.join(', ')}].`,
      { pass: 3, cur: cloneSlot, cloneVals: cloneVals.slice() },
    );
  }

  emit(
    'DONE',
    `copied ${n}`,
    `Done — the deep copy [${cloneVals.join(', ')}] is fully detached with its own Next and Random pointers, all in O(n) time and O(1) extra space.`,
    { pass: 3, cloneVals: cloneVals.slice(), done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<CopyListState>) {
  const s = frame.state;
  const values = s.slots.map((sl) => (sl.orig ? `${sl.val}` : `${sl.val}'`));
  const pointers: ArrayPointer[] = [];
  if (s.cur !== null) pointers.push({ i: s.cur, label: 'cur', tone: 'accent', place: 'above' });
  if (s.ranSrc !== null) pointers.push({ i: s.ranSrc, label: 'rnd', tone: 'warn', place: 'below' });
  if (s.ranDst !== null) pointers.push({ i: s.ranDst, label: '→', tone: 'good', place: 'below' });

  const tone = (i: number) => {
    const sl = s.slots[i]!;
    if (s.done) return sl!.orig ? 'dead' : 'found';
    if (i === s.cur) return 'match';
    if (i === s.ranDst) return 'found';
    if (i === s.ranSrc) return 'in-window';
    return sl!.orig ? '' : 'lo';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        Pass <span className="font-mono text-ink">{s.pass}</span> · originals = plain, clones ={' '}
        <span className="font-mono text-ink">v'</span> (lighter)
      </div>
      <ArrayRow values={values} cellTone={tone} pointers={pointers} windowRange={null} />
      {s.ranSrc !== null && s.ranDst !== null && (
        <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
          clone[{s.ranSrc}].Random → slot {s.ranDst} ({values[s.ranDst]!})
        </div>
      )}
      <div className={cn('mt-1 font-mono', s.done ? 'text-good' : 'text-ink3', vizText.base)}>
        copy → [{s.cloneVals.join(', ')}]{!s.done && s.pass < 3 ? ' …building' : ''}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<CopyListState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const curSl = s.cur !== null ? s.slots[s.cur]! : null;
  return (
    <VizInspector>
      <VizStatRow k="pass" v={s.pass} />
      <VizStatRow k="cur slot" v={s.cur ?? '—'} />
      <VizStatRow k="cur node" v={curSl ? `${curSl.val}${curSl.orig ? '' : "'"}` : '—'} />
      <VizStatRow k="random src" v={s.ranSrc ?? '—'} />
      <VizStatRow k="random dst" v={s.ranDst ?? '—'} />
      <VizStatRow k="copy length" v={s.cloneVals.length} />
      <VizStatRow k="copy" v={s.cloneVals.length ? `[${s.cloneVals.join(', ')}]` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-copy-list-with-random-pointer';
export const title = 'Copy List with Random Pointer';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'Values are [1,2], and both randoms aim at the second node. What does the copy do?',
    choices: [
      { label: 'A copy [1, 2] whose randoms both aim at the copy of 2', correct: true },
      { label: '[1, 2] whose randoms still aim at the original 2' },
      { label: 'One node, because both values are copied into the same cell' },
      { label: '[2, 1], because the random targets become the new order' },
    ],
    explain:
      "The weave is 1, 1', 2, 2'. Each clone random steps one past the original target, which is 2'.",
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: "The chain is 1, 1', 2, 2', and both original randoms aim at 2. What is wired next?",
    choices: [
      { label: "1'.Random is 2', and 2'.Random is 2' itself", correct: true },
      { label: "1'.Random is the original 2" },
      { label: "1'.Random is 1', because a random points at its own clone" },
      { label: 'Both clone randoms stay null until the lists are unzipped' },
    ],
    explain:
      "The copy of a random target is the cell immediately after that original. 2 sits just before 2'.",
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after weaving [1,2], what does the chain look like?',
    choices: [
      { label: "1, 1', 2, 2'. The copy of a node is the next cell", correct: true },
      { label: 'The copies already form their own list' },
      { label: 'The original chain is unchanged and the copies sit in a side table' },
      { label: "1, 2, 1', 2'. Both copies were appended at the end" },
    ],
    explain:
      'Pass 1 inserts each clone immediately after its original, before any random is copied.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'Values are [4,4], and the randoms cross. A map keyed by value is used. What is missed?',
    choices: [
      {
        label: 'Two cloned nodes: copy 1’s random points to copy 2, and copy 2’s to 1',
        correct: true,
      },
      { label: 'Nothing. Equal values are the same node, so the two 4s merge' },
      { label: 'Each copy random should point at an original 4' },
      { label: 'The second 4 is a duplicate and should be dropped' },
    ],
    explain:
      'Identity is the node, not the value. Crossing randoms still refer to two different copies.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each node is visited a fixed number of times, and no side table is kept. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n²) time and O(1) space — each random target is searched from head' },
      { label: 'O(n) time and O(n) space — a side table stores every node' },
      { label: 'O(n log n) time and O(1) space — nodes are sorted by value first' },
    ],
    explain:
      'Three passes walk the list. The clones are the output, and the weave uses no extra table.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'cl1',
      label: '[7,13,11,10] rnd→[∅,0,3,2]',
      value: { vals: [7, 13, 11, 10], random: [null, 0, 3, 2] },
    },
    {
      id: 'cl2',
      label: '[1,2] rnd→[1,1]',
      value: { vals: [1, 2], random: [1, 1] },
    },
    {
      id: 'cl3',
      label: '[4,4] rnd→[1,0]',
      value: { vals: [4, 4], random: [1, 0] },
      hint: 'The copy is still two distinct nodes with value 4 whose randoms cross (first → second, second → first). A clone map keyed by value would merge them into one node.',
    },
  ] satisfies SampleInput<CopyListInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CopyListState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    return { ok: s.done, label: `copy [${s.cloneVals.join(',')}]` };
  },
};
