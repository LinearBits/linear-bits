import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { workedPrepPracticeQuiz } from '../workedPrepPracticeQuizzes.ts';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  diffMap,
  HashRow,
  MapShelf,
  type RowCell,
  type ShelfProbe,
  type ShelfTile,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface RansomInput {
  note: string;
  magazine: string;
}

interface RansomState {
  note: string[]; // ransom note chars we must spell
  magazine: string; // original magazine string (for display)
  cnt: [string, number][]; // remaining letters available, char -> count
  i: number | null; // index in the note currently being spent
  cur: string | null; // note[i]!, the char we are trying to take
  available: number | null; // remaining count of cur before this step
  result: boolean | null; // final verdict once known
  done: boolean;
}

function record({ note, magazine }: RansomInput): Frame<RansomState>[] {
  const noteChars = note.split('');
  const cnt = new Map<string, number>();

  const { emit, frames } = createPrepRecorder<RansomState>(() => ({
    note: noteChars,
    magazine,
    cnt: [...cnt.entries()],
    i: null,
    cur: null,
    available: null,
    result: null,
    done: false,
  }));

  emit(
    'INIT',
    `note "${note}"`,
    `Ransom Note: can we spell "${note}" using only the letters in the magazine "${magazine}", each magazine letter used at most once? Count every magazine letter, then spend one per note letter.`,
    {},
  );

  for (let k = 0; k < magazine.length; k++) {
    const ch = magazine[k]!;
    cnt.set(ch!, (cnt.get(ch!) ?? 0) + 1);
    emit(
      'COUNT',
      `${ch}:${cnt.get(ch!)}`,
      `Tally the magazine: letter '${ch}' now has count ${cnt.get(ch!)}. This map is our pool of spendable letters.`,
      {},
    );
  }

  for (let i = 0; i < noteChars.length; i++) {
    const c = noteChars[i]!;
    const have = cnt.get(c!) ?? 0;
    emit(
      'CHECK',
      `need '${c}'`,
      `Note position ${i} needs letter '${c}'. We have ${have} of them left in the pool. Is that at least one?`,
      { i, cur: c, available: have },
    );
    if (have === 0) {
      emit(
        'FAIL',
        `no '${c}'`,
        `The pool has zero '${c}' left, so the note cannot be spelled. Return false.`,
        { i, cur: c, available: 0, result: false, done: true },
        'bad',
      );
      return frames;
    }
    cnt.set(c!, have - 1);
    emit(
      'SPEND',
      `${c}:${have - 1}`,
      `Spend one '${c}' from the pool: its count drops ${have} → ${have - 1}. Move to the next note letter.`,
      { i, cur: c, available: have - 1 },
    );
  }

  emit(
    'DONE',
    'true',
    `Every note letter was covered by the magazine pool. The note can be spelled — return true.`,
    { result: true, done: true },
    'good',
  );
  return frames;
}

const RANSOM_STEPS = [
  { id: 'count', label: 'Count pile' },
  { id: 'need', label: 'Need' },
  { id: 'spend', label: 'Spend' },
  { id: 'answer', label: 'Answer' },
] as const;

function View({ frame, previousFrame }: PluginViewProps<RansomState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'SPEND' ? 2 : move === 'CHECK' ? 1 : 0;
  const diff = diffMap(s.cnt, previousFrame?.state.cnt);
  const left = new Map(s.cnt);
  const mag = s.magazine.split('');
  const total = new Map<string, number>();
  for (const c of mag) total.set(c, (total.get(c) ?? 0) + 1);
  const pileSize = s.cnt.reduce((sum, [, n]) => sum + n, 0);
  const counting = move === 'COUNT';
  // While counting nothing is spent yet, so the pile size is how far the tally has read.
  const k = counting ? pileSize - 1 : null;
  const counted = k === null ? undefined : mag[k];
  const pooled = move !== 'INIT' && move !== 'COUNT';
  const failed = s.result === false;

  const seen = new Map<string, number>();
  const magCells: RowCell[] = mag.map((c, index) => {
    const nth = (seen.get(c) ?? 0) + 1;
    seen.set(c, nth);
    let tone: Tone | '' = '';
    if (!pooled) {
      if (k !== null) tone = index === k ? 'now' : index < k ? 'mem' : '';
    } else {
      // The first `spent` copies of a letter are the ones the note has used.
      const spent = (total.get(c) ?? 0) - (left.get(c) ?? 0);
      if (s.result === true) tone = nth <= spent ? 'good' : 'dim';
      else if (nth <= spent)
        tone = move === 'SPEND' && c === s.cur && nth === spent ? 'now' : 'dim';
      else tone = move === 'CHECK' && c === s.cur && nth === spent + 1 ? 'look' : 'mem';
    }
    return { value: c, tone };
  });

  const noteCells: RowCell[] = s.note.map((c, index) => {
    const at = index === s.i;
    let tone: Tone | '' = '';
    if (s.result === true) tone = 'good';
    else if (s.i !== null) {
      if (at) tone = failed ? 'bad' : 'now';
      else if (index < s.i) tone = 'mem';
      else if (failed) tone = 'dim';
    }
    const sub =
      !at || s.available === null
        ? {}
        : move === 'SPEND'
          ? { sub: `→ ${s.available}`, subTone: 'now' as const }
          : {
              sub: `has ${s.available}`,
              subTone: s.available > 0 ? ('look' as const) : ('bad' as const),
            };
    return { value: c, tone, ...sub };
  });

  const tiles: ShelfTile[] = s.cnt.map(([c, n]) => {
    let tone: TileTone | undefined;
    if (s.done) tone = failed && c === s.cur ? 'miss' : 'dim';
    else if (counting) tone = diff.added.has(c) ? 'new' : diff.was.has(c) ? 'bump' : undefined;
    else if (c === s.cur) tone = move === 'SPEND' ? 'bump' : 'look';
    else if (n === 0) tone = 'dim';
    return {
      id: c,
      k: c,
      v: n,
      pips: n,
      tone,
      ...(diff.was.has(c) ? { was: diff.was.get(c) as number } : {}),
    };
  });
  // A note letter the magazine never had still shows, at 0, so the failing count is on the board.
  if (s.cur !== null && !left.has(s.cur)) {
    tiles.push({ id: s.cur, k: s.cur, v: 0, tone: failed ? 'miss' : 'look' });
  }

  const probe: ShelfProbe | null =
    s.cur === null
      ? null
      : move === 'CHECK'
        ? { k: s.cur, state: 'ask', note: `has ${s.available ?? 0}` }
        : move === 'SPEND'
          ? { k: s.cur, state: 'hit', note: 'take 1' }
          : failed
            ? { k: s.cur, state: 'miss', note: 'none left' }
            : null;

  const intro = `spell "${s.note.join('')}"`;
  const story =
    s.result === true
      ? 'note spelled → true'
      : failed && s.cur !== null
        ? `no '${s.cur}' left → false`
        : move === 'SPEND' && s.cur !== null
          ? `spend '${s.cur}' → ${s.available ?? 0} left`
          : move === 'CHECK' && s.cur !== null
            ? `need '${s.cur}' · ${s.available ?? 0} left`
            : counted !== undefined
              ? `pile['${counted}'] = ${left.get(counted) ?? 0}`
              : intro.length <= 32
                ? intro
                : `spell ${s.note.length} letters`;

  return (
    <ArrayCanvas
      className="hk-board hk-dense"
      steps={RANSOM_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'need', v: s.cur === null ? '—' : `'${s.cur}'` },
        { k: 'left', v: s.available === null ? '—' : String(s.available) },
        { k: 'pile', v: String(pileSize) },
        {
          k: 'spell',
          v: s.result === null ? '…' : String(s.result),
          ...(s.result === true ? { tone: 'yes' as const } : failed ? { tone: 'no' as const } : {}),
        },
      ]}
    >
      <HashRow label="mag" cells={magCells} pointers={[{ at: k, label: 'k' }]} />
      <HashRow
        label="note"
        cells={noteCells}
        pointers={[
          {
            at: s.result === true ? null : s.i,
            label: 'i',
            ...(failed ? { tone: 'bad' as const } : {}),
          },
        ]}
      />
      <MapShelf
        label="pile"
        kv="char → left"
        probe={probe}
        tiles={tiles}
        limit={8}
        empty="nothing counted"
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<RansomState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="note" v={`"${s.note.join('')}"`} />
      <VizStatRow k="i" v={s.i ?? '—'} />
      <VizStatRow k="need char" v={s.cur ? `'${s.cur}'` : '—'} />
      <VizStatRow k="available" v={s.available ?? '—'} />
      <VizStatRow k="distinct in pool" v={s.cnt.length} />
      <VizStatRow k="result" v={s.result === null ? (s.done ? 'none' : '…') : String(s.result)} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-ransom-note';
export const title = 'Ransom note';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz('prep-strings-ransom-note');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'rn1', label: '"aab" from "baa" → true', value: { note: 'aab', magazine: 'baa' } },
    { id: 'rn2', label: '"aa" from "ab" → false', value: { note: 'aa', magazine: 'ab' } },
    {
      id: 'rn3',
      label: '"cat" from "attack" → true',
      value: { note: 'cat', magazine: 'attack' },
      hint: 'The magazine holds a:2, t:2, c:1, k:1; the note spends one c, one a and one t, and leftover magazine letters do not matter — return true.',
    },
  ] satisfies SampleInput<RansomInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as RansomState | undefined;
    const ok = s?.result === true;
    return { ok, label: ok ? 'true' : 'false' };
  },
};
