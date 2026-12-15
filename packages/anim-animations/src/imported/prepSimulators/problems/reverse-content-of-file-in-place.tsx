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

interface ReverseFileInput {
  content: string;
}

interface ReverseFileState {
  bytes: string[];
  i: number | null;
  j: number | null;
  done: boolean;
}

function record({ content }: ReverseFileInput): Frame<ReverseFileState>[] {
  const bytes = content.split('');
  let i = 0;
  let j = bytes.length - 1;

  const { emit, frames } = createPrepRecorder<ReverseFileState>(() => ({
    bytes: bytes.slice(),
    i,
    j,
    done: false,
  }));

  emit(
    'READ',
    `${bytes.length} bytes`,
    `\`os.ReadFile(path)\` loads all ${bytes.length} byte(s) into memory. Index \`i\` starts at 0 and \`j\` at ${j}; they swap and step toward the center while i < j.`,
    { i, j },
  );

  while (i < j) {
    // Swap first, so this frame shows the two bytes trading places under i and j.
    const [a, b] = [bytes[i]!, bytes[j]!];
    [bytes[i]!, bytes[j]!] = [b, a];
    emit(
      'SWAP',
      `'${a}'↔'${b}'`,
      `Swap bytes at indices ${i} and ${j}: '${a}' moves to index ${j} and '${b}' to index ${i}. Next, i++ and j--.`,
      { i, j },
    );
    i++;
    j--;
    emit(
      'ADVANCE',
      `i=${i} j=${j}`,
      i < j
        ? `Pointers advanced to i=${i}, j=${j}. More swaps remain.`
        : i === j
          ? `i and j meet on the middle byte '${bytes[i]!}' — it has no partner and stays put. Reversal complete.`
          : `i=${i} has passed j=${j} — every pair is swapped. Reversal complete.`,
      { i, j },
    );
  }

  emit(
    'WRITE',
    'WriteFile',
    `\`os.WriteFile(path, data, 0644)\` writes the reversed bytes back to the same file, which now reads "${bytes.join('')}".`,
    { i, j, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<ReverseFileState>) {
  const s = frame.state;
  // i rides above the bytes and j below, so both stay visible when they meet on the middle byte.
  const pointers: ArrayPointer[] = [];
  if (!s.done) {
    if (s.i !== null) pointers.push({ i: s.i, label: 'i', tone: 'accent', place: 'above' });
    if (s.j !== null) pointers.push({ i: s.j, label: 'j', tone: 'warn', place: 'below' });
  }
  const tone = (idx: number) => {
    if (s.done) return 'found';
    if (s.i !== null && s.j !== null && s.i <= s.j && (s.i === idx || s.j === idx)) return 'match';
    return '';
  };
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        in-place reversal · i={s.i ?? '—'} j={s.j ?? '—'}
      </div>
      <ArrayRow values={s.bytes} cellTone={tone} pointers={pointers} windowRange={null} />
      {s.done && (
        <div className={cn('mt-1 font-mono text-good', vizText.base)}>
          → &quot;{s.bytes.join('')}&quot;
        </div>
      )}
    </div>
  );
}

function Inspector({ frame }: InspectorProps<ReverseFileState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="j" v={s.j ?? '—'} />
      <VizStatRow k="len" v={s.bytes.length} />
      <VizStatRow k="result" v={s.done ? s.bytes.join('') : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-reverse-content-of-file-in-place';
export const title = 'Reverse content of file in place';









const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-streams-io-reverse-content-of-file-in-place');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'rc1', label: '"hello"', value: { content: 'hello' } },
    { id: 'rc2', label: '"abcd"', value: { content: 'abcd' } },
    {
      id: 'rc3',
      label: '"" (empty file)',
      hint: 'Expect "": an empty file has nothing to swap — i = 0 already lies past j = -1, so the loop never runs and the file is written back empty.',
      value: { content: '' },
    },
  ] satisfies SampleInput<ReverseFileInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ReverseFileState | undefined;
    if (!s?.done) return { ok: false, label: 'incomplete' };
    return { ok: true, label: `"${s.bytes.join('')}"` };
  },
};
