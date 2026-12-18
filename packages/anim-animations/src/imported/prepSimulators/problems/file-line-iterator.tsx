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

interface FileLineInput {
  content: string;
}

interface FileLineState {
  lines: string[];
  lineIdx: number | null;
  /** The line hasNext() scanned and parked; null once next() handed it over. */
  current: string | null;
  output: string[];
  /** Result of the latest hasNext() call; null before the first call. */
  hasNext: boolean | null;
  done: boolean;
}

/** bufio.ScanLines semantics: no phantom line after a final newline, CR dropped. */
function scanLines(content: string): string[] {
  if (content === '') return [];
  const lines = content.split('\n');
  if (content.endsWith('\n')) lines.pop();
  return lines.map((line) => line.replace(/\r$/, ''));
}

const quoted = (line: string) => (line === '' ? '"" (a blank line)' : `"${line}"`);

function record({ content }: FileLineInput): Frame<FileLineState>[] {
  const lines = scanLines(content);
  const output: string[] = [];
  let lineIdx = -1;

  const { emit, frames } = createPrepRecorder<FileLineState>(() => ({
    lines,
    lineIdx: lineIdx >= 0 ? lineIdx : null,
    current: null,
    output: output.slice(),
    hasNext: null,
    done: false,
  }));

  emit(
    'INIT',
    'open file',
    `hasNext parks the next line. next hands that line over and clears the park. A second hasNext reuses the park.`,
  );

  while (lineIdx + 1 < lines.length) {
    lineIdx++;
    const line = lines[lineIdx]!;
    emit(
      'HASNEXT',
      'Scan() = true',
      `\`hasNext()\`: nothing is parked, so \`scanner.Scan()\` reads line ${lineIdx + 1}, ${quoted(line)}, and parks it — returns true.${lineIdx === 0 ? ' A second hasNext() now would reuse this parked line instead of scanning past it.' : ''}`,
      { lineIdx, hasNext: true, current: line },
    );
    output.push(line);
    emit(
      'NEXT',
      `line ${lineIdx + 1}`,
      `\`next()\` hands over the parked \`scanner.Text()\` = ${quoted(line)} and clears the park. Yielded so far: [${output.map((l) => `"${l}"`).join(', ')}].`,
      { lineIdx, hasNext: true, current: null },
      'good',
    );
  }

  const why =
    lines.length === 0
      ? ' The file is empty, so the very first `hasNext()` is false and `next()` is never called.'
      : content.endsWith('\n')
        ? ' The final newline only ended the last line — it does not add an empty one.'
        : ' The last line had no newline; `Scan()` still returned it at end of file.';
  emit(
    'DONE',
    `${output.length} lines`,
    `\`hasNext()\`: nothing is parked and \`scanner.Scan()\` returns false at end of file (\`Err()\` is nil). Iterated ${output.length} line(s).${why}`,
    { hasNext: false, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<FileLineState>) {
  const s = frame.state;
  return (
    <div className="board-area">
      <div className={cn(vizText.sm, 'text-ink3')}>
        hasNext() ={' '}
        <span className="font-mono text-ink">{s.hasNext === null ? '—' : String(s.hasNext)}</span>
        {' · '}parked ={' '}
        {s.current !== null ? (
          <span className="font-mono text-accent">&quot;{s.current}&quot;</span>
        ) : (
          <span className="font-mono text-ink3">—</span>
        )}
      </div>
      <div className="space-y-1">
        {s.lines.map((line, i) => (
          <div
            key={i}
            className={cn(
              'rounded border px-2 py-1 font-mono',
              vizText.sm,
              s.lineIdx === i
                ? 'border-accent bg-accentbg text-accent'
                : i < (s.lineIdx ?? -1)
                  ? 'border-edge2 bg-panel2 text-ink3'
                  : 'border-edge2 text-ink',
            )}
          >
            {i + 1}: {line || '(empty line)'}
          </div>
        ))}
      </div>
      <div className={cn('mt-2 font-mono', vizText.sm, s.done ? 'text-good' : 'text-ink3')}>
        yielded [{s.output.map((l) => `"${l}"`).join(', ')}]
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<FileLineState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="line idx" v={s.lineIdx ?? '—'} />
      <VizStatRow k="hasNext()" v={s.hasNext === null ? '—' : String(s.hasNext)} />
      <VizStatRow k="parked" v={s.current === null ? '—' : `"${s.current}"`} />
      <VizStatRow k="yielded" v={s.output.length} />
      <VizStatRow k="total lines" v={s.lines.length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-streams-io-file-line-iterator';
export const title = 'File line iterator';

const practiceQuiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'The file is "alpha\\nbeta\\ngamma" and nothing is parked. What does the first hasNext do?',
    choices: [
      { label: 'Return "alpha". hasNext yields the line' },
      { label: 'Park "alpha" and return true. The line is not yielded yet', correct: true },
      { label: 'Scan through beta. hasNext reads two lines ahead' },
      { label: 'Return false. The file has not been opened' },
    ],
    explain:
      'Nothing is parked, so Scan reads "alpha" and parks it. hasNext only reports that a line is waiting.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: '"alpha" is already parked, and hasNext is called again. What happens?',
    choices: [
      { label: 'Scan again and park "beta". The first line is skipped' },
      { label: 'Reuse the parked "alpha" and return true. Do not scan', correct: true },
      { label: 'Clear the park and return false' },
      { label: 'Yield "alpha" and park "beta"' },
    ],
    explain: 'A second hasNext must not skip a line. The parked "alpha" is still waiting for next.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: '"alpha" is parked. What does next return?',
    choices: [
      { label: '"beta". next scans the following line' },
      { label: '"alpha", then the park is cleared', correct: true },
      { label: '"alpha\\n". The newline stays on the line' },
      { label: 'true. next only reports that a line remains' },
    ],
    explain:
      'next hands over the parked text and clears the park. The newline is not part of the line.',
  },
  {
    id: 'medium-edge',
    difficulty: 'Medium',
    prompt: 'The file is "alpha\\n\\nbeta\\n". How many lines are yielded?',
    choices: [
      { label: '2. A blank line and a trailing newline are both ignored' },
      {
        label: '3 lines ["alpha", "", "beta"]: blank middle counts, final LF does not',
        correct: true,
      },
      { label: '4. The trailing newline is an extra empty line' },
      { label: '1. Only lines with letters count' },
    ],
    explain: 'The empty middle line is a real line. The final newline only ends "beta".',
  },
];
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'fli1', label: '3 lines', value: { content: 'alpha\nbeta\ngamma' } },
    { id: 'fli2', label: '2 lines', value: { content: 'hello\nworld' } },
    {
      id: 'fli3',
      label: 'blank line + trailing newline',
      value: { content: 'alpha\n\nbeta\n' },
      hint: '["alpha", "", "beta"]: the blank middle line is a real (empty) line, and the final newline only ends beta, so there is no fourth, phantom line.',
    },
  ] satisfies SampleInput<FileLineInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as FileLineState | undefined;
    return s?.done
      ? { ok: true, label: JSON.stringify(s.output) }
      : { ok: false, label: 'incomplete' };
  },
};
