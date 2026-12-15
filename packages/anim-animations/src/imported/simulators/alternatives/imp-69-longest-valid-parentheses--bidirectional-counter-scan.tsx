import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import { Cell, Cells, DpCanvas, Hopper, Track } from '../problems/dp-canvas';

interface LVPInput {
  s: string;
}

interface ScanState {
  s: string;
  /** 1 = left to right, 2 = right to left. */
  pass: 1 | 2;
  index: number | null;
  /** Where the current counted window starts (pass 1) or ends (pass 2). */
  anchor: number;
  openings: number;
  closings: number;
  best: number;
  bestRun: [number, number] | null;
  /** Indices where a reset happened, so the board can show the cut. */
  cuts: number[];
  done: boolean;
}

function record({ s }: LVPInput): Frame<ScanState>[] {
  const n = s.length;
  let pass: 1 | 2 = 1;
  let index: number | null = null;
  let anchor = 0;
  let openings = 0;
  let closings = 0;
  let best = 0;
  let bestRun: [number, number] | null = null;
  let cuts: number[] = [];
  let done = false;
  const { emit, frames } = createRecorder<ScanState>(() => ({
    s,
    pass,
    index,
    anchor,
    openings,
    closings,
    best,
    bestRun,
    cuts: cuts.slice(),
    done,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Two counters instead of a stack: best, openings and closings all start at 0. Scan left to right, then right to left; equal counts mean the window is balanced.`,
    {},
  );

  for (let i = 0; i < n; i++) {
    index = i;
    const ch = s[i]!;
    if (ch === '(') openings += 1;
    else closings += 1;
    const counted = ch === '(' ? `openings = ${openings}` : `closings = ${closings}`;
    if (openings === closings && 2 * closings > best) {
      best = 2 * closings;
      bestRun = [anchor, i];
      emit(
        'BEST',
        `best=${best}`,
        `s[${i}] is "${ch}", so ${counted}. Counts are equal (${openings} = ${closings}), so ${anchor}..${i} is balanced: best = 2 × ${closings} = ${best}.`,
        {},
      );
    } else if (openings === closings) {
      emit(
        'EVEN',
        `${openings}=${closings}`,
        `s[${i}] is "${ch}", so ${counted}. Counts are equal, but 2 × ${closings} = ${2 * closings} is not longer than best ${best}, so best stays.`,
        {},
      );
    } else if (closings > openings) {
      openings = 0;
      closings = 0;
      cuts = [...cuts, i];
      anchor = i + 1;
      emit(
        'RESET',
        `reset at ${i}`,
        `s[${i}] is ")" and closings now outnumber openings, so no valid run can cross index ${i}. Reset both counters to 0 and start again at ${i + 1}.`,
        {},
      );
    } else {
      emit(
        ch === '(' ? 'OPEN' : 'CLOSE',
        counted,
        `s[${i}] is "${ch}", so ${counted}. Openings ${openings} vs closings ${closings}: not balanced yet, keep scanning.`,
        {},
      );
    }
  }

  pass = 2;
  index = null;
  openings = 0;
  closings = 0;
  anchor = n - 1;
  cuts = [];
  emit(
    'TURN',
    'right to left',
    `The forward scan misses runs where "(" outnumber ")" to the end (best ${best} so far). Reset both counters and scan from the right with the roles swapped.`,
    {},
  );

  for (let i = n - 1; i >= 0; i--) {
    index = i;
    const ch = s[i]!;
    if (ch === '(') openings += 1;
    else closings += 1;
    const counted = ch === '(' ? `openings = ${openings}` : `closings = ${closings}`;
    if (openings === closings && 2 * openings > best) {
      best = 2 * openings;
      bestRun = [i, anchor];
      emit(
        'RBEST',
        `best=${best}`,
        `s[${i}] is "${ch}", so ${counted}. Counts are equal (${openings} = ${closings}), so ${i}..${anchor} is balanced: best = 2 × ${openings} = ${best}.`,
        {},
      );
    } else if (openings === closings) {
      emit(
        'REVEN',
        `${openings}=${closings}`,
        `s[${i}] is "${ch}", so ${counted}. Counts are equal, but 2 × ${openings} = ${2 * openings} is not longer than best ${best}, so best stays.`,
        {},
      );
    } else if (openings > closings) {
      openings = 0;
      closings = 0;
      cuts = [...cuts, i];
      anchor = i - 1;
      emit(
        'RRESET',
        `reset at ${i}`,
        `s[${i}] is "(" and, reading backwards, openings now outnumber closings, so no valid run can cross index ${i}. Reset both counters to 0.`,
        {},
      );
    } else {
      emit(
        ch === '(' ? 'ROPEN' : 'RCLOSE',
        counted,
        `s[${i}] is "${ch}", so ${counted}. Openings ${openings} vs closings ${closings}: not balanced yet, keep scanning left.`,
        {},
      );
    }
  }

  index = null;
  done = true;
  emit(
    'DONE',
    `${best}`,
    best === 0
      ? `Both scans are over and no window ever balanced, so the longest valid parentheses substring of "${s}" has length 0.`
      : `Both scans are over. The longest balanced window is ${bestRun![0]}..${bestRun![1]}, so the answer is ${best}, found with two counters and no stack.`,
    {},
    'good',
  );
  return frames;
}

const SCAN_STEPS = [
  { id: 'forward', label: 'Scan →' },
  { id: 'backward', label: 'Scan ←' },
  { id: 'done', label: 'Answer' },
] as const;

function View({ frame }: PluginViewProps<ScanState>) {
  const st = frame.state;
  const letters = st.s.split('');
  const cut = new Set(st.cuts);
  const inWindow = (k: number) =>
    st.index !== null &&
    (st.pass === 1 ? k >= st.anchor && k <= st.index : k <= st.anchor && k >= st.index);
  const step = st.done ? 2 : st.pass === 1 ? 0 : 1;
  const story = st.done
    ? `length ${st.best}`
    : st.index === null
      ? st.pass === 1
        ? `"${st.s}"`
        : 'scan from the right'
      : `s[${st.index}]='${st.s[st.index]}'`;
  return (
    <DpCanvas
      steps={SCAN_STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'pass', v: st.pass === 1 ? '→' : '←' },
        { k: 'open', v: String(st.openings) },
        { k: 'close', v: String(st.closings) },
        { k: 'best', v: String(st.best), ...(st.done ? { tone: 'yes' as const } : {}) },
        { k: 'memory', v: 'O(1)' },
      ]}
    >
      <Track n={letters.length}>
        <Cells n={letters.length}>
          {letters.map((letter, k) => {
            const inBest = st.bestRun !== null && k >= st.bestRun[0] && k <= st.bestRun[1];
            const tone =
              st.index === k
                ? 'is-now'
                : st.done && inBest
                  ? 'is-good'
                  : cut.has(k)
                    ? 'is-bad'
                    : inWindow(k)
                      ? 'is-pick'
                      : inBest
                        ? 'is-good'
                        : '';
            return <Cell key={k} i={k} value={letter} tone={tone} indexOutside />;
          })}
        </Cells>
        <Hopper at={st.index} label="i" />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ScanState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="s" v={`"${st.s}"`} />
      <VizStatRow k="pass" v={st.pass === 1 ? 'left → right' : 'right → left'} />
      <VizStatRow k="index" v={st.index !== null ? `${st.index} ('${st.s[st.index]}')` : '—'} />
      <VizStatRow k="openings" v={st.openings} />
      <VizStatRow k="closings" v={st.closings} />
      <VizStatRow k="best" v={st.best} />
      <VizStatRow k="answer" v={st.done ? st.best : '…scanning'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-69-longest-valid-parentheses';
export const approachId = 'bidirectional-counter-scan';

export const simulator: AlternativeSimulator = {
  time: 'O(N)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const st = frames[frames.length - 1]?.state as ScanState | undefined;
    return { ok: true, label: `length ${st ? st.best : 0}` };
  },
};
