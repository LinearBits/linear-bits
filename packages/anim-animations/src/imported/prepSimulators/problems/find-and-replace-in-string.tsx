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

interface FindReplaceInput {
  s: string;
  indices: number[];
  sources: string[];
  targets: string[];
}

interface Op {
  src: string;
  tgt: string;
}

interface FindReplaceState {
  s: string; // original string as-is
  map: [number, string, string][]; // index -> (src, tgt) entries, for display
  i: number | null; // current scan index
  span: number; // how many chars from i the current attempt covers (source length)
  matched: boolean | null; // did the source prefix match at i? null when no op is anchored here
  op: Op | null; // op anchored at i (if any)
  result: string; // string built so far
  done: boolean;
}

function record({ s, indices, sources, targets }: FindReplaceInput): Frame<FindReplaceState>[] {
  // Only operations whose source really occurs at their index are filed (validate, then map).
  const m = new Map<number, Op>();
  const mapEntries = (): [number, string, string][] =>
    [...m.entries()].sort((a, b) => a[0]! - b[0]!).map(([idx, o]) => [idx, o.src, o.tgt]);

  let result = '';

  const { emit, frames } = createPrepRecorder<FindReplaceState>(() => ({
    s,
    map: mapEntries(),
    i: null,
    span: 0,
    matched: null,
    op: null,
    result,
    done: false,
  }));

  emit(
    'INIT',
    `${indices.length} ops`,
    'File a source that matches the original at its index, then write the target and jump by the source length.',
    {},
  );

  for (let k = 0; k < indices.length; k++) {
    const idx = indices[k]!;
    const op: Op = { src: sources[k]!, tgt: targets[k]! };
    const slice = s.slice(idx, idx + op.src.length);
    const isMatch = slice === op.src;
    if (isMatch) m.set(idx, op);
    emit(
      isMatch ? 'MAP' : 'SKIP',
      isMatch ? `map[${idx}]="${op.src}"→"${op.tgt}"` : `"${op.src}" ✗ at ${idx}`,
      isMatch
        ? `Operation ${k}: the original reads "${slice}" at index ${idx}, which equals source "${op.src}", so file map[${idx}] = "${op.src}" → "${op.tgt}".`
        : `Operation ${k}: the original reads "${slice}" at index ${idx}, not source "${op.src}", so this operation never applies and is not filed.`,
      { i: idx, op, span: op.src.length, matched: isMatch },
      isMatch ? 'good' : 'bad',
    );
  }

  let i = 0;
  while (i < s.length) {
    const o = m.get(i);
    if (o) {
      result += o.tgt;
      emit(
        'REPLACE',
        `write "${o.tgt}", jump +${o.src.length}`,
        `A filed replacement starts at index ${i}: append target "${o.tgt}" to the result and advance i by len("${o.src}") = ${o.src.length}, skipping past the whole matched source.`,
        { i, op: o, span: o.src.length, matched: true, result },
        'good',
      );
      i += o.src.length;
      continue;
    }
    result += s[i]!;
    emit(
      'COPY',
      `write '${s[i]!}'`,
      `No replacement starts at index ${i}, so copy the original character '${s[i]!}' to the result and advance by 1.`,
      { i, span: 1, matched: null, op: null, result },
    );
    i += 1;
  }

  emit(
    'DONE',
    `→ "${result}"`,
    `Scan complete. Every operation was tested against the ORIGINAL string, so the replacements never interfered with each other. Result: "${result}".`,
    { i: null, done: true, result },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FindReplaceState>) {
  const s = frame.state;
  const chars = s.s.split('');
  const pointers: ArrayPointer[] = [];
  if (s.i !== null && s.i >= 0 && s.i < chars.length) {
    const tone: ArrayPointer['tone'] =
      s.matched === true ? 'good' : s.matched === false ? 'bad' : 'accent';
    pointers.push({ i: s.i, label: 'i', tone, place: 'above' });
  }
  const winStart = s.i;
  const winEnd = s.i !== null ? s.i + Math.max(0, s.span - 1) : null;
  const inWindow = (idx: number) =>
    winStart !== null && winEnd !== null && idx >= winStart && idx <= winEnd;
  const tone = (idx: number) => {
    if (s.matched === true && inWindow(idx)) return 'found';
    if (s.matched === false && idx === s.i) return 'dead';
    if (idx === s.i) return 'match';
    if (inWindow(idx)) return 'in-window';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        original string
        {s.op && !s.done && (
          <>
            {' · op at '}
            <span className="font-mono text-ink">{s.i}</span>: "
            <span className="font-mono text-ink">{s.op.src}</span>" → "
            <span className="font-mono text-ink">{s.op.tgt}</span>"
          </>
        )}
      </div>
      <ArrayRow values={chars} cellTone={tone} pointers={pointers} windowRange={null} />
      <div className={cn('mt-1 font-mono', vizText.sm, 'text-ink3')}>
        map {'{'}
        {s.map.map(([idx, src, tgt]) => `${idx}:"${src}"→"${tgt}"`).join(', ')}
        {'}'}
      </div>
      <div className={cn('mt-1 font-mono', s.done ? 'text-good' : 'text-ink', vizText.base)}>
        result: {s.result === '' ? '·' : `"${s.result}"`}
        {s.done && ' ✓'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FindReplaceState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="char at i" v={s.i !== null && s.i < s.s.length ? `'${s.s[s.i]!}'` : '—'} />
      <VizStatRow k="op source" v={s.op ? `"${s.op.src}"` : '—'} />
      <VizStatRow k="op target" v={s.op ? `"${s.op.tgt}"` : '—'} />
      <VizStatRow k="match?" v={s.matched === null ? '—' : s.matched ? 'yes' : 'no'} />
      <VizStatRow k="map size" v={s.map.length} />
      <VizStatRow k="result" v={`"${s.result}"`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-find-and-replace-in-string';
export const title = 'Find and Replace in String';

function compute(input: FindReplaceInput): string {
  const m = new Map<number, Op>();
  for (let k = 0; k < input.indices.length; k++) {
    const idx = input.indices[k]!;
    const src = input.sources[k]!;
    if (input.s.startsWith(src, idx)) m.set(idx, { src, tgt: input.targets[k]! });
  }
  let out = '';
  let i = 0;
  while (i < input.s.length) {
    const o = m.get(i);
    if (o) {
      out += o.tgt;
      i += o.src.length;
    } else {
      out += input.s[i]!;
      i += 1;
    }
  }
  return out;
}

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      's is abcd. Index 0 replaces a with eee, and index 2 replaces cd with ffff. What is the result?',
    choices: [
      { label: 'eeebffff. a and cd both match the original', correct: true },
      { label: 'eeebcd. After eee is written, index 2 is no longer cd' },
      { label: 'eeeffff. The b between the two matches is skipped' },
      { label: 'abcd. A target longer than its source is illegal' },
    ],
    explain: 'a at 0 becomes eee, b is copied, and cd at 2 becomes ffff.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'Index 0 files a→eee. What is written next, and how far does the scan jump?',
    choices: [
      { label: 'Write eee and jump 1, then copy b and write ffff', correct: true },
      { label: 'Write eee and jump 3. The jump is the target length' },
      { label: 'Write eee and stay at index 0' },
      { label: 'Copy a, then write eee after it' },
    ],
    explain:
      'The matched source is one character, so the scan advances by 1 even though three characters were written.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Before the left-to-right scan of abcd starts, what is filed?',
    choices: [
      {
        label: 'Index 0 is a→eee and index 2 is cd→ffff. Index 1 has no replacement',
        correct: true,
      },
      { label: 'eee is already written. The map is built while the result is written' },
      { label: 'b→b is filed. Every character is a replacement' },
      { label: 'Only index 0 is filed. Index 2 is tested after the first write' },
    ],
    explain: 'Both operations match abcd, so both are filed before the scan moves.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The operations are cd→xx at 2, a→y at 0, and ce→zzz at 2. What is the result?',
    choices: [
      { label: 'ybxx. ce does not match the original cd, so the filed xx stays', correct: true },
      { label: 'ybzzz. The later operation at index 2 replaces the earlier one' },
      { label: 'ybcd. A second operation at index 2 clears the filed match' },
      { label: 'xxbcd. a at 0 is seen too late because the operations are unsorted' },
    ],
    explain: 'cd matches and is filed. ce does not match abcd, so it is never filed.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each index is visited once, and the matching operations are stored. What is the cost?',
    choices: [
      { label: 'O(n) time and O(n) space', correct: true },
      { label: 'O(n²) time and O(1) space — the operations are retried after every write' },
      { label: 'O(n) time and O(1) space — only the original string is stored' },
      { label: 'O(n log n) time and O(n) space — the indices are sorted before the scan' },
    ],
    explain:
      'The scan walks the original string once, and the filed replacements take extra space.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'fr1',
      label: '"abcd", [0,2] "a"/"cd"→"eee"/"ffff"',
      value: { s: 'abcd', indices: [0, 2], sources: ['a', 'cd'], targets: ['eee', 'ffff'] },
    },
    {
      id: 'fr2',
      label: '"abcd", [0,2] "ab"/"ec" no-match',
      value: { s: 'abcd', indices: [0, 2], sources: ['ab', 'ec'], targets: ['eee', 'ffff'] },
    },
    {
      id: 'fr3',
      label: '"abcd", [2,0,2] unsorted, index 2 twice',
      value: {
        s: 'abcd',
        indices: [2, 0, 2],
        sources: ['cd', 'a', 'ce'],
        targets: ['xx', 'y', 'zzz'],
      },
      hint: 'Expected "ybxx": "cd" at 2 and "a" at 0 match the original, while "ce" at 2 does not, so it must not replace the matching "cd" entry filed for index 2.',
    },
  ] satisfies SampleInput<FindReplaceInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FindReplaceState | undefined;
    return s ? { ok: true, label: `"${s.result}"` } : { ok: false, label: 'no result' };
  },
};

// Reference the pure computer so lint keeps it (parity check with the Go solution).
void compute;
