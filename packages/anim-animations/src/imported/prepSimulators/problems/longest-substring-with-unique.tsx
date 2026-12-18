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
  type RowLink,
  type ShelfProbe,
  type TileTone,
  type Tone,
} from './hash-family-kit';

interface LongestUniqueInput {
  s: string;
}

interface LongestUniqueState {
  chars: string[];
  l: number; // left edge of the current window
  r: number | null; // right edge (index just read); null before the scan
  jumped: number | null; // index left jumped past (the old duplicate), else null
  last: [string, number][]; // last-seen index per character stored so far
  windowLen: number | null; // r - l + 1 for the current window
  best: number; // best window length seen so far
  done: boolean;
}

function record({ s }: LongestUniqueInput): Frame<LongestUniqueState>[] {
  const chars = s.split('');
  const last = new Map<string, number>();
  let l = 0;
  let best = 0;

  const { emit, frames } = createPrepRecorder<LongestUniqueState>(() => ({
    chars,
    l,
    r: null,
    jumped: null,
    last: [...last.entries()],
    windowLen: null,
    best,
    done: false,
  }));

  emit(
    'INIT',
    `"${s}"`,
    `Longest substring with all-unique characters. Slide a window over "${s}" with left edge l and right edge r, remembering the last index each character appeared at. Whenever the incoming character was already inside the window, jump l past that old copy so the window stays duplicate-free.`,
    {},
  );

  for (let r = 0; r < chars.length; r++) {
    const c = chars[r]!;
    const idx = last.has(c!) ? last.get(c!)! : undefined;
    let jumped: number | null = null;

    if (idx !== undefined && idx >= l) {
      const before = l;
      jumped = idx;
      l = idx + 1;
      emit(
        'JUMP',
        `l→${l}`,
        `'${c}' at index ${r} was last seen at index ${idx}, which is inside the window (${idx} ≥ l = ${before}). That is a duplicate, so jump l to ${idx} + 1 = ${l} to drop the old '${c}' and keep every character unique.`,
        { r, jumped, l },
      );
    } else if (idx !== undefined) {
      emit(
        'STALE',
        `stale '${c}'`,
        `Read '${c}' at index ${r}. Its last copy at index ${idx} is left of l = ${l}, so it is already outside the window: the entry is stale and l must not move back. The window [${l}..${r}] is still all-unique.`,
        { r },
      );
    } else {
      emit(
        'READ',
        `read '${c}'`,
        `Read '${c}' at index ${r}. It has not appeared before, so l stays at ${l} and the window [${l}..${r}] is still all-unique.`,
        { r },
      );
    }

    last.set(c!, r);
    const windowLen = r - l + 1;
    const improved = windowLen > best;
    if (improved) best = windowLen;
    emit(
      improved ? 'BEST' : 'RECORD',
      improved ? `best=${best}` : `len=${windowLen}`,
      improved
        ? `Record last['${c}'] = ${r}. The window [${l}..${r}] has length ${windowLen}, which beats the previous best, so best = ${windowLen}.`
        : `Record last['${c}'] = ${r}. The window [${l}..${r}] has length ${windowLen}, which does not beat the current best of ${best}.`,
      { r, windowLen, l, best },
      improved ? 'good' : undefined,
    );
  }

  emit(
    'DONE',
    `${best}`,
    `Scanned the whole string. The longest window that stayed all-unique had length ${best}.`,
    { done: true, best },
    'good',
  );
  return frames;
}

const LONGEST_UNIQUE_STEPS = [
  { id: 'read', label: 'Read' },
  { id: 'look', label: 'Look up' },
  { id: 'record', label: 'Record' },
  { id: 'best', label: 'Best' },
] as const;

/** The first window that reached the best length (the one the scan reported). */
function bestWindow(chars: readonly string[]): [number, number] | null {
  const last = new Map<string, number>();
  let l = 0;
  let best = 0;
  let span: [number, number] | null = null;
  for (let r = 0; r < chars.length; r++) {
    const idx = last.get(chars[r]!);
    if (idx !== undefined && idx >= l) l = idx + 1;
    last.set(chars[r]!, r);
    if (r - l + 1 > best) {
      best = r - l + 1;
      span = [l, r];
    }
  }
  return span;
}

function View({ frame, previousFrame }: PluginViewProps<LongestUniqueState>) {
  const s = frame.state;
  const move = frame.move.type;
  const step = s.done ? 3 : move === 'BEST' || move === 'RECORD' ? 2 : s.r !== null ? 1 : 0;
  const diff = diffMap(s.last, previousFrame?.state.last);
  const lastOf = new Map(s.last);
  const c = s.r !== null ? s.chars[s.r]! : null;
  // On STALE the map still holds the old copy, left of l.
  const stale = move === 'STALE' && c !== null ? (lastOf.get(c) ?? null) : null;
  const improved = move === 'BEST';
  const win = s.done
    ? bestWindow(s.chars)
    : s.r !== null && s.r >= s.l
      ? ([s.l, s.r] as [number, number])
      : null;
  const inWin = (index: number) => !!win && index >= win[0] && index <= win[1];
  const story = s.done
    ? `longest unique = ${s.best}`
    : c === null
      ? `slide l..r over ${s.chars.length} chars`
      : move === 'JUMP'
        ? `'${c}' dup at ${s.jumped} → l = ${s.l}`
        : move === 'STALE'
          ? `'${c}' at ${stale} < l · stale`
          : move === 'READ'
            ? `'${c}' unseen · l stays ${s.l}`
            : improved
              ? `len ${s.windowLen} → best ${s.best}`
              : `len ${s.windowLen} ≤ best ${s.best}`;
  const cells: RowCell[] = s.chars.map((value, index) => {
    let tone: Tone | '' = '';
    if (s.done) tone = inWin(index) ? 'good' : 'dim';
    else if (s.r !== null) {
      if (improved && inWin(index)) tone = 'good';
      else if (index === s.r) tone = 'now';
      else if (move === 'JUMP' && index === s.jumped) tone = 'bad';
      else if (index === stale) tone = 'look';
      else if (inWin(index)) tone = 'mem';
      else if (index < s.l) tone = 'dim';
    }
    if (index !== s.r || s.done) return { value, tone };
    const sub =
      move === 'JUMP'
        ? { sub: `last ${s.jumped}`, subTone: 'bad' as const }
        : move === 'STALE'
          ? { sub: `last ${stale}`, subTone: 'look' as const }
          : move === 'READ'
            ? { sub: 'new', subTone: '' as const }
            : s.windowLen !== null
              ? {
                  sub: `len ${s.windowLen}`,
                  subTone: improved ? ('good' as const) : ('mem' as const),
                }
              : {};
    return { value, tone, ...sub };
  });
  const links: RowLink[] =
    s.r === null || s.done
      ? []
      : move === 'JUMP' && s.jumped !== null
        ? [{ from: s.r, to: s.jumped, tone: 'bad', label: `dup '${c}'` }]
        : stale !== null
          ? [{ from: s.r, to: stale, tone: 'look', label: 'stale' }]
          : [];
  const probe: ShelfProbe | null =
    c === null || s.done
      ? null
      : move === 'JUMP'
        ? { k: `'${c}'`, state: 'warn', note: `dup at ${s.jumped}` }
        : move === 'STALE'
          ? { k: `'${c}'`, state: 'miss', note: `stale ${stale}` }
          : move === 'READ'
            ? { k: `'${c}'`, state: 'miss', note: 'unseen' }
            : null;
  const tileTone = (ch: string, idx: number): TileTone | undefined => {
    if (s.done) return inWin(idx) ? 'pick' : 'dim';
    if (ch === c) {
      if (move === 'JUMP') return 'miss';
      if (move === 'STALE') return 'look';
      if (diff.added.has(ch)) return 'new';
      if (diff.was.has(ch)) return 'bump';
    }
    return idx < s.l ? 'dim' : undefined;
  };
  const sameEdge = s.r !== null && s.r === s.l;
  return (
    <ArrayCanvas
      className="hk-board"
      steps={LONGEST_UNIQUE_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'l', v: String(s.l) },
        { k: 'r', v: s.r === null ? '—' : String(s.r) },
        { k: 'len', v: s.windowLen === null ? '—' : String(s.windowLen) },
        { k: 'best', v: String(s.best), ...(s.done || improved ? { tone: 'yes' as const } : {}) },
      ]}
    >
      <HashRow
        cells={cells}
        linkGutter
        pointers={[
          {
            at: s.done || s.r === null ? null : s.l,
            label: 'l',
            tone: 'good',
            ...(sameEdge ? { side: 'left' as const } : {}),
          },
          { at: s.done ? null : s.r, label: 'r', ...(sameEdge ? { side: 'right' as const } : {}) },
        ]}
        spans={win ? [{ l: win[0], r: win[1], tone: s.done || improved ? 'good' : 'mem' }] : []}
        links={links}
      />
      <MapShelf
        label="last"
        kv="char → last index"
        probe={probe}
        limit={8}
        tiles={s.last.map(([ch, idx]) => ({
          id: ch,
          k: `'${ch}'`,
          v: idx,
          tone: tileTone(ch, idx),
          ...(diff.was.has(ch) ? { was: diff.was.get(ch) as number } : {}),
        }))}
      />
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LongestUniqueState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const cur = s.r !== null && s.r >= 0 && s.r < s.chars.length ? s.chars[s.r]! : '—';
  return (
    <VizInspector>
      <VizStatRow k="l (left)" v={s.l} />
      <VizStatRow k="r (right)" v={s.r ?? '—'} />
      <VizStatRow k="char[r]" v={cur} />
      <VizStatRow k="window len" v={s.windowLen ?? '—'} />
      <VizStatRow k="map size" v={s.last.length} />
      <VizStatRow k="best" v={s.best} />
    </VizInspector>
  );
}

export const manifestId = 'prep-strings-longest-substring-with-unique';
export const title = 'Longest substring with unique';

const practiceQuiz: QuizQuestion[] = workedPrepPracticeQuiz(
  'prep-strings-longest-substring-with-unique',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    { id: 'lsu1', label: '"abcabcbb" → 3', value: { s: 'abcabcbb' } },
    { id: 'lsu2', label: '"pwwkew" → 3', value: { s: 'pwwkew' } },
    {
      id: 'lsu3',
      label: '"abba" → 2',
      value: { s: 'abba' },
      hint: 'Length 2 ("ab" or "ba"). At the last a, its old copy at index 0 is left of l = 2, so l stays put. Jumping to last + 1 without the ≥ l check would move l back to 1 and report 3 for "bba", which repeats b.',
    },
    {
      id: 'lsu4',
      label: '"dvdf" → 3',
      value: { s: 'dvdf' },
      hint: 'Length 3 ("vdf"). At the second d, l jumps just past the first d (to 1), keeping v. Restarting the window at the repeated d instead would lose v and report 2.',
    },
  ] satisfies SampleInput<LongestUniqueInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LongestUniqueState | undefined;
    const best = s ? s.best : 0;
    return { ok: true, label: `${best}` };
  },
};
