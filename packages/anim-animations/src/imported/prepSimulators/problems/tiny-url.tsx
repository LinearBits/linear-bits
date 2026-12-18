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

type TinyOp = { kind: 'encode'; url: string } | { kind: 'decode'; short: string };

interface TinyInput {
  host: string;
  ops: TinyOp[];
}

interface TinyState {
  host: string;
  /** long URL → short URL */
  toShort: Record<string, string>;
  /** short URL → long URL */
  toLong: Record<string, string>;
  nextID: number;
  op: string;
  result: string;
  outputs: string[];
  done: boolean;
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function encodeID(id: number): string {
  if (id === 0) return DIGITS[0]!;
  const out: string[] = [];
  let n = id;
  while (n > 0) {
    out.push(DIGITS[n % 62]!);
    n = Math.floor(n / 62);
  }
  return out.reverse().join('');
}

function record({ host, ops }: TinyInput): Frame<TinyState>[] {
  const toShort: Record<string, string> = {};
  const toLong: Record<string, string> = {};
  let nextID = 0;
  const outputs: string[] = [];
  const base = host.replace(/\/+$/, '');

  const { emit, frames } = createPrepRecorder<TinyState>(() => ({
    host,
    toShort: { ...toShort },
    toLong: { ...toLong },
    nextID,
    op: '',
    result: '',
    outputs: outputs.slice(),
    done: false,
  }));

  emit(
    'INIT',
    host,
    `Tiny URL: short links look like ${base}/<base62 id>. toShort maps long → short and toLong maps short → long; encode reuses the link of a URL it has seen, otherwise bumps nextID.`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'encode') {
      const known = toShort[o.url];
      if (known !== undefined) {
        outputs.push(known);
        emit(
          'ENCODE',
          'reused',
          `encode("${o.url}"): toShort already holds it → return ${known} without spending an id.`,
          { op: `encode`, result: known },
          'good',
        );
        continue;
      }
      nextID++;
      const code = encodeID(nextID);
      const short = `${base}/${code}`;
      toShort[o.url] = short;
      toLong[short] = o.url;
      outputs.push(short);
      emit(
        'ENCODE',
        `id ${nextID}`,
        `encode("${o.url}"): nextID=${nextID} → base62 "${code}" → ${short}; store toShort[long] and toLong[short].`,
        { op: 'encode', result: short },
        'good',
      );
    } else {
      const long = toLong[o.short];
      outputs.push(long ?? 'none');
      if (long === undefined) {
        emit(
          'DECODE',
          'miss',
          `decode("${o.short}"): toLong has no such link → nothing to return (Go: ok = false).`,
          { op: 'decode', result: '' },
          'bad',
        );
      } else {
        emit(
          'DECODE',
          'hit',
          `decode("${o.short}"): toLong → "${long}".`,
          { op: 'decode', result: long },
          'good',
        );
      }
    }
  }

  emit(
    'DONE',
    `${nextID} ids issued`,
    `The calls returned [${outputs.join(', ')}]; ${nextID} id${nextID === 1 ? '' : 's'} issued, every link decodes back to its URL.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<TinyState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;

  const isMiss = s.op === 'decode' && !s.result;
  const step = s.done ? 3 : s.op === 'decode' ? 2 : s.op === 'encode' ? 1 : 0;
  const tone = isMiss ? 'bad' : s.result ? 'good' : 'now';

  const toShortEntries: KVSpec[] = Object.entries(s.toShort).map(([long, short]) => {
    const wasInPrev = prev && prev.toShort[long] !== undefined;
    const isHit = s.result === short || s.result === long;
    return {
      k: long,
      v: short,
      state: isHit ? 'hit' : !wasInPrev ? 'fresh' : 'idle',
    };
  });

  const toLongEntries: KVSpec[] = Object.entries(s.toLong).map(([short, long]) => {
    const wasInPrev = prev && prev.toLong[short] !== undefined;
    const isHit = s.result === long || s.result === short;
    return {
      k: short,
      v: long,
      state: isHit ? 'hit' : !wasInPrev ? 'fresh' : 'idle',
    };
  });

  const outItems: OutputItem[] = s.outputs.map((o, i) => ({
    text: o,
    fresh: i === s.outputs.length - 1 && prev?.outputs.length !== s.outputs.length,
    tag: o === 'none' ? 'miss' : undefined,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'check toShort[long]',
        'mint base62 id if new',
        'lookup toLong[short]',
        'return URL',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'host', v: s.host, tone: 'look' },
        { k: 'nextID', v: `${s.nextID} (base62: ${encodeID(s.nextID)})`, tone: 'now' },
        { k: 'links', v: Object.keys(s.toShort).length, tone: 'mem' },
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : (s.op || 'INIT').toUpperCase()}
          sig={
            s.op === 'encode'
              ? `encode(url) → ${s.result}`
              : s.op === 'decode'
                ? `decode(short) → ${s.result || 'miss (none)'}`
                : `Codec(host = "${s.host}")`
          }
          tone={tone}
          pills={[
            { label: 'nextID', value: s.nextID, tone: 'now' },
            { label: 'base62', value: encodeID(s.nextID), tone: 'look' },
            ...(s.result || isMiss
              ? [
                  {
                    label: 'result',
                    value: s.result || 'none',
                    tone: (isMiss ? 'bad' : 'good') as 'bad' | 'good',
                  },
                ]
              : []),
          ]}
        />

        <div className="hk-row">
          <Pane
            label="Forward Map — toShort[longURL] → shortURL"
            tag={`${toShortEntries.length} deduplicated`}
            tagTone="look"
          >
            <KVMap entries={toShortEntries} emptyText="toShort empty — awaiting encode(url)" />
          </Pane>
          <Pane
            label="Reverse Map — toLong[shortURL] → longURL"
            tag={`base62 counter = ${s.nextID}`}
            tagTone="mem"
          >
            <KVMap entries={toLongEntries} emptyText="toLong empty — awaiting encode(url)" />
          </Pane>
        </div>

        <OutputPill
          label="Encoded / Decoded Return Stream"
          items={outItems}
          tone={isMiss ? 'bad' : 'good'}
          emptyText="no URLs returned yet"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<TinyState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state as TinyState;
  return (
    <VizInspector>
      <VizStatRow k="nextID" v={s.nextID} />
      <VizStatRow k="encoded count" v={Object.keys(s.toShort).length} />
      <VizStatRow k="last result" v={s.result || '—'} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-tiny-url';
export const title = 'Tiny URL';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz('tiny-url');
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'tiny1',
      label: 'encode a problem address · decode short',
      value: {
        host: 'https://tiny.example',
        ops: [
          { kind: 'encode', url: 'https://example.com/problems/demo' },
          { kind: 'encode', url: 'https://docs.example' },
          { kind: 'decode', short: 'https://tiny.example/1' },
        ],
      },
    },
    {
      id: 'tiny2',
      label: 'repeat encode reuses its link · unknown link decodes to nothing',
      value: {
        host: 'https://tiny.example',
        ops: [
          { kind: 'encode', url: 'https://a.example/x' },
          { kind: 'encode', url: 'https://b.example/y' },
          { kind: 'encode', url: 'https://a.example/x' },
          { kind: 'encode', url: 'https://c.example/z' },
          { kind: 'decode', short: 'https://tiny.example/3' },
          { kind: 'decode', short: 'https://tiny.example/9' },
        ],
      },
      hint: 'Returns …/1, …/2, …/1 again, …/3, then https://c.example/z and nothing. The repeated a.example URL gets its old link back without spending an id, so c.example takes id 3 (without the reuse check it would get …/4 and a.example would own two links). …/9 was never issued, so decode returns nothing (Go ok = false, Python None, Java null).',
    },
  ] satisfies SampleInput<TinyInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as TinyState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.outputs.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
