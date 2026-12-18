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
import { OutputPill, type OutputItem, Pane, TokenRow, type TokenSpec } from './hash-family-kit';
import { OpBanner, dkMeta, dkSteps } from './design-family-kit';

type LbOp = { kind: 'next' } | { kind: 'add'; server: string } | { kind: 'remove'; server: string };

interface LbInput {
  servers: string[];
  ops: LbOp[];
}

interface LbState {
  servers: string[];
  index: number;
  op: string;
  result: string;
  ok: boolean | null;
  /** Every server handed out by nextServer so far ('none' for an empty pool). */
  answers: string[];
  done: boolean;
}

function record({ servers: init, ops }: LbInput): Frame<LbState>[] {
  const servers = [...init];
  let index = 0;
  const answers: string[] = [];

  const { emit, frames } = createPrepRecorder<LbState>(() => ({
    servers: servers.slice(),
    index,
    op: '',
    result: '',
    ok: null,
    answers: answers.slice(),
    done: false,
  }));

  emit(
    'INIT',
    init.join(', '),
    'Load Balancer: nextServer() hands out servers[index], then steps index = (index + 1) % len. addServer appends a new name; removeServer splices it out without making any server skip a turn.',
    {},
  );

  for (const o of ops) {
    if (o.kind === 'next') {
      if (servers.length === 0) {
        answers.push('none');
        emit(
          'NEXT',
          'empty',
          `nextServer(): no servers → ("", false).`,
          { op: 'next', result: '', ok: false },
          'bad',
        );
      } else {
        const server = servers[index]!;
        answers.push(server);
        emit(
          'NEXT',
          server!,
          `nextServer() call ${answers.length}: return "${server}" (index ${index}), then index → ${(index + 1) % servers.length}.`,
          { op: 'next', result: server, ok: true, index },
          'good',
        );
        index = (index + 1) % servers.length;
      }
    } else if (o.kind === 'add') {
      if (servers.includes(o.server)) {
        emit('ADD', o.server, `addServer("${o.server}"): already in the pool → no change.`, {
          op: `add ${o.server}`,
        });
      } else {
        servers.push(o.server);
        emit(
          'ADD',
          o.server,
          `addServer("${o.server}"): append at index ${servers.length - 1}; the cursor stays at ${index}, so pool is now [${servers.join(', ')}].`,
          {
            op: `add ${o.server}`,
            servers: servers.slice(),
          },
        );
      }
    } else {
      const i = servers.indexOf(o.server);
      if (i < 0) {
        emit('REMOVE', o.server, `removeServer("${o.server}"): not in the pool → no change.`, {
          op: `remove ${o.server}`,
        });
      } else {
        servers.splice(i, 1);
        const shifted = i < index;
        if (shifted) index--;
        if (index >= servers.length) index = 0;
        const due = servers.length > 0 ? `, so "${servers[index]!}" answers next` : '';
        emit(
          'REMOVE',
          o.server,
          `removeServer("${o.server}") at index ${i}: pool now [${servers.join(', ')}]; ${
            shifted
              ? 'it sat before the cursor, so index drops by one'
              : 'the cursor keeps its slot'
          } → index=${index}${due}.`,
          {
            op: `remove ${o.server}`,
            servers: servers.slice(),
            index,
          },
        );
      }
    }
  }

  emit(
    'DONE',
    'done',
    `Done. nextServer answered ${answers.join(', ') || 'nothing'}; the pool is [${servers.join(', ')}].`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<LbState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isRemove = s.op.startsWith('remove');
  const isAdd = s.op.startsWith('add');
  const step = s.done ? 3 : isRemove ? 2 : isAdd ? 1 : 0;
  const tone = s.ok === false ? 'bad' : s.ok === true || s.done ? 'good' : 'now';

  const srvTokens: TokenSpec[] = s.servers.map((srv, i) => {
    const isCursor = i === s.index;
    const isServed = s.op === 'next' && s.result === srv && i === s.index;
    const wasFresh = prev && !prev.servers.includes(srv);
    return {
      id: `srv-${srv}`,
      text: srv,
      idx: i,
      sub: isServed
        ? 'SERVED · cursor'
        : isCursor
          ? '← NEXT cursor'
          : wasFresh
            ? '+appended'
            : `slot ${i}`,
      state: isServed ? 'hit' : isCursor || wasFresh ? 'active' : 'stored',
    };
  });

  const outItems: OutputItem[] = s.answers.map((ans, i) => ({
    text: ans,
    tag: `#${i + 1}`,
    fresh: i === s.answers.length - 1 && prev?.answers.length !== s.answers.length,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'nextServer() returns servers[index] & advances (index+1)%n',
        'addServer appends to tail without moving cursor',
        'removeServer at i < index decrements index so nobody skips',
        'wrap index %= len',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'cursor index', v: s.index, tone: 'now' },
        { k: 'pool size', v: s.servers.length, tone: 'mem' },
        ...(s.result ? [{ k: 'served', v: s.result, tone: 'good' as const }] : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op.split(' ')[0] || 'INIT').toUpperCase()}
          sig={
            s.op === 'next'
              ? `nextServer() → "${s.result || 'none'}"`
              : s.op
                ? s.op
                : `LoadBalancer([${s.servers.join(', ')}])`
          }
          tone={tone}
          pills={[
            {
              label: 'cursor',
              value: s.servers[s.index]
                ? `idx ${s.index} ("${s.servers[s.index]}")`
                : `idx ${s.index}`,
              tone: 'now',
            },
            { label: 'pool', value: `${s.servers.length} server(s)`, tone: 'mem' },
            ...(s.result
              ? [{ label: 'return', value: `"${s.result}"`, tone: 'good' as const }]
              : []),
          ]}
        />

        <Pane
          label="Round-Robin Server Ring — servers[0 .. n-1] with Cursor Index"
          tag={
            s.servers[s.index]
              ? `due next: "${s.servers[s.index]}" (@idx ${s.index})`
              : 'pool empty'
          }
          tagTone={s.ok === false ? 'bad' : 'now'}
        >
          {srvTokens.length === 0 ? (
            <span className="hk-empty">no servers in pool</span>
          ) : (
            <TokenRow tokens={srvTokens} />
          )}
        </Pane>

        <OutputPill
          label="nextServer() Dispatch Sequence"
          items={outItems}
          tone={s.ok === false ? 'bad' : 'good'}
          emptyText="no nextServer() dispatches yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LbState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="index" v={s.index} />
      <VizStatRow k="pool size" v={s.servers.length} />
      <VizStatRow k="result" v={s.result || '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-load-balancer';
export const title = 'Load balancer';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('load-balancer');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'lb1',
      label: 'round-robin + add',
      value: {
        servers: ['A', 'B'],
        ops: [
          { kind: 'next' },
          { kind: 'next' },
          { kind: 'next' },
          { kind: 'add', server: 'C' },
          { kind: 'next' },
        ],
      },
    },
    {
      id: 'lb2',
      label: 'remove before and after the cursor',
      value: {
        servers: ['A', 'B', 'C'],
        ops: [
          { kind: 'next' },
          { kind: 'next' },
          { kind: 'remove', server: 'A' },
          { kind: 'next' },
          { kind: 'remove', server: 'C' },
          { kind: 'next' },
          { kind: 'next' },
        ],
      },
      hint: 'Answers A, B, C, B, B: removing A, which sits before the cursor at index 2, moves the cursor back to 1 so C still answers next. Once C is removed only B remains, and it answers every call.',
    },
    {
      id: 'lb3',
      label: 'add mid-lap, then remove a served server',
      value: {
        servers: ['A', 'B', 'C'],
        ops: [
          { kind: 'next' },
          { kind: 'next' },
          { kind: 'add', server: 'D' },
          { kind: 'remove', server: 'A' },
          { kind: 'next' },
          { kind: 'next' },
          { kind: 'next' },
        ],
      },
      hint: 'Answers A, B, C, D, B: D joins the end of the list, so it answers right after C in the same lap, and removing the already-served A moves the cursor back so C is not skipped. A queue that pushes D behind the served A and B answers A, B, C, B, D.',
    },
  ] satisfies SampleInput<LbInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LbState | undefined;
    return s?.done
      ? { ok: true, label: s.answers.join(', ') || 'no calls' }
      : { ok: false, label: 'incomplete' };
  },
};
