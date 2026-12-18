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
import { VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface CountWordsInput {
  text: string;
}

interface CountWordsState {
  text: string;
  words: string[];
  wordIdx: number | null;
  count: number;
  done: boolean;
}

function countWords(text: string): string[] {
  return text.trim() ? text.trim().split(/\s+/) : [];
}

const WHITESPACE_NAMES: Record<string, string> = {
  ' ': 'space',
  '\t': 'tab',
  '\n': 'newline',
  '\r': 'carriage return',
};

/** Plain-language summary of the whitespace ScanWords skips before a token. */
function describeGap(gap: string): string {
  const counts = new Map<string, number>();
  for (const ch of gap) {
    const name = WHITESPACE_NAMES[ch] ?? 'whitespace character';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, n]) => `${n} ${name}${n === 1 ? '' : 's'}`).join(', ');
}

function record({ text }: CountWordsInput): Frame<CountWordsState>[] {
  const words = countWords(text);
  const gaps: string[] = [];
  {
    let cursor = 0;
    for (const match of text.matchAll(/\S+/g)) {
      gaps.push(text.slice(cursor, match.index));
      cursor = (match.index ?? 0) + match[0].length;
    }
  }
  let count = 0;

  const { emit, frames } = createPrepRecorder<CountWordsState>(() => ({
    text,
    words,
    wordIdx: null,
    count,
    done: false,
  }));

  emit(
    'INIT',
    'ScanWords',
    'A word is a run of non-whitespace. Spaces, tabs, and newlines are gaps, including runs of them. Leading and trailing gaps are not words. A file of only gaps counts 0.',
    {},
  );

  if (words.length === 0) {
    emit(
      'DONE',
      'count=0',
      text === ''
        ? 'The file is empty: the first `scanner.Scan()` returns false, `Err()` is nil, and count stays 0.'
        : `The file holds only whitespace (${describeGap(text)}): ScanWords skips all of it, the first \`scanner.Scan()\` returns false, and count stays 0.`,
      { count: 0, done: true },
      'good',
    );
    return frames;
  }

  for (let wordIdx = 0; wordIdx < words.length; wordIdx++) {
    count++;
    const gap = gaps[wordIdx] ?? '';
    const skipped =
      gap === ''
        ? ''
        : wordIdx === 0
          ? `skips the leading ${describeGap(gap)}, then `
          : gap === ' '
            ? ''
            : `skips ${describeGap(gap)} as one gap, then `;
    emit(
      'SCAN',
      `word ${count}: "${words[wordIdx]!}"`,
      `\`scanner.Scan()\` ${skipped}returns true with the token "${words[wordIdx]!}" — count = ${count}. The token itself is dropped; only the tick is kept.`,
      { wordIdx, count },
    );
  }

  const tail = text.slice(text.search(/\s*$/));
  emit(
    'DONE',
    `count=${count}`,
    `${tail ? `ScanWords skips the trailing ${describeGap(tail)}, and the` : 'The'} next \`scanner.Scan()\` returns false at end of file with \`scanner.Err()\` nil, so the function returns ${count}.`,
    { count, done: true },
    'good',
  );
  return frames;
}

/** Visible stand-ins for the gaps ScanWords skips, so runs of them can be counted. */
const WHITESPACE_GLYPHS: Record<string, string> = { ' ': '·', '\t': '→', '\n': '↵', '\r': '␍' };

function View({ frame }: PluginViewProps<CountWordsState>) {
  const s = frame.state;
  // Single spaces between words need no marking; anything messier is drawn.
  const showGaps = s.text !== s.words.join(' ');
  const gapKinds = showGaps
    ? Object.keys(WHITESPACE_GLYPHS).filter((ch) => s.text.includes(ch))
    : [];
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>file content</div>
      <div className={cn('rounded border border-edge2 bg-panel2 p-2 font-mono', vizText.sm)}>
        {s.text === ''
          ? '(empty)'
          : showGaps
            ? [...s.text].map((ch, i) =>
                WHITESPACE_GLYPHS[ch] ? (
                  <span key={i} className="text-ink3">
                    {WHITESPACE_GLYPHS[ch]}
                  </span>
                ) : (
                  ch
                ),
              )
            : s.text}
      </div>
      {gapKinds.length > 0 && (
        <div className={cn('flex gap-3', vizText.xs, 'text-ink3')}>
          {gapKinds.map((ch) => (
            <span key={ch}>
              <span className="font-mono">{WHITESPACE_GLYPHS[ch]}</span> {WHITESPACE_NAMES[ch]}
            </span>
          ))}
        </div>
      )}
      <div className={cn('mt-2', vizText.sm, 'text-ink3')}>words ({s.words.length})</div>
      <div className="flex flex-wrap gap-1">
        {s.words.map((w, i) => (
          <span
            key={i}
            className={cn(
              'rounded px-1.5 py-0.5 font-mono',
              vizText.sm,
              s.wordIdx === i
                ? 'bg-accentbg text-accent'
                : i < (s.wordIdx ?? -1)
                  ? 'bg-panel2 text-ink3'
                  : 'bg-panel2 text-ink',
            )}
          >
            {w}
          </span>
        ))}
      </div>
      <div className={cn('mt-2 font-mono text-good', vizText.base)}>count = {s.count}</div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<CountWordsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="word idx" v={s.wordIdx ?? '—'} />
      <VizStatRow k="current word" v={s.wordIdx !== null ? s.words[s.wordIdx]! : '—'} />
      <VizStatRow k="count" v={s.count} />
      <VizStatRow k="total words" v={s.words.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-count-words-in-file';
export const title = 'Count words in file';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: 'The file is "  hello  world\\tfoo\\n\\nbar  ". How many words are counted?',
    choices: [
      { label: '4: hello, world, foo, and bar', correct: true },
      { label: '7. Splitting on a single space keeps the empty pieces' },
      { label: '1. A tab and a newline stay inside the first word' },
      { label: '5. The trailing blanks are an extra word' },
    ],
    explain:
      'The double space, the tab, and the blank line are each one gap. Leading and trailing blanks are not tokens.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'hello is counted, and the rest is "  world\\tfoo\\n\\nbar  ". What is counted next?',
    choices: [
      {
        label: 'world, then foo, then bar. The count is 4. Trailing blanks add nothing',
        correct: true,
      },
      { label: 'world, then stop at the tab' },
      { label: 'The blank line between foo and bar as a word' },
      { label: 'world and foo as one word, because a tab is not a gap' },
    ],
    explain: 'Tab and newline are whitespace, same as a space. A run of them is still one gap.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: 'Just after scanning hello in "  hello  world\\tfoo\\n\\nbar  ", what is true?',
    choices: [
      {
        label: 'The count is 1. The two spaces before world are one gap, not a word',
        correct: true,
      },
      { label: 'The leading blanks were counted, so the count is 3' },
      { label: 'The scan is finished. hello is the whole file' },
      { label: 'The letters of hello are added to the count' },
    ],
    explain:
      'A successful scan counts one token and drops the text. The next gap is skipped before world.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'The file is " \\n\\t\\n". What does a scan of only whitespace return?',
    choices: [
      { label: '0. Spaces, a tab, and newlines are gaps, and no token remains', correct: true },
      { label: '1. A non-empty file has at least one word' },
      { label: '4. Each whitespace character is a word' },
      { label: '7 on the 4-word line because splitting on single spaces counts "" tokens' },
    ],
    explain:
      'Scan returns false immediately when every byte is whitespace. Empty pieces from a single-space split are not words.',
  },
  {
    id: 'hard-complexity',
    difficulty: 'Hard',
    prompt: 'Each byte is read once, and only the current token is kept. What is the cost?',
    choices: [
      { label: 'O(file size) time and O(longest word) space', correct: true },
      { label: 'O(n²) time and O(longest word) space — reread the file for every word' },
      { label: 'O(file size) time and O(file size) space — every token is kept' },
      { label: 'O(1) time and O(1) space — whitespace is skipped in constant time' },
    ],
    explain:
      'The scan walks the file once. The extra space is the longest token, not the whole file.',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'cw1', label: '"hello world foo"', value: { text: 'hello world foo' } },
    { id: 'cw2', label: '"one two three four"', value: { text: 'one two three four' } },
    {
      id: 'cw3',
      label: 'messy whitespace',
      value: { text: '  hello  world\tfoo\n\nbar  ' },
      hint: '4: hello, world, foo and bar. Leading and trailing blanks, the double space, the tab and the blank line only separate words, so splitting on single spaces (7 pieces) gives the wrong count.',
    },
    {
      id: 'cw4',
      label: 'only whitespace',
      value: { text: ' \n\t\n' },
      hint: '0: a file of spaces, tabs and newlines has no word at all, so the answer is 0, not 1.',
    },
  ] satisfies SampleInput<CountWordsInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CountWordsState | undefined;
    return s?.done ? { ok: true, label: String(s.count) } : { ok: false, label: 'incomplete' };
  },
};
