import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import {
  Cell,
  Cells,
  DP_STEPS,
  DpCanvas,
  Hopper,
  Track,
  dpPhase,
  useReplacedValues,
} from '../problems/dp-canvas';

interface DecodeInput {
  s: string;
}

interface TableState {
  s: string;
  /** The ways table exactly as the code holds it (zeros until written). */
  ways: number[];
  /** Highest index the loop has reached; cells above it are not touched yet. */
  reached: number;
  index: number | null;
  /** Source cell the current step reads (index−1 or index−2). */
  from: number | null;
  done: boolean;
}

const waysLabel = (count: number) => `${count} ${count === 1 ? 'way' : 'ways'}`;

function record({ s }: DecodeInput): Frame<TableState>[] {
  const n = s.length;
  const ways = new Array<number>(n + 1).fill(0);
  let reached = -1;
  let index: number | null = null;
  let from: number | null = null;
  let done = false;
  const { emit, frames } = createRecorder<TableState>(() => ({
    s,
    ways: ways.slice(),
    reached,
    index,
    from,
    done,
  }));

  if (n === 0 || s[0] === '0') {
    emit(
      'INIT',
      `s="${s}"`,
      n === 0
        ? `The string is empty, so there is nothing to decode.`
        : `"${s}" starts with '0', and no letter maps to 0, so no decoding exists.`,
      {},
    );
    done = true;
    emit('DONE', '0 ways', `Return 0: "${s}" cannot be decoded at all.`, {}, 'bad');
    return frames;
  }

  emit(
    'INIT',
    `s="${s}"`,
    `"${s}" does not start with '0', so make ways[0..${n}], all 0. ways[i] counts the decodings of the first i digits, and the whole table is kept.`,
    {},
  );

  ways[0] = 1;
  ways[1] = 1;
  reached = 1;
  emit(
    'BASE',
    'ways[0]=ways[1]=1',
    `ways[0] = 1 (the empty prefix decodes one way) and ways[1] = 1 (s[0]='${s[0]}' alone is one letter).`,
    {},
  );

  for (let i = 2; i <= n; i++) {
    index = i;
    reached = i;
    const digit = s[i - 1]!;
    if (digit !== '0') {
      from = i - 1;
      const before = ways[i]!;
      ways[i] = before + ways[i - 1]!;
      emit(
        'ONE',
        `ways[${i}]+=ways[${i - 1}]`,
        `index ${i}: s[${i - 1}]='${digit}' is not '0', so it can stand alone: ways[${i}] += ways[${i - 1}] → ${before} + ${ways[i - 1]} = ${ways[i]}.`,
        {},
      );
    } else {
      from = null;
      emit(
        'NO_ONE',
        `s[${i - 1}]='0'`,
        `index ${i}: s[${i - 1}]='0' cannot stand alone, so ways[${i}] takes nothing from ways[${i - 1}] and stays ${ways[i]}.`,
        {},
      );
    }
    const pair = s.slice(i - 2, i);
    const twoDigits = Number(s[i - 2]) * 10 + Number(s[i - 1]);
    if (twoDigits >= 10 && twoDigits <= 26) {
      from = i - 2;
      const before = ways[i]!;
      ways[i] = before + ways[i - 2]!;
      emit(
        'TWO',
        `ways[${i}]+=ways[${i - 2}]`,
        `twoDigits = "${pair}" = ${twoDigits}, inside 10–26, so the pair is one letter: ways[${i}] += ways[${i - 2}] → ${before} + ${ways[i - 2]} = ${ways[i]}.`,
        {},
      );
    } else {
      from = null;
      emit(
        'NO_TWO',
        `"${pair}" ✗`,
        `twoDigits = "${pair}" = ${twoDigits}, outside 10–26 (${s[i - 2] === '0' ? 'a code never starts with 0' : `${twoDigits} > 26`}), so ways[${i}] stays ${ways[i]}.`,
        {},
      );
    }
  }

  index = n;
  from = null;
  done = true;
  const answer = ways[n]!;
  emit(
    'DONE',
    waysLabel(answer),
    answer === 0
      ? `Return ways[${n}] = 0: "${s}" cannot be decoded at all. The table used ${n + 1} cells where the rolling pair needs 2.`
      : `Return ways[${n}] = ${answer}: "${s}" decodes in ${waysLabel(answer)}. The table used ${n + 1} cells where the rolling pair needs 2.`,
    {},
    answer === 0 ? 'bad' : 'good',
  );
  return frames;
}

function shown(state: TableState) {
  return state.ways.map((value, i) => (i > state.reached ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<TableState>) {
  const s = frame.state;
  const values = shown(s);
  const replaced = useReplacedValues(values, previousFrame ? shown(previousFrame.state) : null);
  const n = s.s.length;
  const ans = s.done ? s.ways[n]! : null;
  const type = frame.move.type;
  const story = s.done
    ? waysLabel(ans ?? 0)
    : s.index === null
      ? `"${s.s}"`
      : type === 'ONE'
        ? `ways[${s.index}] += ways[${s.index - 1}]`
        : type === 'TWO'
          ? `ways[${s.index}] += ways[${s.index - 2}]`
          : `ways[${s.index}] = ${s.ways[s.index]}`;
  return (
    <DpCanvas
      steps={DP_STEPS}
      step={dpPhase(type, s.done)}
      story={story}
      meta={[
        { k: 's', v: `"${s.s}"` },
        { k: 'index', v: s.index == null ? '—' : String(s.index) },
        { k: 'cells', v: String(s.ways.length) },
        {
          k: 'ways',
          v: s.done ? String(ans) : '…',
          ...(s.done ? { tone: (ans ?? 0) > 0 ? ('yes' as const) : ('no' as const) } : {}),
        },
      ]}
    >
      <Track n={values.length}>
        <Cells n={values.length}>
          {values.map((value, i) => {
            const tone =
              s.done && i === n
                ? (ans ?? 0) > 0
                  ? 'is-good'
                  : 'is-bad'
                : s.index === i
                  ? type === 'NO_ONE' || type === 'NO_TWO'
                    ? 'is-bad'
                    : 'is-now'
                  : s.from === i
                    ? 'is-pick'
                    : value === '·'
                      ? 'is-dim'
                      : '';
            return <Cell key={i} i={i} value={value} tone={tone} prev={replaced[i]} indexOutside />;
          })}
        </Cells>
        <Hopper at={s.index} label="index" />
        <Hopper
          at={s.from}
          label={s.index !== null && s.from === s.index - 2 ? 'i−2' : 'i−1'}
          tone={s.index !== null && s.from === s.index - 2 ? 'bad' : 'good'}
          side={s.index !== null && s.from === s.index - 2 ? 'right' : 'left'}
        />
      </Track>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TableState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="string" v={`"${s.s}"`} />
      <VizStatRow k="index" v={s.index ?? '—'} />
      <VizStatRow k="ways" v={`[${shown(s).join(', ')}]`} />
      <VizStatRow k="answer" v={s.done ? waysLabel(s.ways[s.s.length]!) : '…filling'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-78-decode-ways';
export const approachId = 'bottom-up-decoding-table';

export const simulator: AlternativeSimulator = {
  time: 'O(N)',
  space: 'O(N)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TableState | undefined;
    const v = s ? s.ways[s.s.length]! : 0;
    return v > 0 ? { ok: true, label: waysLabel(v) } : { ok: false, label: '0 ways' };
  },
};
