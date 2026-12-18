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
import { KVMap, type KVSpec, OutputPill, type OutputItem, Pane } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

interface LogOp {
  ts: number;
  msg: string;
}

interface LoggerInput {
  ops: LogOp[];
}

interface LoggerState {
  logs: Record<string, number>;
  op: string;
  allowed: boolean | null;
  lastMsg: string;
  /** Return value of every shouldPrintMessage call so far. */
  results: boolean[];
  done: boolean;
}

function record({ ops }: LoggerInput): Frame<LoggerState>[] {
  const logs: Record<string, number> = {};
  const results: boolean[] = [];

  const { emit, frames } = createPrepRecorder<LoggerState>(() => ({
    logs: { ...logs },
    op: '',
    allowed: null,
    lastMsg: '',
    results: results.slice(),
    done: false,
  }));

  emit(
    'INIT',
    'empty map',
    'Logger Rate Limiter: map message → timestamp of its last printed call. shouldPrintMessage(ts, msg) returns false while ts < last + 10 and leaves the stamp alone; otherwise it prints and restamps.',
    {},
  );

  for (const { ts, msg } of ops) {
    const last = logs[msg]!;
    if (last !== undefined && ts < last + 10) {
      results.push(false);
      emit(
        'BLOCK',
        `block @${ts}`,
        `ts=${ts}, msg="${msg}": last printed at ${last}; ${ts} < ${last}+10 → return false and keep the stamp at ${last}.`,
        { op: `@${ts} "${msg}"`, allowed: false, lastMsg: msg },
        'bad',
      );
    } else {
      logs[msg]! = ts;
      results.push(true);
      emit(
        'PRINT',
        `print @${ts}`,
        `ts=${ts}, msg="${msg}": ${last === undefined ? 'no stamp yet' : `last printed at ${last}, and ${ts} ≥ ${last}+10`} → return true and store logs["${msg}"]=${ts}.`,
        { op: `@${ts} "${msg}"`, allowed: true, lastMsg: msg },
        'good',
      );
    }
  }

  emit(
    'DONE',
    `${Object.keys(logs).length} msgs`,
    `Done. Calls returned [${results.join(', ')}]; stamps: ${Object.entries(logs)
      .map(([m, t]) => `${m}→${t}`)
      .join(', ')}.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<LoggerState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const step = s.done ? 3 : s.allowed === false ? 2 : s.allowed === true ? 1 : 0;
  const tone = s.allowed === false ? 'bad' : s.allowed === true || s.done ? 'good' : 'now';

  const logEntries: KVSpec[] = Object.entries(s.logs)
    .sort((a, b) => a[1] - b[1])
    .map(([msg, ts]) => {
      const prevTs = prev?.logs[msg];
      const isTarget = msg === s.lastMsg;
      return {
        k: `"${msg}"`,
        v: `last=${ts} (unlocks @${ts + 10})`,
        state:
          isTarget && s.allowed === true
            ? prevTs === undefined
              ? 'fresh'
              : 'hit'
            : isTarget && s.allowed === false
              ? 'bumped'
              : 'idle',
      };
    });

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: String(r),
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
    tag: r ? 'print' : 'block',
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'lookup last = logs[msg]',
        'if ts < last + 10: return false (keep old stamp)',
        'else: logs[msg] = ts & return true',
        'O(1) per message',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'cooldown', v: '+10s', tone: 'look' },
        { k: 'tracked msgs', v: Object.keys(s.logs).length, tone: 'mem' },
        ...(s.allowed !== null
          ? [
              {
                k: 'allowed',
                v: String(s.allowed),
                tone: (s.allowed ? 'good' : 'bad') as 'good' | 'bad',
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
              : s.allowed === false
                ? 'THROTTLED'
                : s.allowed === true
                  ? 'PRINT'
                  : 'INIT'
          }
          sig={s.op ? `shouldPrintMessage(${s.op}) → ${s.allowed}` : 'Logger() — 10s rate window'}
          tone={tone}
          pills={[
            { label: 'window', value: 'ts >= last + 10', tone: 'look' },
            ...(s.lastMsg && s.logs[s.lastMsg] !== undefined
              ? [
                  {
                    label: `logs["${s.lastMsg}"]`,
                    value: `@${s.logs[s.lastMsg]} (unlock @${s.logs[s.lastMsg]! + 10})`,
                    tone: 'mem' as const,
                  },
                ]
              : []),
            ...(s.allowed !== null
              ? [
                  {
                    label: 'return',
                    value: String(s.allowed),
                    tone: (s.allowed ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Last-Printed Timestamp Table — logs[message] → timestamp (Refused Calls Never Restamp)"
          tag={`${Object.keys(s.logs).length} message key(s)`}
          tagTone={s.allowed === false ? 'bad' : 'good'}
        >
          <KVMap entries={logEntries} emptyText="map empty — awaiting first message" />
        </Pane>

        <OutputPill
          label="shouldPrintMessage(ts, msg) Return Stream"
          items={outItems}
          tone={s.allowed === false ? 'bad' : 'good'}
          emptyText="no messages checked yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LoggerState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="allowed" v={s.allowed === null ? '—' : s.allowed ? 'yes' : 'no'} />
      <VizStatRow k="window" v="10 sec" />
      <VizStatRow k="map size" v={Object.keys(s.logs).length} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-logger-rate-limiter';
export const title = 'Logger Rate Limiter';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('logger-rate-limiter');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'log1',
      label: 'foo @1 · bar @5 · foo @8,9',
      value: {
        ops: [
          { ts: 1, msg: 'foo' },
          { ts: 5, msg: 'bar' },
          { ts: 8, msg: 'foo' },
          { ts: 9, msg: 'foo' },
        ],
      },
    },
    {
      id: 'log2',
      label: 'boundary at +10 · refused calls keep the stamp',
      value: {
        ops: [
          { ts: 1, msg: 'foo' },
          { ts: 10, msg: 'foo' },
          { ts: 11, msg: 'foo' },
          { ts: 11, msg: 'bar' },
          { ts: 20, msg: 'foo' },
          { ts: 21, msg: 'foo' },
        ],
      },
      hint: 'Expected [true, false, true, true, false, true]: foo printed at 1 is refused at 10 but prints at exactly 11 (11 − 1 = 10), so the refused call must not restamp it; bar has its own clock; foo is then refused at 20 and prints at 21.',
    },
  ] satisfies SampleInput<LoggerInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LoggerState | undefined;
    return s?.done ? { ok: true, label: s.results.join(', ') } : { ok: false, label: 'incomplete' };
  },
};
