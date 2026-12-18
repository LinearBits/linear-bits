import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { ArrayRow, GridBoard, type ArrayPointer } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface SSFInput {
  sentence: string[];
  rows: number;
  cols: number;
}

interface CacheState {
  sentence: string[];
  rows: number;
  cols: number;
  phase: 'cache' | 'rows' | 'done';
  /** nextStart[w] / completed[w]; null = not cached yet. */
  nextStart: (number | null)[];
  completed: (number | null)[];
  /** Words a row starting at each word shows (for drawing the screen). */
  rowText: (string | null)[];
  /** Precompute pass: the start word being simulated, the word index and used columns. */
  start: number | null;
  index: number | null;
  used: number;
  count: number;
  /** The trial row being laid out in the precompute pass. */
  trial: string;
  /** Row pass. */
  row: number | null;
  rowStart: number | null;
  screen: string[];
  total: number;
  answer: number | null;
}

function record({ sentence, rows, cols }: SSFInput): Frame<CacheState>[] {
  const k = sentence.length;
  const nextStart: (number | null)[] = new Array(k).fill(null);
  const completed: (number | null)[] = new Array(k).fill(null);
  const rowText: (string | null)[] = new Array(k).fill(null);
  let phase: CacheState['phase'] = 'cache';
  let start: number | null = null;
  let index: number | null = null;
  let used = 0;
  let count = 0;
  let trial = '';
  let row: number | null = null;
  let rowStart: number | null = null;
  const screen: string[] = [];
  let total = 0;
  let answer: number | null = null;
  const { emit, frames } = createRecorder<CacheState>(() => ({
    sentence,
    rows,
    cols,
    phase,
    nextStart: nextStart.slice(),
    completed: completed.slice(),
    rowText: rowText.slice(),
    start,
    index,
    used,
    count,
    trial,
    row,
    rowStart,
    screen: screen.slice(),
    total,
    answer,
  }));

  emit(
    'INIT',
    `${k} start words`,
    `Row transition cache: a row's layout depends only on which word starts it, and there ${k === 1 ? 'is only 1 start word' : `are only ${k} start words`}. Make nextStart and completed, one slot per word, then simulate one row from each start.`,
    {},
  );

  for (let s = 0; s < k; s++) {
    start = s;
    index = s;
    used = 0;
    count = 0;
    trial = '';
    emit(
      'START',
      `start = ${s}`,
      `Simulate one row of ${cols} columns that starts with "${sentence[s]}" (word ${s}): used = 0, index = ${s}, count = 0.`,
      {},
    );
    while (used + sentence[index]!.length <= cols) {
      const word = sentence[index]!;
      const before = used;
      used += word.length + 1;
      trial = trial ? `${trial} ${word}` : word;
      index++;
      emit(
        'PLACE',
        `"${word}" used ${used}`,
        `"${word}" fits: ${before} + ${word.length} ≤ ${cols}. Place it plus one space: used = ${used}, index = ${index}.`,
        {},
      );
      if (index === k) {
        index = 0;
        count++;
        emit(
          'WRAP',
          `copy ${count}`,
          `That was the last word, so one full copy of the sentence ends in this row: index wraps to 0, count = ${count}.`,
          {},
        );
      }
    }
    nextStart[s] = index;
    completed[s] = count;
    rowText[s] = trial;
    const blocker = sentence[index]!;
    emit(
      'CACHE',
      `w${s} → w${index}, +${count}`,
      `"${blocker}" does not fit (${used} + ${blocker.length} > ${cols}), so the row ends. Cache it: nextStart[${s}] = ${index}, completed[${s}] = ${count}.`,
      {},
    );
  }

  phase = 'rows';
  start = null;
  index = null;
  used = 0;
  count = 0;
  trial = '';
  total = 0;
  rowStart = 0;
  emit(
    'WALK',
    'total = 0',
    `Now walk the ${rows} rows with lookups only: total = 0, and the first row starts at word 0.`,
    {},
  );

  for (let r = 0; r < rows; r++) {
    row = r;
    const from: number = rowStart!;
    const gained = completed[from]!;
    total += gained;
    screen.push(rowText[from]!);
    emit(
      'ROW',
      `row ${r}: +${gained}`,
      `Row ${r} starts at word ${from} ("${sentence[from]}"): completed[${from}] = ${gained}, so total = ${total}.`,
      {},
    );
    rowStart = nextStart[from]!;
    emit(
      'JUMP',
      `next w${rowStart}`,
      r + 1 < rows
        ? `nextStart[${from}] = ${rowStart}, so row ${r + 1} starts at word ${rowStart} ("${sentence[rowStart]}"), with no re-measuring.`
        : `nextStart[${from}] = ${rowStart}: start moves to word ${rowStart}, but no rows are left.`,
      {},
    );
  }

  phase = 'done';
  answer = total;
  emit(
    'DONE',
    `${answer}×`,
    `After ${rows} rows total = ${answer}: the sentence fits ${answer} ${answer === 1 ? 'time' : 'times'}, using ${k} row ${k === 1 ? 'simulation' : 'simulations'} plus ${rows} ${rows === 1 ? 'lookup' : 'lookups'}.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CacheState>) {
  const s = frame.state;
  const caching = s.phase === 'cache';
  const lines = caching ? [s.trial] : s.screen;
  const height = caching ? 1 : s.rows;
  const grid = Array.from({ length: height }, (_, r) => {
    const line = lines[r] ?? '';
    return Array.from({ length: s.cols }, (_, c) => line[c] ?? '');
  });
  const cellTone = (r: number, c: number) => {
    const line = lines[r];
    if (line === undefined) return '';
    const current = caching || r === s.row;
    if (c < line.length) return current ? 'path' : 'visited';
    return 'water';
  };
  const pointers: ArrayPointer[] = [];
  if (caching && s.start !== null) {
    pointers.push({ i: s.start, label: 'start', tone: 'accent', place: 'above' });
    if (s.index !== null)
      pointers.push({ i: s.index, label: 'index', tone: 'warn', place: 'below' });
  } else if (s.phase === 'rows' && s.rowStart !== null) {
    pointers.push({ i: s.rowStart, label: 'start', tone: 'accent', place: 'above' });
  }
  const cache = s.sentence.map((_, w) =>
    s.nextStart[w] === null
      ? { label: `w${w}: …`, tone: undefined }
      : {
          label: `w${w} → w${s.nextStart[w]} (+${s.completed[w]})`,
          tone: s.phase === 'rows' && s.rowStart === w ? ('accent' as const) : ('good' as const),
        },
  );
  const rail = (
    <>
      <RailGroup label={caching ? 'trial row' : 'rows'}>
        {caching ? (
          <>
            <RailStat k="used" v={`${s.used}/${s.cols}`} tone="accent" />
            <RailStat k="count" v={s.count} />
          </>
        ) : (
          <>
            <RailStat k="row" v={s.row ?? '—'} tone="accent" />
            <RailStat k="lookups" v={s.screen.length} />
          </>
        )}
      </RailGroup>
      <RailStack label="cache" items={cache} highlightEnd="none" />
      <RailResult
        label="copies"
        value={s.answer !== null ? `${s.answer}×` : s.phase === 'rows' ? `${s.total}…` : '…'}
        tone={s.phase === 'done' ? 'good' : 'accent'}
      />
    </>
  );
  return (
    <VizStage rail={rail}>
      <div className="flex flex-col gap-3">
        <GridBoard grid={grid} cellTone={cellTone} />
        <ArrayRow values={s.sentence} pointers={pointers} windowRange={null} />
      </div>
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CacheState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="screen" v={`${s.rows}×${s.cols}`} />
      <VizStatRow
        k="phase"
        v={s.phase === 'cache' ? 'building cache' : s.phase === 'rows' ? 'walking rows' : 'done'}
      />
      <VizStatRow k="start word" v={s.phase === 'cache' ? (s.start ?? '—') : (s.rowStart ?? '—')} />
      <VizStatRow k="used" v={s.phase === 'cache' ? s.used : '—'} />
      <VizStatRow k="total" v={s.total} />
      <VizStatRow k="answer" v={s.answer !== null ? `${s.answer}×` : '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-83-sentence-screen-fitting';
export const approachId = 'row-transition-cache';

export const simulator: AlternativeSimulator = {
  time: 'O(S·C + R)',
  space: 'O(S)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CacheState | undefined;
    return { ok: true, label: `${s?.answer ?? 0}×` };
  },
};
