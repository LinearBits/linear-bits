import practiceQuiz from '@linearbits/course-design/problem-quizzes/lru-cache' with { type: 'json' };
import {
  type QuizQuestion,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { markAlgorithmCanvasView } from '../../../canvas';
import { ArrayCanvas } from './array-canvas';
import {
  KVMap,
  type KVSpec,
  OutputPill,
  type OutputItem,
  Pane,
} from './hash-family-kit';
import { DllSpliceTrack, OpBanner, dkMeta, dkSteps } from './design-family-kit';

type LruOp = { kind: 'get'; key: number } | { kind: 'put'; key: number; val: number };

interface LruInput {
  cap: number;
  ops: LruOp[];
}

interface LruNode {
  key: number;
  val: number;
}

interface LruState {
  cap: number;
  list: LruNode[];
  op: string;
  out: number | null;
  evicted: LruNode | null;
  touched: number | null;
  /** Every get() result so far, in call order — the operation transcript's output. */
  results: number[];
  done: boolean;
}

function record({ cap, ops }: LruInput): Frame<LruState>[] {
  const cache = new Map<number, LruNode>();
  let list: LruNode[] = [];
  const results: number[] = [];

  const remove = (n: LruNode) => {
    list = list.filter((x) => x.key !== n.key);
  };
  const addHead = (n: LruNode) => {
    remove(n);
    list.unshift(n);
  };

  const { emit, frames } = createPrepRecorder<LruState>(() => ({
    cap,
    list: list.map((x) => ({ ...x })),
    op: '',
    out: null,
    evicted: null,
    touched: null,
    results: [...results],
    done: false,
  }));

  emit(
    'INIT',
    `cap=${cap}`,
    `The map finds a node. The list keeps the newest key at the front and the oldest at the tail. A full put of a new key evicts the tail.`,
    {},
  );

  for (const o of ops) {
    if (o.kind === 'get') {
      const n = cache.get(o.key);
      if (!n) {
        results.push(-1);
        emit(
          'GET',
          `get ${o.key} miss`,
          `Get(${o.key}): key not in map → return -1.`,
          { op: `get ${o.key}`, out: -1 },
          'bad',
        );
        continue;
      }
      addHead(n);
      results.push(n.val);
      emit(
        'GET',
        `get ${o.key}=${n.val}`,
        `Get(${o.key}): hit, return ${n.val}. Its node moves to the MRU front, the far end from eviction.`,
        { op: `get ${o.key}`, out: n.val, touched: o.key },
        'good',
      );
    } else {
      const existing = cache.get(o.key);
      if (existing) {
        existing.val = o.val;
        addHead(existing);
        emit(
          'PUT',
          `put ${o.key}=${o.val} update`,
          `Put(${o.key}, ${o.val}): key exists — overwrite its value and move it to the MRU front. The size is unchanged, so nothing is evicted.`,
          { op: `put ${o.key}=${o.val}`, touched: o.key },
        );
        continue;
      }
      let evicted: LruNode | null = null;
      if (cache.size >= cap && cap > 0) {
        const lru = list[list.length - 1]!;
        if (lru) {
          evicted = { ...lru };
          remove(lru);
          cache.delete(lru.key);
          emit(
            'EVICT',
            `evict ${lru.key}`,
            `At capacity ${cap}. Evict LRU key ${lru.key} (the node at tail.prev) and delete it from the map before inserting new key ${o.key}.`,
            { op: `put ${o.key}=${o.val}`, evicted },
          );
        }
      }
      const node: LruNode = { key: o.key, val: o.val };
      cache.set(o.key, node);
      addHead(node);
      emit(
        'PUT',
        `put ${o.key}=${o.val}`,
        `Insert new node (${o.key}, ${o.val}) at MRU front. Map now has ${cache.size} entr${cache.size === 1 ? 'y' : 'ies'}.`,
        { op: `put ${o.key}=${o.val}`, touched: o.key, evicted },
      );
    }
  }

  emit(
    'DONE',
    `${list.length} nodes`,
    `Done. The get calls returned [${results.join(', ')}]. Final order MRU → LRU: ${list.map((n) => `${n.key}:${n.val}`).join(', ') || 'empty'}.`,
    { op: 'done', done: true },
    'good',
  );
  return frames;
}

function View({ frame, previousFrame }: PluginViewProps<LruState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const prev = previousFrame?.state;
  const prevKeys = new Set(prev?.list.map((n) => n.key) ?? []);

  const step = s.done ? 3 : s.evicted ? 2 : s.op.startsWith('put') ? 1 : 0;
  const tone =
    s.out !== null && s.out < 0
      ? 'bad'
      : s.out !== null
        ? 'good'
        : s.evicted
          ? 'bad'
          : 'now';

  const mapEntries: KVSpec[] = s.list.map((n, idx) => ({
    k: `key ${n.key}`,
    v: `val=${n.val} (@${idx === 0 ? 'MRU' : idx === s.list.length - 1 ? 'LRU' : idx})`,
    state:
      n.key === s.touched
        ? s.op.startsWith('get')
          ? 'hit'
          : prevKeys.has(n.key)
            ? 'bumped'
            : 'fresh'
        : 'idle',
  }));
  if (s.evicted) {
    mapEntries.push({
      k: `key ${s.evicted.key}`,
      v: `evicted (${s.evicted.val})`,
      state: 'gone',
    });
  }

  const outItems: OutputItem[] = s.results.map((r, i) => ({
    text: String(r),
    fresh: i === s.results.length - 1 && prev?.results.length !== s.results.length,
    tag: r < 0 ? 'miss' : 'hit',
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps('probe map[key]', 'splice node to MRU head', 'evict LRU tail if full', 'return O(1)')}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'cap', v: `${s.list.length}/${s.cap}`, tone: s.list.length >= s.cap ? 'now' : 'look' },
        { k: 'op', v: s.op || 'init', tone: 'now' },
        ...(s.out !== null
          ? [{ k: 'return', v: s.out, tone: (s.out >= 0 ? 'good' : 'bad') as 'good' | 'bad' }]
          : []),
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={s.done ? 'DONE' : s.evicted ? 'EVICT' : s.op.split(' ')[0]?.toUpperCase() || 'INIT'}
          sig={s.op || `LRUCache(capacity = ${s.cap})`}
          tone={tone}
          pills={[
            { label: 'size', value: `${s.list.length}/${s.cap}`, tone: 'mem' },
            ...(s.touched !== null
              ? [{ label: 'promoted', value: `key ${s.touched} → MRU`, tone: 'now' as const }]
              : []),
            ...(s.out !== null
              ? [
                  {
                    label: 'return',
                    value: s.out,
                    tone: (s.out >= 0 ? 'good' : 'bad') as 'good' | 'bad',
                  },
                ]
              : []),
          ]}
        />

        <Pane
          label="Doubly-Linked Recency List — HEAD (MRU) ⇄ TAIL (LRU)"
          tag={s.evicted ? `evicted k:${s.evicted.key}` : `${s.list.length} active`}
          tagTone={s.evicted ? 'bad' : s.touched !== null ? 'now' : 'mem'}
        >
          <DllSpliceTrack
            headLabel="MRU"
            tailLabel="LRU"
            nodes={s.list.map((n, i) => ({
              key: n.key,
              value: n.val,
              role:
                n.key === s.touched
                  ? s.op.startsWith('get')
                    ? 'HIT · MRU'
                    : 'SPLICE · MRU'
                  : i === 0
                    ? 'MRU'
                    : i === s.list.length - 1
                      ? 'LRU'
                      : `#${i}`,
              state:
                n.key === s.touched
                  ? s.op.startsWith('get')
                    ? 'hit'
                    : 'active'
                  : 'idle',
            }))}
            evictedNode={
              s.evicted
                ? {
                    key: s.evicted.key,
                    value: s.evicted.val,
                    role: 'EVICTED LRU',
                    state: 'evicted',
                  }
                : null
            }
          />
        </Pane>

        <div className="hk-row">
          <Pane
            label="Hash Map Index — key → list node pointer"
            tag={`O(1) lookup`}
            tagTone="look"
          >
            <KVMap entries={mapEntries} emptyText="map empty — awaiting put(k, v)" />
          </Pane>
          <OutputPill
            label="get(key) Return Stream"
            items={outItems}
            tone={s.out !== null && s.out < 0 ? 'bad' : 'good'}
            emptyText="no get() calls yet"
          />
        </div>
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<LruState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="capacity" v={s.cap} />
      <VizStatRow k="size" v={s.list.length} />
      <VizStatRow k="op" v={s.op || '—'} />
      <VizStatRow k="returned" v={s.out ?? '—'} />
      <VizStatRow k="MRU" v={s.list[0]! ? `${s.list[0]!.key}:${s.list[0]!.val}` : '—'} />
      <VizStatRow
        k="LRU"
        v={
          s.list[s.list.length - 1]!
            ? `${s.list[s.list.length - 1]!.key}:${s.list[s.list.length - 1]!.val}`
            : '—'
        }
      />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-lru-cache';
export const title = 'LRU Cache';

export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz as QuizQuestion[] },
  inputs: [
    {
      id: 'lru1',
      label: 'cap 2 · put 1,2 · get 1 · put 3 · get 2',
      value: {
        cap: 2,
        ops: [
          { kind: 'put', key: 1, val: 1 },
          { kind: 'put', key: 2, val: 2 },
          { kind: 'get', key: 1 },
          { kind: 'put', key: 3, val: 3 },
          { kind: 'get', key: 2 },
        ],
      },
    },
    {
      id: 'lru2',
      label: 'cap 2 · update key 2 twice · get 1 · put 3 evicts 1',
      hint: 'Returns [1, -1, 30, 3]. put(2,20) only overwrites key 2, so get(1) still finds 1. put(2,30) makes key 2 the most recent, so put(3,3) evicts key 1, and get(2) returns the new value 30.',
      value: {
        cap: 2,
        ops: [
          { kind: 'put', key: 1, val: 1 },
          { kind: 'put', key: 2, val: 2 },
          { kind: 'put', key: 2, val: 20 },
          { kind: 'get', key: 1 },
          { kind: 'put', key: 2, val: 30 },
          { kind: 'put', key: 3, val: 3 },
          { kind: 'get', key: 1 },
          { kind: 'get', key: 2 },
          { kind: 'get', key: 3 },
        ],
      },
    },
  ] satisfies SampleInput<LruInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as LruState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.results.join(', ')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
