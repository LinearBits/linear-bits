import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder, mergeState } from '@linear-anim/runtime';
import { ArrayRow, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
  VizStage,
  RailStack,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface CustomSortInput {
  order: string;
  s: string;
}

interface CountEntry {
  ch: string;
  n: number;
}

interface CustomSortState {
  order: string;
  s: string;
  counts: CountEntry[]; // remaining count for every distinct char (in stable display order)
  phase: 'init' | 'count' | 'order' | 'tail' | 'done';
  orderIdx: number | null; // index into `order` currently being emitted
  takeChar: string | null; // char just appended to result this step
  result: string;
  done: boolean;
}

const idx = (ch: string) => ch.charCodeAt(0) - 97;

function record({ order, s }: CustomSortInput): Frame<CustomSortState>[] {
  const cnt = new Array<number>(26).fill(0);
  // Stable display order of distinct chars: order chars first, then any leftover chars from s.
  const display: string[] = [];
  const seen = new Set<string>();
  for (const c of order) {
    if (!seen.has(c)) {
      seen.add(c);
      display.push(c);
    }
  }
  for (const c of s) {
    if (!seen.has(c)) {
      seen.add(c);
      display.push(c);
    }
  }

  const snapshotCounts = (): CountEntry[] => display.map((ch) => ({ ch, n: cnt[idx(ch)]! }));

  let result = '';

  const { emit, frames } = createPrepRecorder<CustomSortState>(
    () => ({
      order: order,
      s: s,
      phase: 'count',
      orderIdx: null,
      takeChar: null,
      result: result,
      counts: snapshotCounts(),
      done: false,
    }),
    {
      merge: (base, partial) => mergeState({ ...base, counts: snapshotCounts() }, partial),
    },
  );

  emit(
    'INIT',
    `order=${order}`,
    'Count each letter in s. Walk the order and append a letter once for every time it occurs. Letters the order never names are appended after that. A letter the order names but s lacks is skipped.',
    { phase: 'init' },
  );

  // Phase 1: count characters of s.
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    cnt[idx(c!)]!++;
    emit(
      'COUNT',
      `cnt[${c}]=${cnt[idx(c!)]!}`,
      `Tally character '${c}' from s: cnt[${c}] is now ${cnt[idx(c!)]!}, the number of '${c}'s still to place. The 26 counters are O(1) extra space.`,
      { phase: 'count' },
    );
  }

  // Phase 2: emit chars in `order` precedence, draining their counts.
  for (let oi = 0; oi < order.length; oi++) {
    const c = order[oi]!;
    if (cnt[idx(c!)]! === 0) {
      emit(
        'SKIP',
        `'${c}' x0`,
        `'${c}' is next in the order but appears 0 times in s, so there is nothing to place. Move to the next ordered character.`,
        { phase: 'order', orderIdx: oi },
      );
      continue;
    }
    while (cnt[idx(c!)]! > 0) {
      result += c;
      cnt[idx(c!)]!--;
      emit(
        'TAKE',
        `+${c}`,
        `'${c}' is order[${oi}] and still has ${cnt[idx(c!)]! + 1} left, so append one '${c}' to the result and decrement its count to ${cnt[idx(c!)]!}. Result is now "${result}".`,
        { phase: 'order', orderIdx: oi, takeChar: c },
      );
    }
  }

  // Phase 3: append remaining chars (not in order) in alphabetical order.
  for (let i = 0; i < 26; i++) {
    while (cnt[i]! > 0) {
      const c = String.fromCharCode(97 + i);
      result += c;
      cnt[i]!--;
      emit(
        'TAIL',
        `+${c}`,
        `'${c}' is not in the order, so its position is free; this solution places it after the ordered characters. Append one '${c}' (count → ${cnt[i]!}). Result is now "${result}".`,
        { phase: 'tail', takeChar: c },
      );
    }
  }

  emit(
    'DONE',
    result || '(empty)',
    `Every counted character has been placed. The final string "${result}" follows the precedence in "${order}", with any unordered characters trailing. O(n) time, O(1) extra space.`,
    { phase: 'done', result, done: true },
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<CustomSortState>) {
  const s = frame.state;
  const chars = s.s.split('');
  const pointers: ArrayPointer[] = [];
  if (s.phase === 'count') {
    const counted = s.counts.reduce((acc, e) => acc + e.n, 0);
    if (counted > 0 && counted <= chars.length) {
      pointers.push({ i: counted - 1, label: 'count', tone: 'accent', place: 'above' });
    }
  }
  const tone = (i: number) => {
    if (s.phase === 'count') {
      const counted = s.counts.reduce((acc, e) => acc + e.n, 0);
      return i < counted ? 'match' : '';
    }
    if (s.done) return 'found';
    return '';
  };
  const orderChars = s.order.split('');
  const remaining = s.counts.reduce((acc, e) => acc + e.n, 0);
  const countItems = s.counts.filter((e) => e.n > 0).map((e) => `${e.ch}:${e.n}`);
  const rail = (
    <>
      <RailStack label="counts" items={countItems.length ? countItems : []} />
      <RailGroup label="scan">
        <RailStat k="phase" v={s.phase} />
        <RailStat k="cur" v={s.orderIdx !== null ? s.order[s.orderIdx]! : '—'} tone="accent" />
        <RailStat k="+char" v={s.takeChar ?? '—'} tone={s.takeChar ? 'accent' : undefined} />
        <RailStat k="left" v={remaining} />
      </RailGroup>
      <RailResult
        label="result"
        value={s.result ? `"${s.result}"` : s.done ? '""' : '…'}
        tone={s.done ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className={cn(vizText.sm, 'text-ink3')}>
        order = <span className="font-mono text-ink">{s.order}</span> · s ={' '}
        <span className="font-mono text-ink">{s.s}</span>
      </div>
      <ArrayRow values={chars} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-2', vizText.sm, 'text-ink3')}>
        order:{' '}
        {orderChars.map((c, oi) => (
          <span
            key={oi}
            className={cn('font-mono', s.orderIdx === oi ? 'text-accent' : 'text-ink')}
          >
            {c}
          </span>
        ))}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CustomSortState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const remaining = s.counts.reduce((acc, e) => acc + e.n, 0);
  return (
    <VizInspector>
      <VizStatRow k="order" v={s.order} />
      <VizStatRow k="phase" v={s.phase} />
      <VizStatRow k="order[idx]" v={s.orderIdx !== null ? s.order[s.orderIdx]! : '—'} />
      <VizStatRow k="just placed" v={s.takeChar ?? '—'} />
      <VizStatRow k="remaining" v={remaining} />
      <VizStatRow k="result" v={s.result ? `"${s.result}"` : s.done ? '""' : '…'} />
    </VizInspector>
  );
}

function computeAnswer({ order, s }: CustomSortInput): string {
  const cnt = new Array<number>(26).fill(0);
  for (const c of s) cnt[idx(c)]!++;
  let res = '';
  for (const c of order) {
    while (cnt[idx(c)]! > 0) {
      res += c;
      cnt[idx(c)]!--;
    }
  }
  for (let i = 0; i < 26; i++) {
    while (cnt[i]! > 0) {
      res += String.fromCharCode(97 + i);
      cnt[i]!--;
    }
  }
  return res;
}

/**
 * Every correct answer for a (small) input: the letters order names keep order's
 * precedence, while letters order never names may sit anywhere, in any arrangement.
 * Feeds the judge's `one-of` cases, so a solution that places those letters
 * elsewhere is not marked wrong. linear-learn's generate-runner-cases.mts reuses it
 * for the server-private judge case.
 */
export function validAnswers({ order, s }: CustomSortInput): string[] {
  const rank = new Map<string, number>();
  for (let i = 0; i < order.length; i++) if (!rank.has(order[i]!)) rank.set(order[i]!, i);
  const letters = s.split('').sort();
  const used = new Array<boolean>(letters.length).fill(false);
  const answers = new Set<string>();
  const walk = (prefix: string, lastRank: number) => {
    if (prefix.length === letters.length) {
      answers.add(prefix);
      return;
    }
    for (let i = 0; i < letters.length; i++) {
      if (used[i] || (i > 0 && letters[i] === letters[i - 1] && !used[i - 1])) continue;
      const r = rank.get(letters[i]!);
      if (r !== undefined && r < lastRank) continue;
      used[i] = true;
      walk(prefix + letters[i]!, r ?? lastRank);
      used[i] = false;
    }
  };
  walk('', -1);
  return [...answers].sort();
}

export const manifestId = 'prep-strings-custom-sort-string';
export const title = 'Custom Sort String';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The order is "cba" and s is "abcd". What is returned?',
    choices: [
      { label: '"cbad". c, then b, then a, and d last', correct: true },
      { label: '"abcd". s is already the answer' },
      { label: '"dcba". Letters are reversed' },
      { label: '"cba". d is dropped because the order never names it' },
    ],
    explain: 'The order emits c, b, and a. d has a count and is written after them.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '"abcd" is counted, and the order is "cba". What is appended?',
    choices: [
      { label: 'c, then b, then a, then d. The result is "cbad"', correct: true },
      { label: 'a first, because the tally walks the alphabet' },
      { label: 'd between c and b. A leftover can split the order' },
      { label: 'b and a only. c is skipped' },
    ],
    explain:
      'Each ordered letter is drained before the next one. Leftovers wait until the order is finished.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after counting "abcd", what is stored?',
    choices: [
      { label: 'a, b, c, and d each have count 1. Nothing has been written yet', correct: true },
      { label: '"cbad" is already written' },
      { label: 'Only c, b, and a were counted' },
      { label: 'The counts are sorted, so a is written first' },
    ],
    explain:
      'The first pass only tallies. The order is walked after every letter of s has been counted.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The order is "cba" and s is "aabbcd". Each distinct letter is written once. What is missed?',
    choices: [
      { label: 'Both b copies and both a copies. The result is "cbbaad"', correct: true },
      { label: 'Nothing. "cbad" already contains every distinct letter' },
      { label: 'Nothing. Repeats force "aabbcd"' },
      { label: 'One b. "cbaad" is the full result' },
    ],
    explain:
      'The count is how many times the letter is appended. d is still the leftover at the end.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each letter of s is counted once and written once, using a fixed set of counters. What is the cost?',
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n log n) time and O(n) space — s is comparison-sorted' },
      { label: 'O(n) time and O(n) space — a copy of s is stored per ordered letter' },
      { label: 'O(1) time and O(1) space — the order length decides the cost' },
    ],
    explain: 'Two passes walk s and the order. The counters do not grow with n.',
  },
];
const inputs = [
  { id: 'css1', label: 'order="cba", s="abcd"', value: { order: 'cba', s: 'abcd' } },
  { id: 'css2', label: 'order="bcafg", s="abcd"', value: { order: 'bcafg', s: 'abcd' } },
  {
    id: 'css3',
    label: 'order="cba", s="aabbcd" (repeats)',
    value: { order: 'cba', s: 'aabbcd' },
    hint: 'This solution returns "cbbaad": both b\'s and both a\'s must appear, so emit each letter as many times as it occurs. d is not in order, so it may go anywhere.',
  },
] satisfies SampleInput<CustomSortInput>[];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs,
  runnerCases: inputs.map((input) => ({
    id: input.id,
    inputId: input.id,
    comparator: { kind: 'one-of' as const, options: validAnswers(input.value) },
  })),
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CustomSortState | undefined;
    if (!s) return { ok: false, label: 'no result' };
    const expected = computeAnswer({ order: s.order, s: s.s });
    return { ok: s.result === expected, label: `"${s.result}"` };
  },
};
