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

interface JustifyInput {
  words: string[];
  maxWidth: number;
}

interface JustifyState {
  words: string[];
  maxWidth: number;
  i: number | null; // first word index of the current line
  j: number | null; // one past the last word packed on this line
  lineChars: string[]; // the line currently being rendered, as a char array
  lastLine: boolean; // is this the final line (left-justified)?
  result: string[]; // finished, padded lines
  done: boolean;
}

// Render a middle line: words separated by evenly distributed spaces so the
// line hits exactly maxWidth. Mirrors the `else` branch of the Go solution.
function renderJustified(parts: string[], maxWidth: number): string {
  const numWords = parts.length;
  const lineLen = parts.reduce((a, w) => a + w.length, 0) + (numWords - 1);
  const totalSpaces = maxWidth - (lineLen - (numWords - 1));
  const perGap = Math.floor(totalSpaces / (numWords - 1));
  const extra = totalSpaces % (numWords - 1);
  let out = '';
  for (let k = 0; k < numWords; k++) {
    out += parts[k]!;
    if (k < numWords - 1) {
      const gaps = perGap + (k < extra ? 1 : 0);
      out += ' '.repeat(gaps);
    }
  }
  return out;
}

// Render a left-justified line (last line or single word): single spaces then
// right pad. Mirrors the first branch of the Go solution.
function renderLeft(parts: string[], maxWidth: number): string {
  let out = parts.join(' ');
  if (out.length < maxWidth) out += ' '.repeat(maxWidth - out.length);
  return out;
}

function record({ words, maxWidth }: JustifyInput): Frame<JustifyState>[] {
  const result: string[] = [];

  const { emit, frames } = createPrepRecorder<JustifyState>(() => ({
    words,
    maxWidth,
    i: null,
    j: null,
    lineChars: [],
    lastLine: false,
    result: [...result],
    done: false,
  }));

  emit(
    'INIT',
    `width=${maxWidth}`,
    `Text Justification: greedily pack as many words as fit into each ${maxWidth}-wide line, then space them out. Every line except the last is fully justified; the last line is left-justified.`,
    {},
  );

  let i = 0;
  while (i < words.length) {
    // Greedily grow the line: start with words[i]!, add words while they fit.
    let lineLen = words[i]!.length;
    let j = i + 1;
    emit(
      'START',
      `line @ ${i}`,
      `Start a new line with "${words[i]!}" (length ${words[i]!.length}). We will keep adding words while the running length + 1 space + next word still fits in ${maxWidth}.`,
      { i, j: i + 1, lineChars: [...words[i]!] },
    );

    while (j < words.length && lineLen + 1 + words[j]!.length <= maxWidth) {
      lineLen += 1 + words[j]!.length;
      j++;
      emit(
        'PACK',
        `+${words[j - 1]!}`,
        `"${words[j - 1]!}" fits: with single spaces the line is now ${lineLen} long (≤ ${maxWidth}). Extend the line and check the next word.`,
        { i, j, lineChars: [...words.slice(i, j).join(' ')] },
      );
    }

    const numWords = j - i;
    const parts = words.slice(i, j);
    const isLast = j === words.length || numWords === 1;
    let rendered: string;

    if (isLast) {
      rendered = renderLeft(parts, maxWidth);
      emit(
        'STOP',
        j === words.length ? 'last line' : 'single word',
        j === words.length
          ? `This is the final line, so it is left-justified: join its words with single spaces and pad the right side to ${maxWidth}.`
          : `Only "${words[i]!}" fits, so the line has no gap to widen: left-justify the word and pad the right side to ${maxWidth}.`,
        { i, j, lineChars: [...rendered], lastLine: true },
      );
    } else {
      const totalSpaces = maxWidth - (lineLen - (numWords - 1));
      const perGap = Math.floor(totalSpaces / (numWords - 1));
      const extra = totalSpaces % (numWords - 1);
      emit(
        'STOP',
        `${numWords} words`,
        `No more words fit. ${numWords} words occupy ${lineLen - (numWords - 1)} chars, leaving ${totalSpaces} spaces for ${numWords - 1} gap${numWords - 1 === 1 ? '' : 's'} → ${perGap} per gap${extra > 0 ? `, and the leftmost ${extra} gap${extra === 1 ? ' gets' : 's get'} one extra` : ', nothing left over'}.`,
        { i, j, lineChars: [...words.slice(i, j).join(' ')] },
      );
      rendered = renderJustified(parts, maxWidth);
    }

    result.push(rendered);
    emit(
      'EMIT',
      `"${rendered}"`,
      `Line finished (exactly ${rendered.length} chars): "${rendered}". ${j === words.length ? 'Every word is placed.' : `Advance to word index ${j} and begin the next line.`}`,
      { i, j, lineChars: [...rendered], lastLine: isLast },
      'good',
    );

    i = j;
  }

  emit(
    'DONE',
    `${result.length} lines`,
    `All words placed. The paragraph is ${result.length} justified line${result.length === 1 ? '' : 's'}, each exactly ${maxWidth} characters wide.`,
    { done: true, lineChars: [] },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<JustifyState>) {
  const s = frame.state;
  // Show spaces as a visible middle-dot glyph so justification reads on the board.
  const cells = s.lineChars.map((ch) => (ch === ' ' ? '·' : ch));
  const pointers: ArrayPointer[] = [];
  if (s.i !== null && cells.length > 0)
    pointers.push({ i: 0, label: `from words[${s.i}]`, tone: 'accent', place: 'above' });
  const tone = (idx: number) => (s.lineChars[idx]! === ' ' ? '' : 'match');
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        maxWidth = <span className="font-mono text-ink">{s.maxWidth}</span>
        {s.i !== null && s.j !== null && !s.done && (
          <>
            {' · '}words[<span className="font-mono text-ink">{s.i}</span>..
            <span className="font-mono text-ink">{s.j}</span>)
          </>
        )}
      </div>
      {cells.length > 0 ? (
        <ArrayRow values={cells} cellTone={tone} pointers={pointers} windowRange={null} />
      ) : (
        <div className={cn('mt-1 font-mono text-ink3', vizText.sm)}>—</div>
      )}
      <div className={cn('mt-2 flex flex-col gap-0.5', vizText.sm)}>
        {s.result.map((line, k) => (
          <div key={k} className="font-mono text-good whitespace-pre">
            |{line.replace(/ /g, '·')}|
          </div>
        ))}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<JustifyState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const words = s.i !== null && s.j !== null ? s.words.slice(s.i, s.j).join(' ') : '—';
  return (
    <VizInspector>
      <VizStatRow k="maxWidth" v={s.maxWidth} />
      <VizStatRow k="i (line start)" v={s.i ?? '—'} />
      <VizStatRow k="j (next word)" v={s.j ?? '—'} />
      <VizStatRow k="words on line" v={words} />
      <VizStatRow k="line width" v={s.lineChars.length} />
      <VizStatRow k="lines done" v={s.result.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-text-justification';
export const title = 'Text Justification';










const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-text-justification');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'tj1',
      label: '["What","must","be","done"] · w=10',
      value: { words: ['What', 'must', 'be', 'done'], maxWidth: 10 },
    },
    {
      id: 'tj2',
      label: '["a","b","c","d","e"] · w=5',
      value: { words: ['a', 'b', 'c', 'd', 'e'], maxWidth: 5 },
    },
    {
      id: 'tj3',
      label: '["This","is","an","example","of","text","justification."] · w=16',
      value: {
        words: ['This', 'is', 'an', 'example', 'of', 'text', 'justification.'],
        maxWidth: 16,
      },
      hint: 'Line 2 holds example, of, text: 13 letters leave 3 spaces for 2 gaps, so the left gap takes the extra → "example  of text". The last line "justification." is padded on the right.',
    },
    {
      id: 'tj4',
      label: '["What","must","be","acknowledgment","shall","be"] · w=16',
      value: { words: ['What', 'must', 'be', 'acknowledgment', 'shall', 'be'], maxWidth: 16 },
      hint: 'acknowledgment (14) cannot share a line, so it stands alone and is left-justified → "acknowledgment  ", not centered; the last line "shall be" is padded on the right.',
    },
  ] satisfies SampleInput<JustifyInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as JustifyState | undefined;
    if (!s) return { ok: false, label: 'no lines' };
    const ok = s.result.length > 0 && s.result.every((l) => l.length === s.maxWidth);
    return { ok, label: JSON.stringify(s.result) };
  },
};
