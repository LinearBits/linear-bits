import practiceQuiz from '@linearbits/course-design/problem-quizzes/amount-of-new-area-painted-each-day' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface PaintInput {
  paint: [number, number][];
}

interface PaintState {
  maxR: number;
  jump: number[];
  results: number[];
  day: number;
  newCount: number;
  op: string;
  done: boolean;
}

function record({ paint }: PaintInput): Frame<PaintState>[] {
  let maxR = 0;
  for (const [, r] of paint) if (r > maxR) maxR = r;
  const jump = new Array(maxR + 1).fill(0);
  const results: number[] = [];

  const { emit, frames } = createPrepRecorder<PaintState>(() => ({
    maxR,
    jump: jump.slice(),
    results: results.slice(),
    day: 0,
    newCount: 0,
    op: '',
    done: false,
  }));

  emit(
    'INIT',
    `${paint.length} days`,
    'A bare cell is counted and jumps to the next unit. A painted cell hops and repoints to the day end.',
    {},
  );

  for (let day = 0; day < paint.length; day++) {
    const [l, r] = paint[day]!;
    let cnt = 0;
    let hops = 0;
    let i = l;
    while (i < r) {
      if (jump[i]! === 0) {
        jump[i]! = i + 1;
        cnt++;
        i++;
      } else {
        const next = jump[i]!;
        jump[i]! = r;
        hops++;
        i = next;
      }
    }
    results.push(cnt);
    emit(
      'PAINT',
      `day ${day + 1}: [${l},${r}) → ${cnt}`,
      `Day ${day + 1}: paint [${l}, ${r}). ${cnt > 0 ? `${cnt} bare cell${cnt === 1 ? '' : 's'} painted, ${cnt === 1 ? 'set' : 'each set'} to jump[i] = i + 1` : 'No bare cell left in this range'}${hops > 0 ? `; ${hops} hop${hops === 1 ? '' : 's'} over old paint, each hopped cell repointed to ${r}` : ''}. New area today: ${cnt}.`,
      { day: day + 1, newCount: cnt, op: `[${l},${r}) → ${cnt}` },
      'good',
    );
  }

  emit(
    'DONE',
    results.join(', '),
    `Done. New area per day: [${results.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<PaintState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const displayLen = Math.min(s.maxR, 16);
  let totalPainted = 0;
  for (let i = 0; i < s.maxR; i++) {
    if ((s.jump[i] ?? 0) > i) totalPainted++;
  }

  const step = s.done ? 3 : s.day > 0 ? (s.newCount > 0 ? 1 : 2) : 0;

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: String(r),
    tag: `d${i + 1}`,
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'start i at day.left',
        'bare cell (jump[i]==0): paint & set jump[i]=i+1',
        'painted cell: hop to jump[i] & compress jump[i]=r',
        'record new area',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'day', v: s.day || 'init', tone: 'now' },
        { k: 'painted', v: `${totalPainted}/${s.maxR}`, tone: 'mem' },
        ...(s.day > 0 ? [{ k: 'new today', v: `+${s.newCount}`, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : s.day > 0 ? `DAY ${s.day}` : 'INIT'}
          sig={s.op ? `paint ${s.op}` : `Jump-Line [0 .. ${s.maxR})`}
          tone={s.done || s.newCount > 0 ? 'good' : 'now'}
          pills={[
            { label: 'painted units', value: `${totalPainted}/${s.maxR}`, tone: 'mem' },
            ...(s.day > 0
              ? [
                  {
                    label: 'new area',
                    value: `+${s.newCount}`,
                    tone: (s.newCount > 0 ? 'good' : 'look') as 'good' | 'look',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label={`Unit Strip & Jump Pointers — cell [i, i+1) → jump[i]${s.maxR > displayLen ? ` (showing first ${displayLen} of ${s.maxR})` : ''}`}
          tag={`${totalPainted} painted`}
          tagTone={s.newCount > 0 ? 'good' : 'mem'}
        >
          <div className="dk-unit-strip">
            {Array.from({ length: displayLen }, (_, i) => {
              const j = s.jump[i] ?? 0;
              const prevJ = prev?.jump[i] ?? 0;
              const isPainted = j > i;
              const isFresh = isPainted && prevJ === 0;
              const isCompressed = isPainted && prevJ > 0 && j !== prevJ;
              return (
                <div
                  key={i}
                  className="dk-unit-cell"
                  data-state={
                    isFresh ? 'fresh' : isCompressed ? 'active' : isPainted ? 'painted' : 'idle'
                  }
                >
                  <span className="dk-unit-cell__range">
                    [{i},{i + 1})
                  </span>
                  <span className="dk-unit-cell__val">{isPainted ? `→${j}` : 'bare'}</span>
                  <span className="dk-unit-cell__sub">
                    {isFresh ? '+NEW' : isCompressed ? 'hop↗' : isPainted ? 'done' : '0'}
                  </span>
                </div>
              );
            })}
          </div>
        </Pane>

        <OutputPill
          label="New Area Painted Per Day"
          items={outItems}
          tone="good"
          emptyText="no days painted yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<PaintState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="day" v={s.day || '—'} />
      <VizStatRow k="new area" v={s.newCount || '—'} />
      <VizStatRow k="results" v={s.results.length ? `[${s.results.join(', ')}]` : '—'} />
      <VizStatRow k="maxR" v={s.maxR} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-amount-of-new-area-painted-each-day';
export const title = 'Amount of New Area Painted Each Day';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'paint1',
      label: '[[1,4],[2,5]]',
      value: {
        paint: [
          [1, 4],
          [2, 5],
        ],
      },
    },
    {
      id: 'paint2',
      label: '[[1,4],[4,7]]',
      value: {
        paint: [
          [1, 4],
          [4, 7],
        ],
      },
    },
    {
      id: 'paint3',
      label: '[[1,4],[5,8],[2,7],[3,6]]',
      hint: 'Returns [3, 3, 1, 0]. Day 3 [2,7) covers cells 2–6, and only cell 4 is still bare. Day 4 [3,6) lies entirely on painted cells, so it adds 0. Subtracting its overlap with each earlier day separately would count cells 3 and 5 twice.',
      value: {
        paint: [
          [1, 4],
          [5, 8],
          [2, 7],
          [3, 6],
        ],
      },
    },
    {
      id: 'paint4',
      label: '[[0,50000],[0,50000]]',
      hint: 'Returns [50000, 0]: the second day finds all 50,000 cells already painted. A recursive pointer chase would recurse 50,000 calls deep here, past the default Python recursion limit and the default Java stack.',
      value: {
        paint: [
          [0, 50000],
          [0, 50000],
        ],
      },
    },
  ] satisfies SampleInput<PaintInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as PaintState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.results.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
