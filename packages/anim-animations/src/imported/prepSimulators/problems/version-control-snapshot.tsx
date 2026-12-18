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

type VcOp =
  | { kind: 'set'; key: string; value: number }
  | { kind: 'get'; key: string; version: number }
  | { kind: 'currentVersion' };

interface VcInput {
  ops: VcOp[];
}

interface VcState {
  history: Record<string, number>[];
  version: number;
  op: string;
  result: number | null;
  found: boolean | null;
  outputs: string[];
  done: boolean;
}

function record({ ops }: VcInput): Frame<VcState>[] {
  const history: Record<string, number>[] = [{}];
  const outputs: string[] = [];
  const show = (map: Record<string, number>) =>
    `{${Object.entries(map)
      .map(([k, v]) => `${k}: ${v}`)
      .join(', ')}}`;

  const { emit, frames } = createPrepRecorder<VcState>(() => ({
    history: history.map((h) => ({ ...h })),
    version: history.length - 1,
    op: '',
    result: null,
    found: null,
    outputs: outputs.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'v0',
    `Version Control Snapshot: history starts as [{}], so version 0 is the empty map and the k-th set creates version k. set copies the newest map, writes one key and appends the copy; get(key, version) reads history[version] and answers [value, found].`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'currentVersion') {
      outputs.push(String(history.length - 1));
      emit(
        'VERSION',
        `v${history.length - 1}`,
        `currentVersion(): ${history.length} maps in history → version ${history.length - 1}.`,
        { op: 'currentVersion', version: history.length - 1 },
        'good',
      );
    } else if (o.kind === 'set') {
      const cur = history[history.length - 1]!;
      const next: Record<string, number> = { ...cur, [o.key]: o.value };
      history.push(next);
      emit(
        'SET',
        `${o.key}=${o.value}`,
        `set("${o.key}", ${o.value}): copy version ${history.length - 2}, write ${o.key} = ${o.value}, append it as version ${history.length - 1} → ${show(next)}.`,
        {
          op: `set ${o.key}=${o.value}`,
          version: history.length - 1,
          history: history.map((h) => ({ ...h })),
        },
      );
    } else {
      const ok = o.version >= 0 && o.version < history.length;
      const val = ok ? history[o.version]![o.key] : undefined;
      const found = val !== undefined;
      outputs.push(found ? `[${val}, true]` : '[0, false]');
      emit(
        found ? 'GET' : 'MISS',
        ok ? String(val ?? '—') : 'bad ver',
        `get("${o.key}", ${o.version}): ${
          !ok
            ? `version ${o.version} does not exist (latest is ${history.length - 1}) → [0, false]`
            : found
              ? `version ${o.version} is ${show(history[o.version]!)} → [${val}, true]`
              : `version ${o.version} is ${show(history[o.version]!)}, no ${o.key} there → [0, false]`
        }.`,
        {
          op: `get ${o.key}@v${o.version}`,
          result: found ? val! : null,
          found,
          version: history.length - 1,
          history: history.map((h) => ({ ...h })),
        },
        found ? 'good' : 'bad',
      );
    }
  }

  emit(
    'DONE',
    `[${outputs.join(', ')}]`,
    `The calls returned [${outputs.join(', ')}]; the latest version is ${history.length - 1}.`,
    { op: 'done', done: true, version: history.length - 1 },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<VcState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isGet = s.op.startsWith('get');
  const isSet = s.op.startsWith('set');
  const getMatch = /get (\S+)@v(-?\d+)/.exec(s.op);
  const queryKey = getMatch ? getMatch[1]! : null;
  const queryVer = getMatch ? Number(getMatch[2]) : null;

  const step = s.done ? 3 : isGet ? 2 : isSet ? 1 : 0;
  const tone = s.found === false ? 'bad' : s.found === true || s.done ? 'good' : 'now';

  const outItems: OutputItem[] = s.outputs.map((o, i) => ({
    text: o,
    fresh: i === s.outputs.length - 1 && prev?.outputs.length !== s.outputs.length,
    tag: o.includes('false') ? 'miss' : undefined,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'v0 starts as empty map {}',
        'set(k, v) clones latest map, writes k=v, appends v(n)',
        'get(k, ver) bounds-checks ver & reads history[ver][k]',
        'currentVersion() = len(history) - 1',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'latest ver', v: `v${s.version}`, tone: 'now' },
        { k: 'snapshots', v: s.history.length, tone: 'mem' },
        ...(s.found !== null
          ? [
              {
                k: 'get()',
                v: s.found ? `[${s.result}, true]` : '[0, false]',
                tone: (s.found ? 'good' : 'bad') as 'good' | 'bad',
              },
            ]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done
              ? 'DONE'
              : s.found === false
                ? 'MISS'
                : isGet
                  ? 'GET'
                  : isSet
                    ? 'COPY-ON-WRITE'
                    : 'INIT'
          }
          sig={
            s.op
              ? `${s.op}${s.found !== null ? ` → ${s.found ? `[${s.result}, true]` : '[0, false]'}` : ''}`
              : 'VersionedKV() — v0 = {}'
          }
          tone={tone}
          pills={[
            { label: 'currentVersion', value: `v${s.version}`, tone: 'now' },
            ...(queryVer !== null
              ? [
                  {
                    label: 'target ver',
                    value: `v${queryVer}`,
                    tone: (s.found ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Copy-On-Write Version History — history[0 .. currentVersion]"
          tag={`${s.history.length} immutable snapshot(s)`}
          tagTone={s.found === false ? 'bad' : 'mem'}
        >
          <div className="dk-snap-lanes">
            {s.history.map((snap, vIdx) => {
              const isRowActive = (isGet && queryVer === vIdx) || (!isGet && vIdx === s.version);
              const entries = Object.entries(snap);
              return (
                <div
                  key={vIdx}
                  className="dk-snap-lane"
                  data-active={isRowActive ? 'true' : undefined}
                >
                  <span className="dk-snap-lane__label">
                    v{vIdx}
                    {vIdx === s.version ? ' (latest)' : ''}
                  </span>
                  <div className="dk-snap-chain">
                    {entries.length === 0 ? (
                      <span className="hk-empty">{'{} (empty map)'}</span>
                    ) : (
                      entries.map(([k, val]) => {
                        const isHitKey = isGet && queryVer === vIdx && queryKey === k;
                        const prevVerVal = vIdx > 0 ? s.history[vIdx - 1]?.[k] : undefined;
                        const isChangedInVer = prevVerVal !== val;
                        return (
                          <span
                            key={k}
                            className="dk-pill"
                            data-tone={
                              isHitKey
                                ? 'good'
                                : isChangedInVer && vIdx === s.version && isSet
                                  ? 'now'
                                  : 'mem'
                            }
                          >
                            <span className="dk-pill__k">{k}:</span>
                            <span>{val}</span>
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Pane>

        <OutputPill
          label="get(key, version) / currentVersion() Return Stream"
          items={outItems}
          tone={s.found === false ? 'bad' : 'good'}
          emptyText="no reads yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<VcState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="version" v={s.version} />
      <VizStatRow k="snapshots" v={s.history.length} />
      <VizStatRow k="result" v={s.result ?? '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-version-control-snapshot';
export const title = 'Version control snapshot';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('version-control-snapshot');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'vc1',
      label: 'set a, set b, get a@0, b@1',
      value: {
        ops: [
          { kind: 'set', key: 'a', value: 1 },
          { kind: 'set', key: 'b', value: 2 },
          { kind: 'get', key: 'a', version: 0 },
          { kind: 'get', key: 'b', version: 1 },
        ],
      },
      hint: 'Version 0 is the empty starting map and version 1 holds only a, so both reads miss → [[0, false], [0, false]]',
    },
    {
      id: 'vc2',
      label: 'overwrite, hits, out of range',
      value: {
        ops: [
          { kind: 'set', key: 'a', value: 1 },
          { kind: 'set', key: 'b', value: 2 },
          { kind: 'set', key: 'a', value: 9 },
          { kind: 'get', key: 'a', version: 1 },
          { kind: 'get', key: 'a', version: 3 },
          { kind: 'get', key: 'b', version: 1 },
          { kind: 'get', key: 'b', version: 3 },
          { kind: 'get', key: 'a', version: 4 },
          { kind: 'currentVersion' },
        ],
      },
      hint: 'Versions 1-3 are {a: 1}, {a: 1, b: 2}, {a: 9, b: 2}: a@1 → 1, a@3 → 9, b@1 misses, b@3 → 2, version 4 does not exist, and the latest version is 3',
    },
  ] satisfies SampleInput<VcInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as VcState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.outputs.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
