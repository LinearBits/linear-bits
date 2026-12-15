import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, GridBoard, type ArrayPointer } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
} from '@linear-anim/runtime';

interface SSFInput {
  sentence: string[];
  rows: number;
  cols: number;
}

interface SSFState {
  sentence: string[];
  rows: number;
  cols: number;
  text: string; // the sentence joined with single spaces plus one trailing space
  start: number; // characters of the endlessly repeated text placed so far
  cut: number | null; // start + cols for the row being placed, before the repair
  row: number | null; // row just placed
  screen: string[]; // what each finished row shows
  done: boolean;
}

/** The word of `text` that covers position `at` (which is not a space). */
function wordAt(text: string, at: number): string {
  let from = at;
  while (from > 0 && text[from - 1] !== ' ') from--;
  let to = at;
  while (to < text.length && text[to] !== ' ') to++;
  return text.slice(from, to);
}

function record({ sentence, rows, cols }: SSFInput): Frame<SSFState>[] {
  const text = `${sentence.join(' ')} `;
  const n = text.length;
  const stream = (from: number, to: number) => {
    let out = '';
    for (let k = from; k < to; k++) out += text[k % n];
    return out;
  };
  let start = 0;
  let cut: number | null = null;
  let row: number | null = null;
  const screen: string[] = [];

  const { emit, frames } = createRecorder<SSFState>(() => ({
    sentence,
    rows,
    cols,
    text,
    start,
    cut,
    row,
    screen: screen.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `${rows}×${cols}`,
    `How many copies of [${sentence.map((x) => `"${x}"`).join(', ')}] fit on ${rows} rows × ${cols} columns without splitting a word? Join the words with a trailing space, "${text}" (L = ${n}), repeated forever; start counts the characters already placed.`,
    {},
  );

  for (let r = 0; r < rows; r++) {
    const from = start;
    start += cols;
    cut = start;
    row = r;
    const at = start % n;
    const spot = start >= n ? `text[${start} mod ${n}] = text[${at}]` : `text[${at}]`;
    let caption: string;
    if (text[at] === ' ') {
      screen.push(stream(from, from + cols));
      start++;
      caption = `Row ${r}: start ${from} + ${cols} = ${cut} lands on a space (${spot}), so the row ends exactly at a word boundary; skip that space: start = ${start}. The row shows "${screen[r]}".`;
    } else {
      const word = wordAt(text, at);
      while (start > 0 && text[(start - 1) % n] !== ' ') start--;
      if (start === cut) {
        screen.push(stream(from, start).trimEnd());
        caption = `Row ${r}: start ${from} + ${cols} = ${cut} lands on the first letter of "${word}" (${spot} = '${text[at]}'), so the row already ends at a word boundary and start stays ${start}; "${word}" opens the next row. The row shows "${screen[r]}".`;
      } else if (start === from) {
        screen.push('');
        caption = `Row ${r}: start ${from} + ${cols} = ${cut} lands inside "${word}" (${spot} = '${text[at]}'), and backing up to the start of that word returns all the way to ${start}: "${word}" is wider than ${cols} columns, so this row stays blank.`;
      } else {
        screen.push(stream(from, start).trimEnd());
        caption = `Row ${r}: start ${from} + ${cols} = ${cut} lands inside "${word}" (${spot} = '${text[at]}'), so back up to the start of that word: start = ${start}. "${word}" moves to the next row and this row shows "${screen[r]}".`;
      }
    }
    emit('ROW', `row ${r}: start ${start}`, caption, {});
  }

  const answer = Math.floor(start / n);
  cut = null;
  row = null;
  emit(
    'DONE',
    `${answer}×`,
    `After ${rows} rows start = ${start}. Every ${n} characters is one full copy, so the answer is ${start} / ${n} = ${answer}${start % n ? `, with ${start % n} characters of the next copy already on the screen` : ''}.`,
    { done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SSFState>) {
  const s = frame.state;
  const n = s.text.length;
  const grid = Array.from({ length: s.rows }, (_, r) => {
    const line = s.screen[r] ?? '';
    return Array.from({ length: s.cols }, (_, c) => line[c] ?? '');
  });
  const cellTone = (r: number, c: number) => {
    const line = s.screen[r];
    if (line === undefined) return '';
    if (r === s.row) return c < line.length ? 'path' : 'water';
    return c < line.length ? 'visited' : 'water';
  };
  const ring = s.text.split('').map((ch) => (ch === ' ' ? '·' : ch));
  const pointers: ArrayPointer[] = [
    { i: s.start % n, label: `start mod ${n}`, tone: 'accent', place: 'above' },
  ];
  if (s.cut !== null && s.cut % n !== s.start % n) {
    pointers.push({ i: s.cut % n, label: 'cut', tone: 'warn', place: 'below' });
  }
  const rail = (
    <>
      <RailGroup label="counter">
        <RailStat k="row" v={s.row ?? '—'} tone="accent" />
        <RailStat k="start" v={s.start} />
        <RailStat k="mod L" v={s.start % n} />
      </RailGroup>
      <RailResult
        label="copies"
        value={s.done ? `${Math.floor(s.start / n)}×` : `${Math.floor(s.start / n)}…`}
        tone={s.done ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className="flex flex-col gap-3">
        <GridBoard grid={grid} cellTone={cellTone} />
        <ArrayRow values={ring} pointers={pointers} windowRange={null} />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<SSFState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const n = s.text.length;
  return (
    <VizInspector>
      <VizStatRow k="screen" v={`${s.rows}×${s.cols}`} />
      <VizStatRow k="text" v={`"${s.text}" (L = ${n})`} />
      <VizStatRow k="row" v={s.row ?? '—'} />
      <VizStatRow k="start" v={s.start} />
      <VizStatRow k="start mod L" v={s.start % n} />
      <VizStatRow
        k="answer"
        v={s.done ? `${Math.floor(s.start / n)}×` : '…placing rows'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-83-sentence-screen-fitting';
export const title = 'Sentence Screen Fitting';

export const simulator: ProblemSimulator = {
  inputs: [
    {
      id: 'hello-world',
      label: '["hello","world"] on 2 × 8',
      value: { sentence: ['hello', 'world'], rows: 2, cols: 8 },
    },
    {
      id: 'a-bcd-e',
      label: '["a","bcd","e"] on 3 × 6',
      value: { sentence: ['a', 'bcd', 'e'], rows: 3, cols: 6 },
    },
    {
      id: 'too-long',
      label: '["abcdef"] on 3 × 4 (word too wide)',
      value: { sentence: ['abcdef'], rows: 3, cols: 4 },
      hint: 'Expected 0: a 6-letter word never fits in 4 columns, so every row stays blank. The back-up loop must stop at start = 0, and a rows × cols ÷ L estimate wrongly says 1.',
    },
  ] satisfies SampleInput<SSFInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SSFState | undefined;
    const v = s ? Math.floor(s.start / s.text.length) : 0;
    return { ok: true, label: `${v}×` };
  },
};
