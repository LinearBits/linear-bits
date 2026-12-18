import practiceQuiz from '@linearbits/course-design/problem-quizzes/exclusive-time-of-functions' with { type: 'json' };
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
import { Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import {
  OpBanner,
  ServerRackGrid,
  dkMeta,
  dkSteps,
  type ServerRackItem,
} from './design-family-kit';

interface ExclInput {
  n: number;
  logs: string[];
}

interface ExclState {
  n: number;
  res: number[];
  stack: number[];
  prev: number;
  op: string;
  log: string;
  done: boolean;
}

function record({ n, logs }: ExclInput): Frame<ExclState>[] {
  const res = new Array(n).fill(0);
  const stack: number[] = [];
  let prev = 0;

  const { emit, frames } = createPrepRecorder<ExclState>(() => ({
    n,
    res: res.slice(),
    stack: stack.slice(),
    prev,
    op: '',
    log: '',
    done: false,
  }));

  emit(
    'INIT',
    `${n} function${n === 1 ? '' : 's'}`,
    'A start credits the call on top, then pushes. An end credits the popped call through its end tick.',
    {},
  );

  for (const log of logs) {
    const parts = log.split(':');
    const id = parseInt(parts[0]!, 10);
    const ts = parseInt(parts[2]!, 10);
    if (parts[1]! === 'start') {
      const paused = stack.length > 0 ? stack[stack.length - 1]! : null;
      const gap = ts - prev;
      if (paused !== null) {
        res[paused] += gap;
      }
      stack.push(id);
      prev = ts;
      emit(
        'START',
        `fn ${id} @${ts}`,
        `"${log}": ${
          paused !== null
            ? `credit the running fn ${paused} with ${gap} tick${gap === 1 ? '' : 's'} (${ts} − ${ts - gap}) and pause it`
            : gap > 0
              ? `the stack is empty, so the ${gap} idle tick${gap === 1 ? ' before ' + ts + ' belongs' : 's before ' + ts + ' belong'} to nobody`
              : 'the stack is empty, so nothing is credited'
        }; push ${id}, prev = ${ts}.`,
        { op: `start ${id}`, log, stack: stack.slice(), prev, res: res.slice() },
      );
    } else {
      const ticks = ts - prev + 1;
      res[stack[stack.length - 1]!] += ticks;
      stack.pop();
      const from = prev;
      prev = ts + 1;
      emit(
        'END',
        `fn ${id} @${ts}`,
        `"${log}": credit fn ${id} with ${ticks} tick${ticks === 1 ? '' : 's'} (${from} through ${ts}, end included), pop it, prev = ${prev}${
          stack.length > 0 ? `; fn ${stack[stack.length - 1]!} resumes` : ''
        }.`,
        { op: `end ${id}`, log, stack: stack.slice(), prev, res: res.slice() },
        'good',
      );
    }
  }

  emit(
    'DONE',
    res.join(', '),
    `Done. Exclusive times: [${res.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<ExclState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isEnd = s.op.startsWith('end');
  const isStart = s.op.startsWith('start');
  const step = s.done ? 3 : isEnd ? 2 : isStart ? 1 : 0;

  const topFn = s.stack.length > 0 ? s.stack[s.stack.length - 1]! : null;
  const maxTicks = Math.max(1, ...s.res);

  const stackTokens: TokenSpec[] = s.stack.map((fnId, depth) => ({
    id: `stk-${depth}`,
    text: `fn ${fnId}`,
    idx: depth,
    sub: depth === s.stack.length - 1 ? 'RUNNING (top)' : 'PAUSED',
    state: depth === s.stack.length - 1 ? 'active' : 'stored',
  }));

  const fnItems: ServerRackItem[] = s.res.map((ticks, fnId) => {
    const prevTicks = prev?.res[fnId] ?? ticks;
    const delta = ticks - prevTicks;
    const isRunning = topFn === fnId;
    const isPaused = !isRunning && s.stack.includes(fnId);
    return {
      id: fnId,
      title: `Function f${fnId}`,
      statusLabel: isRunning ? 'RUNNING' : isPaused ? 'PAUSED' : 'IDLE',
      state: isRunning ? 'free' : 'busy',
      count: ticks,
      maxCount: maxTicks,
      assigned: delta > 0 || isRunning,
      winner: s.done,
      detail: `exclusive = ${ticks} tick(s)${delta > 0 ? ` (+${delta})` : ''}`,
    };
  });

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'start @ts: credit top with (ts - prev), push fn, prev = ts',
        'end @ts: credit top with (ts - prev + 1), pop, prev = ts + 1',
        'idle gap with empty stack credits nobody',
        'return res[0..n-1]',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'clock prev', v: s.prev, tone: 'now' },
        { k: 'stack depth', v: s.stack.length, tone: 'mem' },
        { k: 'res', v: `[${s.res.join(', ')}]`, tone: 'good' },
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : isEnd ? 'END LOG' : isStart ? 'START LOG' : 'INIT'}
          sig={
            s.log
              ? `log "${s.log}"`
              : s.done
                ? `exclusiveTime = [${s.res.join(', ')}]`
                : `exclusiveTime(n = ${s.n})`
          }
          tone={s.done || isEnd ? 'good' : 'now'}
          pills={[
            { label: 'clock prev', value: s.prev, tone: 'now' },
            {
              label: 'running top',
              value: topFn !== null ? `fn ${topFn}` : 'none (CPU idle)',
              tone: topFn !== null ? 'good' : 'look',
            },
            { label: 'res', value: `[${s.res.join(', ')}]`, tone: 'mem' },
          ]}
        />

        <Pane
          label="Call Stack Frames — Bottom (Caller) → Top (Currently Executing)"
          tag={topFn !== null ? `top = fn ${topFn}` : 'stack empty'}
          tagTone={topFn !== null ? 'now' : 'look'}
        >
          {stackTokens.length === 0 ? (
            <span className="hk-empty">
              stack empty — CPU ticks before next start belong to nobody
            </span>
          ) : (
            <TokenRow tokens={stackTokens} />
          )}
        </Pane>

        <Pane
          label="Function Exclusive Time Accumulators — res[0 .. n-1]"
          tag={`total credited = ${s.res.reduce((a, b) => a + b, 0)} ticks`}
          tagTone="good"
        >
          <ServerRackGrid items={fnItems} />
        </Pane>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<ExclState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="log" v={s.log || '—'} />
      <VizStatRow k="stack" v={s.stack.length ? `[${s.stack.join(', ')}]` : 'empty'} />
      <VizStatRow k="prev" v={s.prev} />
      <VizStatRow k="res" v={`[${s.res.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-exclusive-time-of-functions';
export const title = 'Exclusive Time of Functions';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'ex1',
      label: 'classic nested calls',
      value: {
        n: 2,
        logs: ['0:start:0', '1:start:2', '1:end:5', '0:end:6'],
      },
    },
    {
      id: 'ex2',
      label: 'one function calling itself',
      hint: 'Returns [8]. Function 0 calls itself twice, so every one of the ticks 0 through 7 is credited to it. Keeping start times in a map keyed by id instead of in the stack frames lets the inner starts at 2 and 6 overwrite the outer call’s start 0, so the outer call is timed from 6 and the answer drops to [2].',
      value: {
        n: 1,
        logs: ['0:start:0', '0:start:2', '0:end:5', '0:start:6', '0:end:6', '0:end:7'],
      },
    },
    {
      id: 'ex3',
      label: 'nested call, then an idle gap',
      hint: 'Returns [4, 2]. Function 0 (calling itself) owns ticks 0 to 3, tick 4 is idle, and function 1 owns 5 and 6. With an empty stack at time 5, the idle tick must go to nobody: charging it to the last function would give [5, 2].',
      value: {
        n: 2,
        logs: ['0:start:0', '0:start:1', '0:end:2', '0:end:3', '1:start:5', '1:end:6'],
      },
    },
  ] satisfies SampleInput<ExclInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ExclState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.res.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
