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

interface DetectLoopInput {
  /** Node values, laid out left→right as the chain. */
  values: number[];
  /**
   * Index the tail's Next points back to. -1 means no loop (null tail).
   * Must be in [0, values.length-1] when set.
   */
  loopAt: number;
}

type Phase = 'init' | 'race' | 'reset' | 'walk' | 'done';

interface DetectLoopState {
  values: number[];
  loopAt: number; // where the chain reconnects (-1 = none)
  slow: number | null; // current slow index
  fast: number | null; // current fast index
  phase: Phase;
  entry: number | null; // detected loop-entry index
  hasLoop: boolean | null; // null until decided
  done: boolean;
}

/**
 * Faithful re-implementation of the Go detectLoop (Floyd cycle).
 * The list is a value array; `next(i)` follows the chain, wrapping the tail
 * back to `loopAt` when a loop exists, else returning null past the end.
 */
function record({ values, loopAt }: DetectLoopInput): Frame<DetectLoopState>[] {
  const n = values.length;

  const next = (i: number | null): number | null => {
    if (i === null) return null;
    if (i < n - 1) return i + 1;
    // i is the tail
    return loopAt >= 0 ? loopAt : null;
  };

  const { emit, frames } = createPrepRecorder<DetectLoopState>(() => ({
    values,
    loopAt,
    slow: null,
    fast: null,
    phase: 'init',
    entry: null,
    hasLoop: null,
    done: false,
  }));

  if (n === 0) {
    emit(
      'INIT',
      'empty',
      'The list is empty, so there is nothing to traverse — no loop.',
      {
        phase: 'done',
        hasLoop: false,
        done: true,
      },
      'bad',
    );
    return frames;
  }

  emit(
    'INIT',
    'slow=fast=head',
    'Slow steps once and fast steps twice until they meet. Reset one to the head and walk both one step at a time to the loop entry.',
    { slow: 0, fast: 0, phase: 'race' },
  );

  let slow: number | null = 0;
  let fast: number | null = 0;

  // for (fast != nil && fast.Next != nil)
  while (fast !== null && next(fast) !== null) {
    slow = next(slow);
    fast = next(next(fast));
    emit(
      'STEP',
      `slow=${slow}, fast=${fast}`,
      `Advance: slow steps once to value ${slow !== null ? values[slow]! : '∅'} (index ${slow}), ${fast !== null ? `fast steps twice to value ${values[fast]!} (index ${fast})` : 'fast steps twice and runs off the end (null)'}. Check whether they now sit on the same node.`,
      { slow, fast, phase: 'race' },
    );

    if (slow === fast) {
      emit(
        'MEET',
        `meet@${slow}`,
        `Slow and fast collide at index ${slow} (value ${slow !== null ? values[slow]! : '∅'}) — that proves a loop exists. Now reset slow to the head and advance both by 1; they will meet again exactly at the loop entry.`,
        { slow, fast, phase: 'reset', hasLoop: true },
        'good',
      );

      slow = 0;
      emit(
        'RESET',
        'slow=head',
        slow === fast
          ? `Reset slow back to the head (index 0). Fast is parked at the meeting point, which is the head itself, so the two already coincide: the loop starts at the head.`
          : `Reset slow back to the head (index 0). Fast stays parked at the meeting point. From here both pointers move one step at a time.`,
        { slow, fast, phase: 'walk', hasLoop: true },
      );

      // for slow != fast
      while (slow !== fast) {
        slow = next(slow);
        fast = next(fast);
        emit(
          'WALK',
          `slow=${slow}, fast=${fast}`,
          slow === fast
            ? `Walk in lockstep: slow → index ${slow}, fast → index ${fast}. They now stand on the same node, so the walk stops.`
            : `Walk in lockstep: slow → index ${slow}, fast → index ${fast}. They are still apart, so keep advancing both by one.`,
          { slow, fast, phase: 'walk', hasLoop: true },
        );
      }

      emit(
        'ENTRY',
        `entry@${slow}`,
        `slow and fast meet again at index ${slow} (value ${slow !== null ? values[slow]! : '∅'}) — that is the start of the loop. Return this node.`,
        { slow, fast, phase: 'done', hasLoop: true, entry: slow, done: true },
        'good',
      );
      return frames;
    }
  }

  emit(
    'NULL',
    'fast hit end',
    `Fast reached the end of the list (a null Next) without ever meeting slow. A list with a loop never ends, so this list has no cycle — return null.`,
    { slow, fast, phase: 'done', hasLoop: false, done: true },
    'bad',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DetectLoopState>) {
  const s = frame.state;
  const pointers: ArrayPointer[] = [];
  if (s.slow !== null) pointers.push({ i: s.slow, label: 'slow', tone: 'accent', place: 'above' });
  if (s.fast !== null) pointers.push({ i: s.fast, label: 'fast', tone: 'warn', place: 'below' });

  const tone = (i: number) => {
    if (s.entry !== null && i === s.entry) return 'found';
    if (s.slow === i && s.fast === i) return 'match';
    return '';
  };

  const chainHint = s.values.map((v) => `${v}`).join(' → ');
  const loopTail =
    s.loopAt >= 0 ? ` ↺ back to index ${s.loopAt} (value ${s.values[s.loopAt]!})` : ' → ∅';

  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        chain: <span className="font-mono text-ink">{chainHint}</span>
        <span className="font-mono text-ink2">{loopTail}</span>
      </div>
      <ArrayRow values={s.values} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1', vizText.sm, 'text-ink3')}>
        phase: <span className="font-mono text-ink">{s.phase}</span>
        {s.hasLoop !== null && (
          <>
            {' · '}loop ={' '}
            <span className={cn('font-mono', s.hasLoop ? 'text-good' : 'text-ink')}>
              {s.hasLoop ? 'yes' : 'no'}
            </span>
          </>
        )}
      </div>
      {s.entry !== null && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → loop entry at index {s.entry} (value {s.values[s.entry]!})
        </div>
      )}
      {s.done && s.hasLoop === false && (
        <div className={cn('mt-1 font-mono text-ink2', vizText.base)}>→ no loop (null)</div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<DetectLoopState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (i: number | null) => (i !== null ? `${i} (=${s.values[i]!})` : '—');
  return (
    <VizInspector>
      <VizStatRow k="len" v={s.values.length} />
      <VizStatRow k="loopAt" v={s.loopAt >= 0 ? s.loopAt : 'none'} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="slow" v={at(s.slow)} />
      <VizStatRow k="fast" v={at(s.fast)} />
      <VizStatRow k="has loop" v={s.hasLoop === null ? '…' : s.hasLoop ? 'yes' : 'no'} />
      <VizStatRow k="entry" v={s.entry !== null ? at(s.entry) : s.done ? 'none' : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-linked-lists-detect-loop';
export const title = 'Detect loop';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The list is [1,2,3,4,5], and the tail points back at index 1. Where does the loop start?',
    choices: [
      { label: 'The node of value 2. The runners first meet at index 4, value 5', correct: true },
      { label: 'The node of value 5. The first meeting is the loop entry' },
      { label: 'Null. A list that revisits 2 has no loop' },
      { label: 'The node of value 1. The head is always the entry' },
    ],
    explain:
      'Slow and fast first collide on 5. One pointer returns to 1, and one lockstep step brings both to 2.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt:
      'Slow is at value 1 and fast is at value 5, and the tail points at index 1. What is the next meeting?',
    choices: [
      { label: 'Both step once and meet on value 2', correct: true },
      { label: 'Fast steps twice and they meet on value 3' },
      { label: 'They meet on value 3, the node after the tail target' },
      { label: 'They meet on value 5 again' },
    ],
    explain: 'From the head, one step lands on 2. From the tail, the loop link also lands on 2.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'Just after slow and fast collide on [1,2,3,4,5] and slow is reset, where do they stand?',
    choices: [
      { label: 'Slow is at value 1, and fast is still at index 4, value 5', correct: true },
      { label: 'Both are at value 2. The reset moves both of them' },
      { label: 'Fast is back at the head, and slow stays on the meeting point' },
      { label: 'The walk is already finished. The first meeting is the answer' },
    ],
    explain:
      'Only the pointer that will walk the stem returns to the head. The other stays where the collision happened.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The list is [1,2,3], the tail points at the head, and the second phase steps before it compares. What is missed?',
    choices: [
      {
        label: 'Cycle entry is node 1; compare at the head once slow and fast meet',
        correct: true,
      },
      { label: 'Nothing. Stepping once first correctly returns value 2' },
      { label: 'The answer is null. A loop that includes the head is not a loop' },
      { label: 'The entry is value 3, the tail' },
    ],
    explain:
      'The first collision is the head itself. Comparing before the lockstep walk reports value 1; stepping first reports value 2.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Slow steps once, fast steps twice, then both step once until they meet. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n) time and O(n) space — every visited node is stored' },
      { label: 'O(n²) time and O(1) space — every pair of nodes is checked' },
      { label: 'O(1) time and O(1) space — only the head is inspected' },
    ],
    explain:
      'Two pointers are enough. Each step moves forward, and fast falls off the end when there is no loop.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'dl1',
      label: '[1,2,3,4,5] ↺ idx 1',
      value: { values: [1, 2, 3, 4, 5], loopAt: 1 },
    },
    {
      id: 'dl2',
      label: '[1,2,3,4] no loop',
      value: { values: [1, 2, 3, 4], loopAt: -1 },
    },
    {
      id: 'dl3',
      label: '[1,2,3] ↺ idx 0',
      value: { values: [1, 2, 3], loopAt: 0 },
      hint: 'The whole list is the loop, so the entry is the head (value 1): the runners first meet at the head, and phase two must compare before stepping or it returns node 2.',
    },
  ] satisfies SampleInput<DetectLoopInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DetectLoopState | undefined;
    if (!s) return { ok: false, label: 'no frames' };
    if (s.entry !== null) {
      return { ok: true, label: `loop entry @ ${s.entry} (val ${s.values[s.entry]!})` };
    }
    return { ok: s.hasLoop === false, label: 'no loop' };
  },
};
