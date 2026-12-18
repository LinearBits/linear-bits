import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import type { AlternativeSimulator } from '../types';
import {
  Cell,
  Cells,
  DpCanvas,
  Hopper,
  Lane,
  Track,
  useReplacedValues,
} from '../problems/dp-canvas';

interface SplitInput {
  s: string;
}

interface SplitState {
  s: string;
  /** cost[k] = leftB + remainingA for the boundary before s[k]; -1 = not tried yet. */
  cost: number[];
  /** Boundary being tried (0..n), or null before the counts exist. */
  split: number | null;
  /** Character just moved to the left side of the boundary. */
  index: number | null;
  remainingA: number | null;
  leftB: number;
  best: number | null;
  done: boolean;
}

const EMPTY = -1;
const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function record({ s }: SplitInput): Frame<SplitState>[] {
  const n = s.length;
  const cost = new Array<number>(n + 1).fill(EMPTY);
  let split: number | null = null;
  let index: number | null = null;
  let remainingA: number | null = null;
  let leftB = 0;
  let best: number | null = null;
  let done = false;
  const { emit, frames } = createRecorder<SplitState>(() => ({
    s,
    cost: cost.slice(),
    split,
    index,
    remainingA,
    leftB,
    best,
    done,
  }));

  emit(
    'INIT',
    `s="${s}"`,
    `Split-point counts: pick a boundary in "${s}", keep every 'a' left of it and every 'b' right of it. A boundary costs (b's on its left) + (a's on its right). remainingA starts at 0.`,
    {},
  );

  remainingA = 0;
  for (let i = 0; i < n; i++) if (s[i] !== 'b') remainingA++;
  split = 0;
  emit(
    'COUNT',
    `remainingA=${remainingA}`,
    `The first loop counts every non-'b' character: remainingA = ${remainingA}. With the boundary before s[0], all ${plural(remainingA, "'a' is", "'a's are")} on the wrong side.`,
    {},
  );

  leftB = 0;
  best = remainingA;
  cost[0] = remainingA;
  emit(
    'START',
    `best=${best}`,
    `Boundary 0 (before s[0]): leftB = 0 b's on the left and remainingA = ${remainingA} a's on the right, so best starts at 0 + ${remainingA} = ${best}.`,
    {},
  );

  for (let i = 0; i < n; i++) {
    index = i;
    split = i;
    if (s[i] === 'b') {
      leftB++;
      emit(
        'MOVE_B',
        `leftB=${leftB}`,
        `s[${i}]='b' crosses to the left of the boundary, where a 'b' must be deleted: leftB = ${leftB}.`,
        {},
      );
    } else {
      remainingA--;
      emit(
        'MOVE_A',
        `remainingA=${remainingA}`,
        `s[${i}]='a' crosses to the left of the boundary, where an 'a' is allowed: remainingA drops to ${remainingA}.`,
        {},
      );
    }
    split = i + 1;
    const here = leftB + remainingA;
    cost[i + 1] = here;
    if (here < best) {
      const was = best;
      best = here;
      emit(
        'BEST',
        `best=${best}`,
        `Boundary ${i + 1} (after s[${i}]): leftB + remainingA = ${leftB} + ${remainingA} = ${here}, below best ${was}, so best = ${best}.`,
        {},
      );
    } else {
      emit(
        'KEEP',
        `${here} ≥ ${best}`,
        `Boundary ${i + 1} (after s[${i}]): leftB + remainingA = ${leftB} + ${remainingA} = ${here}, not below best ${best}, so best stays ${best}.`,
        {},
      );
    }
  }

  index = null;
  done = true;
  const at = cost.indexOf(best);
  split = at;
  emit(
    'DONE',
    `${best} deletions`,
    `Every boundary is priced. The cheapest is boundary ${at} at ${best}: return ${plural(best, 'deletion', 'deletions')}, after one counting pass and one boundary pass.`,
    {},
    'good',
  );
  return frames;
}

const STEPS = [
  { id: 'count', label: 'Count' },
  { id: 'sweep', label: 'Sweep' },
  { id: 'done', label: 'Answer' },
] as const;

function shown(cost: readonly number[]) {
  return cost.map((value) => (value === EMPTY ? '·' : value));
}

function View({ frame, previousFrame }: PluginViewProps<SplitState>) {
  const s = frame.state;
  const type = frame.move.type;
  const letters = s.s.split('');
  const values = shown(s.cost);
  const replaced = useReplacedValues(
    values,
    previousFrame ? shown(previousFrame.state.cost) : null,
  );
  const step = s.done ? 2 : type === 'INIT' || type === 'COUNT' ? 0 : 1;
  const story = s.done
    ? `${s.best} deletions`
    : s.split === null
      ? `"${s.s}"`
      : type === 'COUNT'
        ? `remainingA = ${s.remainingA}`
        : `cut ${s.split}: ${s.leftB} + ${s.remainingA}`;
  return (
    <DpCanvas
      steps={STEPS}
      step={step}
      story={story}
      meta={[
        { k: 'leftB', v: String(s.leftB) },
        { k: 'remA', v: s.remainingA === null ? '—' : String(s.remainingA) },
        {
          k: 'best',
          v: s.best === null ? '…' : String(s.best),
          ...(s.done ? { tone: 'yes' as const } : {}),
        },
      ]}
    >
      <Lane label="s">
        <Track n={letters.length}>
          <Cells n={letters.length}>
            {letters.map((letter, i) => {
              const left = s.split !== null && i < s.split;
              const wrong = s.split === null ? false : left ? letter === 'b' : letter !== 'b';
              const tone =
                s.split === null
                  ? 'is-dim'
                  : i === s.index
                    ? 'is-now'
                    : wrong
                      ? 'is-bad'
                      : 'is-good';
              return <Cell key={i} i={i} value={letter} tone={tone} indexOutside />;
            })}
          </Cells>
          <Hopper at={s.index} label={s.index !== null ? `'${s.s[s.index]}'` : 'i'} />
        </Track>
      </Lane>
      <Lane label="cut">
        <Track n={values.length}>
          <Cells n={values.length}>
            {values.map((value, k) => {
              const tone =
                s.done && k === s.split
                  ? 'is-good'
                  : !s.done && k === s.split && value !== '·'
                    ? 'is-now'
                    : value === '·'
                      ? 'is-dim'
                      : value === s.best
                        ? 'is-good'
                        : '';
              return (
                <Cell key={k} i={k} value={value} tone={tone} prev={replaced[k]} indexOutside />
              );
            })}
          </Cells>
          <Hopper at={s.split} label="cut" tone={s.done ? 'good' : 'accent'} />
        </Track>
      </Lane>
    </DpCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SplitState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="s" v={`"${s.s}"`} />
      <VizStatRow k="boundary" v={s.split ?? '—'} />
      <VizStatRow k="leftB" v={s.leftB} />
      <VizStatRow k="remainingA" v={s.remainingA ?? '—'} />
      <VizStatRow k="best" v={s.best ?? '…'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-75-minimum-deletions-to-make-string-balanced';
export const approachId = 'split-point-prefix-suffix-counts';

export const simulator: AlternativeSimulator = {
  time: 'O(N)',
  space: 'O(1)',
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const v = (frames[frames.length - 1]?.state as SplitState | undefined)?.best ?? 0;
    return { ok: true, label: `${v} deletions` };
  },
};
