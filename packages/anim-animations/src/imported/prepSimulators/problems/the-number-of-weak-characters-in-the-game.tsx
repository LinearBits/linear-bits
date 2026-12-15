import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { ArrayBars, type BarTone } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { cn } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

type Pair = [number, number]; // [attack, defense]

interface WeakInput {
  properties: Pair[];
}

interface WeakState {
  props: Pair[]; // current ordering (bars show attack, label shows defense)
  phase: 'sort' | 'sweep';
  // sort phase
  cmpA: number | null; // index being compared / inserted
  cmpB: number | null; // neighbour it is compared against
  sortedFrom: number; // indices >= this are locked in final order
  // sweep phase
  cur: number | null; // index under the sweep cursor
  maxDef: number; // running max defense seen so far
  weakIdx: boolean[]; // marks which characters were classified weak
  cnt: number;
  done: boolean;
}

function attackOf(p: Pair): number {
  return p[0]!;
}
function defenseOf(p: Pair): number {
  return p[1]!;
}

function record({ properties }: WeakInput): Frame<WeakState>[] {
  const props: Pair[] = properties.map((p) => [p[0]!, p[1]!] as Pair);
  const n = props.length;
  const weakIdx = new Array<boolean>(n).fill(false);
  const { emit, frames } = createPrepRecorder<WeakState>(() => ({
    props: props.map((p) => [p[0]!, p[1]!] as Pair),
    phase: 'sort',
    cmpA: null,
    cmpB: null,
    sortedFrom: n,
    cur: null,
    maxDef: 0,
    weakIdx: weakIdx.slice(),
    cnt: 0,
    done: false,
  }));

  emit(
    'INIT',
    `n=${n}`,
    `Weak Characters: a character is weak if some OTHER character has strictly greater attack AND strictly greater defense. We sort by attack descending (ties by defense ascending), then sweep once tracking the largest defense seen so far.`,
    { phase: 'sort', sortedFrom: n },
  );

  // Sort by attack desc, ties by defense asc — implemented as an explicit
  // selection sort so every comparison/placement can be a teaching frame.
  const less = (a: Pair, b: Pair): boolean => {
    if (attackOf(a) === attackOf(b)) return defenseOf(a) < defenseOf(b);
    return attackOf(a) > attackOf(b);
  };

  for (let i = 0; i < n; i++) {
    let best = i;
    emit(
      'SELECT',
      `slot ${i}`,
      `Filling sorted slot ${i}: scan the unsorted tail to find the character that should come first (highest attack; on an attack tie, lowest defense).`,
      { phase: 'sort', cmpA: best, sortedFrom: i },
    );
    for (let j = i + 1; j < n; j++) {
      emit(
        'COMPARE',
        `${j} vs best`,
        `Compare candidate ${j} (atk ${attackOf(props[j]!)}, def ${defenseOf(props[j]!)}) against the current best ${best} (atk ${attackOf(props[best]!)}, def ${defenseOf(props[best]!)}). "Comes first" = higher attack, or equal attack with lower defense.`,
        { phase: 'sort', cmpA: best, cmpB: j, sortedFrom: i },
      );
      if (less(props[j]!, props[best]!)) {
        best = j;
        emit(
          'NEWBEST',
          `best=${j}`,
          `Character ${j} ranks ahead, so it becomes the new best candidate for slot ${i}.`,
          { phase: 'sort', cmpA: best, cmpB: j, sortedFrom: i },
        );
      }
    }
    if (best !== i) {
      const tmp = props[i]!;
      props[i]! = props[best]!;
      props[best]! = tmp;
      emit(
        'SWAP',
        `${i}<->${best}`,
        `Swap the winner into slot ${i}. Now positions 0…${i} are locked in attack-descending order.`,
        { phase: 'sort', cmpA: i, cmpB: best, sortedFrom: i },
      );
    } else {
      emit(
        'PLACE',
        `slot ${i} set`,
        `Character ${i} is already the best remaining, so slot ${i} is locked. Positions 0…${i} are now sorted.`,
        { phase: 'sort', cmpA: i, sortedFrom: i },
      );
    }
  }

  emit(
    'SORTED',
    'sorted',
    `Sorted by attack descending (ties: defense ascending). Now sweep left to right. Every character to the left attacks at least as hard, and the equal-attack ones to the left have defense no higher than the current one (that is what the tie order buys), so a defense below the max defense already seen must come from a strictly stronger attacker — the character is weak.`,
    { phase: 'sweep', sortedFrom: 0, cur: null, maxDef: 0 },
  );

  let maxDef = 0;
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    const def = defenseOf(props[i]!);
    const who = `[${attackOf(props[i]!)},${def}] (sorted position ${i})`;
    if (def < maxDef) {
      weakIdx[i]! = true;
      cnt++;
      emit(
        'WEAK',
        `weak (def ${def} < ${maxDef})`,
        `${who} has defense ${def}, below the running maxDef ${maxDef}. The character that set maxDef sits to the left with strictly higher attack (an equal attack would have defense ≤ ${def}) and strictly higher defense, so this character is WEAK. Count = ${cnt}.`,
        { phase: 'sweep', sortedFrom: 0, cur: i, maxDef, weakIdx: weakIdx.slice(), cnt },
        'bad',
      );
    } else {
      const previous = maxDef;
      maxDef = def;
      emit(
        'MAXDEF',
        `maxDef=${maxDef}`,
        `${who} has defense ${def} ≥ maxDef ${previous}, so no character to its left beats it on defense and none to its right beats it on attack — it is NOT weak. ${previous === maxDef ? `maxDef stays ${maxDef}` : `Raise maxDef to ${maxDef}`}.`,
        { phase: 'sweep', sortedFrom: 0, cur: i, maxDef, weakIdx: weakIdx.slice(), cnt },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `${cnt} weak`,
    `Sweep complete. ${cnt} character${cnt === 1 ? ' is' : 's are'} weak. Time O(n log n) for the sort, then O(1) extra space for the sweep.`,
    { phase: 'sweep', sortedFrom: 0, cur: null, maxDef, weakIdx: weakIdx.slice(), cnt, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<WeakState>) {
  const s = frame.state;
  const tone = (i: number): BarTone => {
    if (s.phase === 'sweep') {
      if (s.weakIdx[i]!) return 'swap'; // weak — flagged
      if (s.cur === i) return 'pivot'; // cursor
      if (s.cur !== null && i < s.cur) return 'sorted'; // already kept (set maxDef)
      return 'idle';
    }
    // sort phase
    if (i < s.sortedFrom) return 'sorted';
    if (s.cmpA === i) return 'pivot';
    if (s.cmpB === i) return 'compare';
    return 'idle';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        bar height = <span className="font-mono text-ink">attack</span>, number under bar ={' '}
        <span className="font-mono text-ink">defense</span>
        {s.phase === 'sweep' && (
          <>
            {' · '}maxDef = <span className="font-mono text-ink">{s.maxDef}</span>
            {' · '}weak = <span className="font-mono text-bad">{s.cnt}</span>
          </>
        )}
      </div>
      <ArrayBars values={s.props.map(attackOf)} tone={tone} label={(i) => defenseOf(s.props[i]!)} />
      <div className={cn(vizText.sm, 'text-ink3')}>
        {s.phase === 'sort'
          ? 'sorting by attack ↓ (ties: defense ↑)'
          : 'sweeping left→right · violet = weak, green = sets maxDef'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<WeakState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const at = (i: number | null) =>
    i !== null && i >= 0 && i < s.props.length
      ? `(${attackOf(s.props[i]!)}, ${defenseOf(s.props[i]!)})`
      : '—';
  return (
    <VizInspector>
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="cursor i" v={s.phase === 'sweep' ? (s.cur ?? '—') : (s.cmpA ?? '—')} />
      <VizStatRow k="char[i] (atk,def)" v={s.phase === 'sweep' ? at(s.cur) : at(s.cmpA)} />
      <VizStatRow k="maxDef" v={s.phase === 'sweep' ? s.maxDef : '—'} />
      <VizStatRow k="weak count" v={s.cnt} />
    </VizInspector>
  );
}

export const manifestId = 'prep-sorting-the-number-of-weak-characters-in-the-game';
export const title = 'The Number of Weak Characters in the Game';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-sorting-the-number-of-weak-characters-in-the-game');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'wc1',
      label: '[[1,5],[10,4],[4,3]]',
      value: {
        properties: [
          [1, 5],
          [10, 4],
          [4, 3],
        ] as Pair[],
      },
    },
    {
      id: 'wc2',
      label: '[[2,2],[3,3]]',
      value: {
        properties: [
          [2, 2],
          [3, 3],
        ] as Pair[],
      },
    },
    {
      id: 'wc3',
      label: '[[1,1],[2,2],[2,1],[1,2]]',
      value: {
        properties: [
          [1, 1],
          [2, 2],
          [2, 1],
          [1, 2],
        ] as Pair[],
      },
      hint: 'Answer 1: only [1,1] is weak (beaten by [2,2]). [2,1] shares attack 2 with [2,2] and [1,2] shares defense 2 with it, so neither is weak; sweeping the attack-2 tie as [2,2] before [2,1], or counting defense <= maxDef, reports 2.',
    },
  ] satisfies SampleInput<WeakInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as WeakState | undefined;
    const cnt = s?.cnt ?? 0;
    return { ok: true, label: `${cnt} weak` };
  },
};
