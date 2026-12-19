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

interface WordCountInput {
  startWords: string[];
  targetWords: string[];
}

interface WordCountState {
  startWords: string[];
  targetWords: string[];
  startMasks: number[]; // bitmask set built from startWords
  ti: number | null; // index of the target word being examined
  chars: string[]; // current target word split into characters
  mask: number | null; // full bitmask of the current target word
  ci: number | null; // index of the character we try to remove
  probe: number | null; // mask with chars[ci]! removed (mask ^ bit)
  hit: boolean; // did this probe land in the start set?
  matched: boolean[]; // per-target-word: did it become obtainable?
  count: number; // running count of obtainable target words
  done: boolean;
}

const toBitmask = (w: string): number => {
  let mask = 0;
  for (const c of w) mask |= 1 << (c.charCodeAt(0) - 97);
  return mask;
};

const maskToLetters = (mask: number): string => {
  let out = '';
  for (let b = 0; b < 26; b++) if (mask & (1 << b)) out += String.fromCharCode(97 + b);
  return out || '∅';
};

function record({ startWords, targetWords }: WordCountInput): Frame<WordCountState>[] {
  const startMasks = startWords.map(toBitmask);
  const set = new Set<number>(startMasks);
  const matched = new Array<boolean>(targetWords.length).fill(false);
  let count = 0;

  const { emit, frames } = createPrepRecorder<WordCountState>(() => ({
    startWords,
    targetWords,
    startMasks,
    ti: null,
    chars: [],
    mask: null,
    ci: null,
    probe: null,
    hit: false,
    matched: matched.slice(),
    count,
    done: false,
  }));

  emit(
    'INIT',
    `${startWords.length} start, ${targetWords.length} target`,
    'Store each start word by its letters. Drop one letter from a target and look for the rest. A target counts once, even when two drops would hit. Order does not matter.',
    {},
  );

  for (let ti = 0; ti < targetWords.length; ti++) {
    const w = targetWords[ti]!;
    const chars = w!.split('');
    const mask = toBitmask(w!);
    emit(
      'TARGET',
      `"${w}"`,
      `Target "${w}" has mask {${maskToLetters(mask)}}. Try removing each letter in turn and look the smaller mask up in the start set.`,
      { ti, chars, mask },
    );

    let found = false;
    for (let ci = 0; ci < chars.length; ci++) {
      const bit = 1 << (chars[ci]!.charCodeAt(0) - 97);
      const probe = mask ^ bit;
      const hit = set.has(probe);
      emit(
        hit ? 'MATCH' : 'PROBE',
        hit ? `drop '${chars[ci]!}' ✓` : `drop '${chars[ci]!}'`,
        hit
          ? `Removing '${chars[ci]!}' gives mask {${maskToLetters(probe)}}, which IS a start word. So "${w}" can be built by adding '${chars[ci]!}' — count it and stop scanning this word.`
          : `Removing '${chars[ci]!}' gives mask {${maskToLetters(probe)}}, not in the start set. Keep trying other letters.`,
        { ti, chars, mask, ci, probe, hit },
        hit ? 'good' : undefined,
      );
      if (hit) {
        found = true;
        matched[ti]! = true;
        count++;
        break;
      }
    }

    if (!found) {
      emit(
        'NONE',
        `"${w}" no`,
        `No single-letter removal of "${w}" matched a start word, so it is not obtainable. Move to the next target.`,
        { ti, chars, mask },
        'bad',
      );
    }
  }

  emit(
    'DONE',
    `count = ${count}`,
    `Every target word checked. ${count} of ${targetWords.length} target word${targetWords.length === 1 ? '' : 's'} can be formed by adding one letter to some start word.`,
    { done: true, count },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<WordCountState>) {
  const s = frame.state;
  const cells = s.chars.length ? s.chars : ['—'];
  const pointers: ArrayPointer[] = [];
  if (s.ci !== null && s.chars.length) {
    pointers.push({ i: s.ci, label: 'drop', tone: s.hit ? 'good' : 'accent', place: 'above' });
  }
  const tone = (i: number) => {
    if (!s.chars.length) return '';
    if (s.hit && s.ci === i) return 'found';
    if (s.ci === i) return 'match';
    return '';
  };
  const probeLetters =
    s.probe !== null
      ? s.probe === 0
        ? '∅'
        : (() => {
            let out = '';
            for (let b = 0; b < 26; b++)
              if (s.probe! & (1 << b)) out += String.fromCharCode(97 + b);
            return out;
          })()
      : null;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        start set:{' '}
        <span className="font-mono text-ink">{s.startWords.map((w) => `"${w}"`).join(', ')}</span>
      </div>
      <div className={cn('mt-1', vizText.sm, 'text-ink3')}>
        target{s.ti !== null ? ` ${s.ti + 1}/${s.targetWords.length}` : ''}:{' '}
        <span className="font-mono text-ink">
          {s.ti !== null ? `"${s.targetWords[s.ti]!}"` : '—'}
        </span>
      </div>
      <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={null} />
      {probeLetters !== null && (
        <div className={cn('mt-1 font-mono', vizText.sm, s.hit ? 'text-good' : 'text-ink3')}>
          probe mask = {'{'}
          {probeLetters}
          {'}'} {s.hit ? '→ in start set ✓' : '→ not found'}
        </div>
      )}
      <div className={cn('mt-1 font-mono', vizText.base, 'text-ink')}>count = {s.count}</div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<WordCountState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="start words" v={s.startWords.length} />
      <VizStatRow k="target words" v={s.targetWords.length} />
      <VizStatRow k="ti (target idx)" v={s.ti ?? '—'} />
      <VizStatRow k="target" v={s.ti !== null ? `"${s.targetWords[s.ti]!}"` : '—'} />
      <VizStatRow k="drop char" v={s.ci !== null && s.chars[s.ci]! ? `'${s.chars[s.ci]!}'` : '—'} />
      <VizStatRow k="probe in set?" v={s.ci === null ? '—' : s.hit ? 'yes' : 'no'} />
      <VizStatRow k="count" v={s.count} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-count-words-obtained-after-adding-a-letter';
export const title = 'Count Words Obtained After Adding a Letter';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'Starts are ant, act, tack. Targets are tack, act, acti. How many targets count?',
    choices: [
      {
        label: '2. tack drops k to act, and acti drops i to act. act matches nothing',
        correct: true,
      },
      { label: '3. act counts because it is already a start word' },
      { label: '1. Only acti is longer than every start word' },
      { label: '0. Rearranging letters is not allowed' },
    ],
    explain:
      'A target must be one letter longer than some start word, in any order. act is the same length as act.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'The starts are stored, and the targets are tack, act, acti. What is counted?',
    choices: [
      {
        label: '"tack" (drop k) and "acti" (drop i) match; "act" fails, so return 2',
        correct: true,
      },
      { label: 'tack by dropping t, leaving ack' },
      { label: 'act by dropping t, leaving ac' },
      { label: 'All three, because each shares letters with act' },
    ],
    explain: 'The remainder after one drop must be a whole start word. ack and ac are not.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just before checking tack, what is stored?',
    choices: [
      { label: 'ant, act, and tack. The count is still 0', correct: true },
      { label: 'tack is already counted because it appears in both lists' },
      { label: 'Only the shortest start word' },
      { label: 'Nothing. The start list is the answer' },
    ],
    explain:
      'The start words are stored before any target is checked. Sharing a word does not count it.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'Starts are ab and bc, and the only target is cab. Both a drop of c and a drop of a hit. What is missed?',
    choices: [
      { label: 'The target counts once. The scan stops at the first hit', correct: true },
      { label: 'Nothing. Both successful drops are counted, so the answer is 2' },
      { label: 'cab is not a rearrangement of one start word, so the answer is 0' },
      { label: 'Only a letter added at the end can count' },
    ],
    explain:
      'The first hit stops the scan of that target. A second way to add a letter does not add another count.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each target tries each of its letters once, and the start words are stored. What is the cost?',
    choices: [
      { label: 'O(n·26) time and O(n) space', correct: true },
      { label: 'O(n²) time and O(n) space — compare every start word with every target' },
      { label: 'O(n·26) time and O(n·26) space — every drop is stored' },
      { label: 'O(n) time and O(1) space — one drop decides every target' },
    ],
    explain:
      'A word has at most 26 distinct letters. The start set holds one entry per start word.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'cw1',
      label: 'start[ant,act,tack] → 2',
      value: { startWords: ['ant', 'act', 'tack'], targetWords: ['tack', 'act', 'acti'] },
    },
    {
      id: 'cw2',
      label: 'start[ab,a] → 1',
      value: { startWords: ['ab', 'a'], targetWords: ['abc', 'abcd'] },
    },
    {
      id: 'cw3',
      label: 'start[ab,bc], target[cab] → 1',
      value: { startWords: ['ab', 'bc'], targetWords: ['cab'] },
      hint: 'Expected 1: "cab" can drop c to reach ab or drop a to reach bc, but a target counts once, so stop at the first hit.',
    },
  ] satisfies SampleInput<WordCountInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as WordCountState | undefined;
    const v = s?.count ?? 0;
    return { ok: true, label: `${v} word${v === 1 ? '' : 's'}` };
  },
};
