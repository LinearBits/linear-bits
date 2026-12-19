import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { cn } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
  vizText,
} from '@linear-anim/runtime';

interface DecodeInput {
  s: string;
}

interface DecodeState {
  s: string;
  i: number | null; // index of the char being processed (null before/after the scan)
  c: string | null; // the current char s[i]!
  num: number; // digits accumulated so far (count for the next '[')
  cur: string; // string built at the current bracket depth
  cntStack: number[]; // saved counts, bottom -> top
  strStack: string[]; // saved partial strings, bottom -> top
  done: boolean;
}

function record({ s }: DecodeInput): Frame<DecodeState>[] {
  const cntStack: number[] = [];
  const strStack: string[] = [];
  let cur = '';
  let num = 0;

  const { emit, frames } = createPrepRecorder<DecodeState>(() => ({
    s: s,
    num: num,
    cur: cur,
    cntStack: cntStack.slice(),
    strStack: strStack.slice(),
    i: null,
    c: null,
    done: false,
  }));

  emit(
    'INIT',
    `decode "${s}"`,
    'On a digit, fold it into the running count. On [, push that count and the text so far, then start a fresh inner text. On ], pop both and append the inner text repeated by the count.',
    { i: null, c: null },
  );

  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c! >= '0' && c! <= '9') {
      num = num * 10 + (c!.charCodeAt(0) - 48);
      emit(
        'DIGIT',
        `num=${num}`,
        `'${c}' is a digit, so fold it into the running count: num = num*10 + ${c} = ${num}. This is how multi-digit repeat counts like "12[a]" are built.`,
        { i: i, c: c },
      );
    } else if (c === '[') {
      cntStack.push(num);
      strStack.push(cur);
      const pushedNum = num;
      const pushedCur = cur;
      num = 0;
      cur = '';
      emit(
        '[',
        `push ${pushedNum}, "${pushedCur}"`,
        `'[' opens a new group. Push the count ${pushedNum} onto the count stack and the string-so-far "${pushedCur}"${pushedCur ? '' : ' (empty)'} onto the string stack, then reset num=0 and cur="" to start collecting the inner string.`,
        { i: i, c: c },
      );
    } else if (c === ']') {
      const k = cntStack[cntStack.length - 1]!;
      cntStack.pop();
      const prev = strStack[strStack.length - 1]!;
      strStack.pop();
      const inner = cur;
      cur = prev + inner.repeat(k!);
      emit(
        ']',
        `repeat ${k}×`,
        `']' closes the group. Pop count ${k} and the saved prefix "${prev}"${prev ? '' : ' (empty)'}, then set cur = "${prev}" + ("${inner}" × ${k}) = "${cur}".`,
        { i: i, c: c },
      );
    } else {
      cur += c;
      emit(
        'CHAR',
        `cur="${cur}"`,
        `'${c}' is a letter, so append it to the current string: cur = "${cur}".`,
        { i: i, c: c },
      );
    }
  }

  emit(
    'DONE',
    `"${cur}"`,
    `End of input. Both stacks are empty and cur holds the fully decoded string: "${cur}".`,
    { i: null, c: null, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DecodeState>) {
  const s = frame.state;
  return (
    <VizStage
      rail={
        <>
          <RailStack label="count stack" items={s.cntStack.map((n) => String(n))} />
          <RailStack label="string stack" items={s.strStack.map((v) => `"${v}"`)} />
          <RailGroup>
            <RailStat k="num" v={s.num} />
            <RailStat k="cur" v={`"${s.cur}"`} />
          </RailGroup>
          {s.done && <RailResult label="decoded" value={`"${s.cur}"`} />}
        </>
      }
    >
      <div className={cn('font-mono', vizText.base)}>
        {s.s.split('').map((ch, i) => (
          <span
            key={i}
            className={cn(
              'inline-block px-[2px]',
              i === s.i ? 'rounded bg-accentbg text-accent' : 'text-ink3',
            )}
          >
            {ch}
          </span>
        ))}
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DecodeState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="char" v={s.c ?? '—'} />
      <VizStatRow k="num" v={s.num} />
      <VizStatRow k="cur" v={`"${s.cur}"`} />
      <VizStatRow k="count stack" v={s.cntStack.length ? `[${s.cntStack.join(', ')}]` : 'empty'} />
      <VizStatRow
        k="string stack"
        v={s.strStack.length ? s.strStack.map((v) => `"${v}"`).join(', ') : 'empty'}
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-stacks-queues-decode-string';
export const title = 'Decode String';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The input is "3[a2[c]]". What is the decoded text?',
    choices: [
      {
        label: '"accaccacc": inner 2[c] expands to "cc", then 3[acc] repeats 3 times',
        correct: true,
      },
      { label: '"3a2c". Brackets are deleted and digits stay' },
      { label: '"aaaccc". Each count applies only to the next letter' },
      { label: '"acacac". The 2 is ignored once the 3 is seen' },
    ],
    explain: '2[c] is "cc" after the a, so one group is "acc". The 3 repeats that whole group.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '"3[a2[c]]" has just read c, and the inner count is 2. What do the two closes produce?',
    choices: [
      { label: 'The inner close is "acc". The outer close is "accaccacc"', correct: true },
      { label: 'Only "cc". The a is dropped' },
      { label: '"ac" repeated twice, "acac"' },
      { label: '"acc" repeated twice, because the inner count replaces the outer one' },
    ],
    explain:
      'The inner close is the saved "a" plus "c" twice. The outer close repeats that result 3 times.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after the second [ in "3[a2[c]]", what is saved?',
    choices: [
      { label: 'Counts 3 and 2, texts "" and "a", and the current text is empty', correct: true },
      { label: '"accaccacc" is already written' },
      { label: 'Only the count 2. The outer 3 was overwritten' },
      { label: '"a2" is the current text' },
    ],
    explain:
      'Each [ pushes the count gathered so far and the text outside the new group, then both running values reset.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt:
      'The input is "10[a]2[bc]", and only the last digit is kept as the count. What is missed?',
    choices: [
      {
        label: 'The first count is 10, so the text is ten a letters followed by "bcbc"',
        correct: true,
      },
      { label: 'Nothing. A count of 0 drops the a letters and leaves "bcbc"' },
      { label: 'Each digit is its own group, so the text is "aabcbc"' },
      { label: 'The second group is dropped after a two-digit count' },
    ],
    explain:
      '1 then 0 builds 10 before the bracket. A count that keeps only the latest digit is 0.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt:
      'Each character is handled once, and the expanded text is built by repeating inner groups. What is the cost?',
    choices: [
      { label: 'O(n·|out|) time and O(n + |out|) space', correct: true },
      { label: 'O(1) time and O(n) space — only the digits are scanned' },
      { label: 'O(n·|out|) time and O(1) space — store only the current character' },
      { label: 'O(n^2) time and O(1) space — every group is recomputed from the start' },
    ],
    explain:
      'Repeating an inner text costs work proportional to the text written. The stacks hold the open groups.',
  },
];

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'ds1', label: '"3[a2[c]]"', value: { s: '3[a2[c]]' } },
    { id: 'ds2', label: '"2[abc]3[cd]ef"', value: { s: '2[abc]3[cd]ef' } },
    {
      id: 'ds3',
      label: '"10[a]2[bc]"',
      value: { s: '10[a]2[bc]' },
      hint: 'Expected "aaaaaaaaaabcbc": the count is ten, built as 1 then 1·10 + 0, so "a" repeats ten times; then the second group appends "bcbc". Reading only the last digit would give a count of 0.',
    },
  ] satisfies SampleInput<DecodeInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DecodeState | undefined;
    return s ? { ok: true, label: `"${s.cur}"` } : { ok: false, label: 'no result' };
  },
};
