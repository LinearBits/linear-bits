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
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface KGroupInput {
  values: number[];
  k: number;
}

interface KGroupState {
  // Current order of the chain, including the leading dummy at index 0.
  // chain[0]! is always the dummy (shown as 'D').
  chain: (number | string)[];
  nodeIds: number[]; // stable ids; 0 is the dummy, input node i uses id i+1
  nodeValues: (number | string)[]; // immutable value indexed by stable node id
  chainIds: number[]; // current left-to-right order of stable node ids, including dummy
  next: (number | null)[]; // live Next target indexed by stable node id
  head: number | null; // live list head id (dummy.Next)
  k: number;
  // Pointer indices into `chain` (or null when not applicable).
  groupPrev: number | null; // node before the group being processed
  kth: number | null; // kth node of the current group (the new group head)
  groupNext: number | null; // first node after the group (reversal sentinel)
  prev: number | null; // reversal: prev finger
  cur: number | null; // reversal: cur finger
  done: boolean;
}

const DUMMY = 'D';

function record({ values, k }: KGroupInput): Frame<KGroupState>[] {
  const nodeValues: (number | string)[] = [DUMMY, ...values];
  const nodeIds = nodeValues.map((_, id) => id);
  const chainIds = nodeIds.slice();
  const valuesInOrder = (): (number | string)[] => chainIds.map((id) => nodeValues[id]!);
  const nextById = (): (number | null)[] => {
    const next = new Array<number | null>(nodeIds.length).fill(null);
    chainIds.forEach((id, index) => {
      next[id] = index + 1 < chainIds.length ? chainIds[index + 1]! : null;
    });
    return next;
  };

  const { emit, frames } = createPrepRecorder<KGroupState>(() => ({
    chain: valuesInOrder(),
    nodeIds: nodeIds.slice(),
    nodeValues: nodeValues.slice(),
    chainIds: chainIds.slice(),
    next: nextById(),
    head: chainIds[1] ?? null,
    k,
    groupPrev: null,
    kth: null,
    groupNext: null,
    prev: null,
    cur: null,
    done: false,
  }));

  emit(
    'INIT',
    `k=${k}`,
    `Reverse Nodes in k-Group: walk the list and reverse every block of ${k} consecutive nodes, leaving any final block shorter than ${k} untouched. A dummy node (D) sits before the head so the first group has a stable predecessor.`,
    { groupPrev: 0 },
  );

  // groupPrev is the index (into chain) of the node before the current group.
  let groupPrev = 0;

  for (;;) {
    // Walk k steps from groupPrev to find the kth node of this group.
    let kth = groupPrev;
    let broke = false;
    let remaining = 0;
    for (let i = 0; i < k; i++) {
      kth += 1;
      if (kth >= chainIds.length) {
        remaining = i;
        emit(
          'COUNT',
          `step ${i + 1}/${k}: nil`,
          `Counting out a group of ${k}: step ${i + 1} runs off the end of the list (nil), so only ${i} node(s) remain after the anchor.`,
          { groupPrev, kth },
        );
        broke = true;
        break;
      }
      emit(
        'COUNT',
        `step ${i + 1}/${k}`,
        `Counting out a group of ${k}: advance ${i + 1} node(s) past the anchor, to ${nodeValues[chainIds[kth]!]!}.${i + 1 === k ? ' That is the kth node — the head of this block once it is reversed.' : ''}`,
        { groupPrev, kth },
      );
    }
    if (broke) {
      emit(
        'STOP',
        'tail < k',
        values.length === 0
          ? `The list is empty: dummy.next is nil, so there is no group to reverse. Return dummy.next (nil).`
          : remaining === 0
          ? `No nodes remain after the anchor, so every node sat in a complete group of ${k}. Return dummy.next — the list is fully processed.`
          : `Only ${remaining} node(s) remain after the anchor — fewer than ${k} — so this leftover tail keeps its original order. Return dummy.next — the list is fully processed.`,
        { groupPrev, done: true },
        'good',
      );
      break;
    }

    // groupNext is the node right after the kth node.
    const groupNext = kth + 1 < chainIds.length ? kth + 1 : null;
    emit(
      'GROUP',
      `[${groupPrev + 1}..${kth}]`,
      `Found a full group: nodes at positions ${groupPrev + 1}..${kth}. The node after it (groupNext) is the sentinel that tells us when reversal is done.`,
      { groupPrev, kth, groupNext },
    );

    // Reverse the block chain[groupPrev+1 .. kth] the way the Go does: prev starts at
    // groupNext and cur at the group head; each node's next is pointed back at prev.
    // The array order is flipped once the whole block has been relinked.
    const start = groupPrev + 1;
    const end = kth; // inclusive
    const nameAt = (pos: number | null): string =>
      pos === null ? 'nil' : `${nodeValues[chainIds[pos]!]!}`;
    for (let pos = start; pos <= end; pos++) {
      const prevPos = pos === start ? groupNext : pos - 1;
      const savedPos = pos < end ? pos + 1 : groupNext;
      emit(
        'REVERSE',
        `${nameAt(pos)}→${nameAt(prevPos)}`,
        `Relink ${nameAt(pos)}: save its next (${nameAt(savedPos)}), point ${nameAt(pos)}.next back at prev (${nameAt(prevPos)}${pos === start ? ', which starts at groupNext' : ''}), then prev = ${nameAt(pos)} and cur = ${nameAt(savedPos)}.`,
        { groupPrev, kth, groupNext, cur: pos, prev: prevPos },
      );
    }
    chainIds.splice(start, end - start + 1, ...chainIds.slice(start, end + 1).reverse());

    emit(
      'RELINK',
      `head→${nodeValues[chainIds[start]!]!}`,
      `Group reversed. The anchor now points at the old kth node (value ${nodeValues[chainIds[start]!]!}), and the old group head (value ${nodeValues[chainIds[end]!]!}) becomes the anchor for the next group.`,
      { groupPrev, kth, groupNext, prev: end },
    );

    // In Go, groupPrev advances to the tail of the just-reversed group, which
    // is now at index `end` (the old head, now last in the block).
    groupPrev = end;
  }

  return frames;
}

function View({ frame }: PluginViewProps<KGroupState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.groupPrev !== null)
    pointers.push({ i: s.groupPrev, label: 'gPrev', tone: 'accent', place: 'above' });
  if (s.kth !== null && s.kth < s.chain.length)
    pointers.push({ i: s.kth, label: 'kth', tone: 'warn', place: 'above' });
  if (s.groupNext !== null)
    pointers.push({ i: s.groupNext, label: 'gNext', tone: 'bad', place: 'below' });
  if (s.cur !== null) pointers.push({ i: s.cur, label: 'cur', tone: 'good', place: 'below' });
  if (s.prev !== null && s.prev !== s.groupNext)
    pointers.push({ i: s.prev, label: 'prev', tone: 'warn', place: 'below' });

  const inGroup = (i: number) =>
    s.groupPrev !== null &&
    s.kth !== null &&
    i > s.groupPrev &&
    i <= s.kth &&
    s.kth < s.chain.length;
  const tone = (i: number) => {
    if (i === 0) return '';
    if (s.done) return 'found';
    if (inGroup(i)) return 'match';
    return '';
  };

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        k = <span className="font-mono text-ink">{s.k}</span> · D = dummy head
      </div>
      <ArrayRow values={s.chain} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        → {s.chain.filter((_, i) => i > 0).join(' → ')}
      </div>
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          final: [{s.chain.filter((_, i) => i > 0).join(', ')}]
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<KGroupState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (i: number | null) =>
    i !== null && i >= 0 && i < s.chain.length ? `${s.chain[i]!}@${i}` : '—';
  return (
    <VizInspector>
      <VizStatRow k="k" v={s.k} />
      <VizStatRow k="groupPrev" v={at(s.groupPrev)} />
      <VizStatRow k="kth" v={at(s.kth)} />
      <VizStatRow k="groupNext" v={at(s.groupNext)} />
      <VizStatRow k="prev / cur" v={`${at(s.prev)} / ${at(s.cur)}`} />
      <VizStatRow k="chain" v={s.chain.filter((_, i) => i > 0).join(' ')} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-reverse-nodes-in-k-group';
export const title = 'Reverse Nodes in k-Group';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-linked-lists-reverse-nodes-in-k-group');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'kg1', label: '[1,2,3,4,5], k=2', value: { values: [1, 2, 3, 4, 5], k: 2 } },
    { id: 'kg2', label: '[1,2,3,4,5], k=3', value: { values: [1, 2, 3, 4, 5], k: 3 } },
    {
      id: 'kg3',
      label: '[1,2,3,4,5,6], k=3 (no leftover)',
      value: { values: [1, 2, 3, 4, 5, 6], k: 3 },
      hint: 'Expected [3,2,1,6,5,4]: 6 is a multiple of 3, so the last group ends exactly at the tail and must be reversed too. Stopping when a group reaches the end of the list leaves [3,2,1,4,5,6].',
    },
    {
      id: 'kg4',
      label: 'empty list, k=2',
      value: { values: [], k: 2 },
      hint: 'Expected an empty list (null): the very first count step from the dummy already reads nil, so no group is formed and dummy.next — still null — is returned. Code that touches head.next first crashes here.',
    },
  ] satisfies SampleInput<KGroupInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1]?.state as KGroupState | undefined;
    const got = last ? last.chain.filter((_, i) => i > 0) : [];
    return { ok: true, label: `[${got.join(',')}]` };
  },
};
