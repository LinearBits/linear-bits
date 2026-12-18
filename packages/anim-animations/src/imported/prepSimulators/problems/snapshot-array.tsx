import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
  type QuizQuestion,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { designPracticeQuiz } from '../designPracticeQuizzes';
import { VizStatRow, VizInspector, VizEmpty } from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import { OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

type SnapOp =
  | { kind: 'set'; index: number; val: number }
  | { kind: 'snap' }
  | { kind: 'get'; index: number; snapId: number };

interface SnapInput {
  length: number;
  ops: SnapOp[];
}

interface SnapState {
  length: number;
  snaps: [number, number][][];
  sid: number;
  op: string;
  result: number | null;
  outputs: number[];
  done: boolean;
}

function record({ length, ops }: SnapInput): Frame<SnapState>[] {
  const snaps: [number, number][][] = Array.from({ length }, () => [[0, 0]]);
  let sid = 0;
  const outputs: number[] = [];

  const { emit, frames } = createPrepRecorder<SnapState>(() => ({
    length,
    snaps: snaps.map((arr) => arr.map((x) => [...x] as [number, number])),
    sid,
    op: '',
    result: null,
    outputs: outputs.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `len=${length}`,
    `Snapshot Array: each of the ${length} indexes starts with the pair (snap 0, value 0). set overwrites the last pair if it already carries the current snap id, else appends one; snap() returns the current id and increments it; get(i, s) binary-searches index i for the last pair stamped ≤ s.`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'set') {
      const arr = snaps[o.index]!;
      const overwrite = arr[arr.length - 1]![0] === sid;
      if (overwrite) {
        arr[arr.length - 1]![1] = o.val;
      } else {
        arr.push([sid, o.val]);
      }
      emit(
        'SET',
        `[${o.index}]=${o.val}`,
        `Set(${o.index}, ${o.val}) during snap ${sid}: ${overwrite ? `index ${o.index}'s last pair already carries snap ${sid}, so overwrite its value` : `append the pair (${sid}, ${o.val})`} → [${arr.map(([id, v]) => `(${id}, ${v})`).join(', ')}].`,
        {
          op: `set ${o.index}=${o.val}`,
          snaps: snaps.map((a) => a.map((x) => [...x] as [number, number])),
        },
      );
    } else if (o.kind === 'snap') {
      sid++;
      outputs.push(sid - 1);
      emit(
        'SNAP',
        `id=${sid - 1}`,
        `Snap() returns ${sid - 1} and bumps the current id to ${sid}; no index is copied.`,
        { op: 'snap', sid, snaps: snaps.map((a) => a.map((x) => [...x] as [number, number])) },
        'good',
      );
    } else {
      const arr = snaps[o.index]!;
      let lo = 0;
      let hi = arr!.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (arr![mid]![0] <= o.snapId) lo = mid + 1;
        else hi = mid;
      }
      const [stamp, val] = arr[lo - 1]!;
      outputs.push(val);
      emit(
        'GET',
        `[${o.index}]=${val}`,
        `Get(${o.index}, snapId=${o.snapId}): the last pair on index ${o.index} stamped ≤ ${o.snapId} is (${stamp}, ${val}) → ${val}.`,
        {
          op: `get ${o.index}@${o.snapId}`,
          result: val,
          snaps: snaps.map((a) => a.map((x) => [...x] as [number, number])),
        },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `[${outputs.join(', ')}]`,
    `snap and get calls returned [${outputs.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<SnapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isGet = s.op.startsWith('get');
  const isSnap = s.op === 'snap';
  const step = s.done ? 3 : isGet ? 2 : isSnap ? 1 : 0;

  const getMatch = /get (\d+)@(\d+)/.exec(s.op);
  const setMatch = /set (\d+)=/.exec(s.op);
  const activeIdx = getMatch ? Number(getMatch[1]) : setMatch ? Number(setMatch[1]) : null;
  const querySnap = getMatch ? Number(getMatch[2]) : null;

  const outItems: OutputItem[] = s.outputs.map((o, i) => ({
    text: String(o),
    fresh: i === s.outputs.length - 1 && prev?.outputs.length !== s.outputs.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'set(i, v) overwrites tail if snapId == sid else appends (sid, v)',
        'snap() returns sid++ in O(1) without copying array',
        'get(i, snapId) binary-searches last stamp <= snapId',
        'return value',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'current sid', v: s.sid, tone: 'now' },
        { k: 'length', v: s.length, tone: 'look' },
        ...(s.result !== null ? [{ k: 'get()', v: s.result, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done ? 'DONE' : isGet ? 'BINARY SEARCH' : isSnap ? 'SNAP++' : s.op ? 'SET' : 'INIT'
          }
          sig={
            s.op
              ? `${s.op}${s.result !== null ? ` → ${s.result}` : isSnap ? ` → ${s.sid - 1}` : ''}`
              : `SnapshotArray(length = ${s.length})`
          }
          tone={s.done || isGet || isSnap ? 'good' : 'now'}
          pills={[
            { label: 'live snapId', value: s.sid, tone: 'now' },
            ...(s.result !== null
              ? [{ label: 'return', value: s.result, tone: 'good' as const }]
              : []),
          ]}
        />

        <Pane
          label="Per-Slot Sparse History Chains — snaps[i] = [(snapId, val), ...] (O(1) snap)"
          tag={`active sid = ${s.sid}`}
          tagTone="mem"
        >
          <div className="dk-snap-lanes">
            {s.snaps.map((arr, idx) => {
              const isRowActive = activeIdx === idx;
              // Find which pair is chosen by binary search on get(idx, querySnap)
              let chosenPairIdx = -1;
              if (isGet && isRowActive && querySnap !== null) {
                for (let k = 0; k < arr.length; k++) {
                  if (arr[k]![0] <= querySnap) chosenPairIdx = k;
                }
              }
              return (
                <div
                  key={idx}
                  className="dk-snap-lane"
                  data-active={isRowActive ? 'true' : undefined}
                >
                  <span className="dk-snap-lane__label">slot [{idx}]</span>
                  <div className="dk-snap-chain">
                    {arr.map(([stamp, val], pIdx) => {
                      const isChosen = pIdx === chosenPairIdx;
                      const isTailSet =
                        !isGet && isRowActive && pIdx === arr.length - 1 && s.op.startsWith('set');
                      return (
                        <span
                          key={`${stamp}-${pIdx}`}
                          className="dk-pill"
                          data-tone={isChosen ? 'good' : isTailSet ? 'now' : 'mem'}
                        >
                          <span className="dk-pill__k">@s{stamp}</span>
                          <span>={val}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Pane>

        <OutputPill
          label="snap() / get(index, snapId) Return Stream"
          items={outItems}
          tone="good"
          emptyText="no snap() or get() returns yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SnapState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="snapId" v={s.sid} />
      <VizStatRow k="length" v={s.length} />
      <VizStatRow k="result" v={s.result ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-snapshot-array';
export const title = 'Snapshot Array';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('snapshot-array');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'sa1',
      label: 'set, snap, set, get',
      value: {
        length: 3,
        ops: [
          { kind: 'set', index: 0, val: 5 },
          { kind: 'snap' },
          { kind: 'set', index: 0, val: 6 },
          { kind: 'get', index: 0, snapId: 0 },
        ],
      },
    },
    {
      id: 'sa2',
      label: 'snap gaps, unset index',
      value: {
        length: 2,
        ops: [
          { kind: 'set', index: 0, val: 4 },
          { kind: 'set', index: 0, val: 7 },
          { kind: 'snap' },
          { kind: 'snap' },
          { kind: 'set', index: 0, val: 9 },
          { kind: 'snap' },
          { kind: 'get', index: 0, snapId: 1 },
          { kind: 'get', index: 0, snapId: 2 },
          { kind: 'get', index: 1, snapId: 2 },
          { kind: 'get', index: 0, snapId: 0 },
        ],
      },
      hint: 'Snap ids are 0, 1, 2; index 0 has no pair stamped 1, so get(0,1) takes the last stamp ≤ 1 (7, the later of two sets before snap 0); get(0,2) → 9; index 1 was never set → 0; get(0,0) → 7 → [0, 1, 2, 7, 9, 0, 7]',
    },
  ] satisfies SampleInput<SnapInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SnapState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.outputs.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
