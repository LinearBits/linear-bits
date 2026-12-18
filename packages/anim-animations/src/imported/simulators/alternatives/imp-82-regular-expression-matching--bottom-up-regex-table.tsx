import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import {
  DP_STEPS,
  DpCanvas,
  DpTable,
  type DpCoord,
  dpPhase,
  useReplacedGrid,
} from '../problems/dp-canvas';

interface ReInput {
  s: string;
  p: string;
}

interface TableState {
  s: string;
  p: string;
  /** (S + 1) × (P + 1); matches[i][j] = does s[:i] match p[:j]. null = not visited yet (still false in the code). */
  matches: (boolean | null)[][];
  cur: DpCoord | null;
  sources: DpCoord[];
  filled: number;
  answer: boolean | null;
  done: boolean;
}

const prefix = (text: string, upTo: number) => `"${text.slice(0, upTo)}"`;
const yes = (value: boolean) => (value ? 'true' : 'false');

function record({ s, p }: ReInput): Frame<TableState>[] {
  const S = s.length;
  const P = p.length;
  const matches: (boolean | null)[][] = Array.from({ length: S + 1 }, () =>
    new Array<boolean | null>(P + 1).fill(null),
  );
  const at = (i: number, j: number) => matches[i]![j] === true;
  let cur: DpCoord | null = null;
  let sources: DpCoord[] = [];
  let filled = 0;
  let answer: boolean | null = null;
  let done = false;
  const { emit, frames } = createRecorder<TableState>(() => ({
    s,
    p,
    matches: matches.map((row) => row.slice()),
    cur,
    sources: sources.slice(),
    filled,
    answer,
    done,
  }));
  const set = (i: number, j: number, value: boolean) => {
    if (matches[i]![j] === null) filled += 1;
    matches[i]![j] = value;
  };

  emit(
    'INIT',
    `${S + 1}×${P + 1} table`,
    `Bottom-up: matches[i][j] says whether the first i characters of "${s}" match the first j of "${p}". Allocate the ${S + 1} × ${P + 1} table (all false; · = not written yet) and fill it row by row.`,
    {},
  );

  set(0, 0, true);
  cur = [0, 0];
  emit(
    'BASE',
    'matches[0][0]=true',
    `matches[0][0] = true: the empty string matches the empty pattern.`,
    {},
  );

  for (let j = 2; j <= P; j++) {
    cur = [0, j];
    if (p[j - 1] === '*') {
      set(0, j, at(0, j - 2));
      sources = [[0, j - 2]];
      emit(
        'EDGE',
        `matches[0][${j}]=${yes(at(0, j))}`,
        `Empty string vs ${prefix(p, j)}: p[${j - 1}] is '*', so "${p[j - 2]}*" can take zero copies: matches[0][${j}] = matches[0][${j - 2}] = ${yes(at(0, j))}.`,
        {},
      );
    } else {
      set(0, j, false);
      sources = [];
      emit(
        'EDGE',
        `matches[0][${j}]=false`,
        `Empty string vs ${prefix(p, j)}: p[${j - 1}] = '${p[j - 1]}' is not a star, so it needs a character: matches[0][${j}] stays false.`,
        {},
      );
    }
  }

  for (let i = 1; i <= S; i++) {
    for (let j = 1; j <= P; j++) {
      cur = [i, j];
      const pc = p[j - 1]!;
      const sc = s[i - 1]!;
      const head = `${prefix(s, i)} vs ${prefix(p, j)}`;
      if (pc === '*' && j >= 2) {
        set(i, j, at(i, j - 2));
        sources = [[i, j - 2]];
        const prev = p[j - 2]!;
        const fits = prev === '.' || prev === sc;
        emit(
          'STAR',
          `matches[${i}][${j}]=${yes(at(i, j))}`,
          `${head}: '*' first tries zero copies of '${prev}': matches[${i}][${j}] = matches[${i}][${j - 2}] = ${yes(at(i, j))}.${fits ? '' : ` '${prev}' cannot absorb s[${i - 1}] = '${sc}', so that is final.`}`,
          {},
        );
        if (fits) {
          const before = at(i, j);
          set(i, j, before || at(i - 1, j));
          sources = [[i - 1, j]];
          emit(
            'REPEAT',
            `matches[${i}][${j}]=${yes(at(i, j))}`,
            `'${prev}' ${prev === '.' ? 'matches any character' : `equals s[${i - 1}]`}, so the star may also eat '${sc}': matches[${i}][${j}] = ${yes(before)} || matches[${i - 1}][${j}] (${yes(at(i - 1, j))}) = ${yes(at(i, j))}.`,
            {},
          );
        }
      } else if (pc === '.' || pc === sc) {
        set(i, j, at(i - 1, j - 1));
        sources = [[i - 1, j - 1]];
        emit(
          'MATCH',
          `matches[${i}][${j}]=${yes(at(i, j))}`,
          `${head}: p[${j - 1}] = '${pc}' ${pc === '.' ? 'matches any character' : `equals s[${i - 1}]`}, so drop both: matches[${i}][${j}] = matches[${i - 1}][${j - 1}] = ${yes(at(i, j))}.`,
          {},
        );
      } else {
        set(i, j, false);
        sources = [];
        emit(
          'MISS',
          `matches[${i}][${j}]=false`,
          `${head}: p[${j - 1}] = '${pc}' ≠ s[${i - 1}] = '${sc}' and is not a star, so matches[${i}][${j}] stays false.`,
          {},
        );
      }
    }
  }

  answer = at(S, P);
  cur = [S, P];
  sources = [];
  done = true;
  emit(
    'DONE',
    answer ? 'match ✓' : 'no match ✗',
    `matches[${S}][${P}] = ${yes(answer)}: "${s}" ${answer ? 'matches' : 'does not match'} "${p}" as a whole. All ${S} × ${P} inner cells were computed, needed or not.`,
    {},
    answer ? 'good' : 'bad',
  );
  return frames;
}

function shownTable(state: TableState) {
  return state.matches.map((row) => row.map((value) => (value === null ? '·' : value ? '✓' : '✗')));
}

function View({ frame, previousFrame }: PluginViewProps<TableState>) {
  const st = frame.state;
  const cells = shownTable(st);
  const prev = useReplacedGrid(cells, previousFrame ? shownTable(previousFrame.state) : null);
  const total = (st.s.length + 1) * (st.p.length + 1);
  const curVal = st.cur ? st.matches[st.cur[0]]![st.cur[1]] : null;
  const story = st.done
    ? st.answer
      ? 'match'
      : 'no match'
    : st.cur
      ? `matches[${st.cur[0]}][${st.cur[1]}]`
      : `"${st.s}" ~ "${st.p}"`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(frame.move.type, st.done)}
      story={story}
      meta={[
        { k: 's[:i]', v: st.cur ? prefix(st.s, st.cur[0]) : '—' },
        { k: 'p[:j]', v: st.cur ? prefix(st.p, st.cur[1]) : '—' },
        { k: 'written', v: `${st.filled}/${total}` },
        {
          k: 'match',
          v:
            st.answer === null
              ? curVal == null
                ? '…'
                : curVal
                  ? '✓'
                  : '✗'
              : st.answer
                ? 'yes'
                : 'no',
          ...(st.done ? { tone: st.answer ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <DpTable
        cells={cells}
        rowHeads={['∅', ...st.s.split('')]}
        colHeads={['∅', ...st.p.split('')]}
        active={st.cur}
        sources={st.sources}
        prev={prev}
        done={st.done}
      />
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TableState>) {
  if (!frame) return <VizEmpty />;
  const st = frame.state;
  const curVal = st.cur ? st.matches[st.cur[0]]![st.cur[1]] : null;
  return (
    <VizInspector>
      <VizStatRow k="string" v={`"${st.s}"`} />
      <VizStatRow k="pattern" v={`"${st.p}"`} />
      <VizStatRow k="cell" v={st.cur ? `matches[${st.cur[0]}][${st.cur[1]}]` : '—'} />
      <VizStatRow k="value" v={curVal == null ? '—' : curVal ? '✓ true' : '✗ false'} />
      <VizStatRow k="cells filled" v={st.filled} />
      <VizStatRow
        k="answer"
        v={st.answer === null ? '…filling' : st.answer ? 'match ✓' : 'no match ✗'}
      />
    </VizInspector>
  );
}

export const manifestId = 'imp-82-regular-expression-matching';
export const approachId = 'bottom-up-regex-table';

export const simulator: AlternativeSimulator = {
  time: 'O(S·P)',
  space: 'O(S·P)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1]?.state as TableState | undefined;
    const v = last?.answer ?? false;
    return { ok: v, label: v ? 'match' : 'no match' };
  },
};
