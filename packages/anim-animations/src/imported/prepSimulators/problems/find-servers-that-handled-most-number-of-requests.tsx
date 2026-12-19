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
import {
  OpBanner,
  ServerRackGrid,
  dkMeta,
  dkSteps,
  type ServerRackItem,
} from './design-family-kit';

interface SrvInput {
  k: number;
  arrival: number[];
  load: number[];
}

interface BusyItem {
  freeTime: number;
  id: number;
}

interface SrvState {
  k: number;
  avail: number[];
  busy: BusyItem[];
  cnt: number[];
  req: number;
  assigned: number | null;
  op: string;
  result: number[];
  done: boolean;
}

function heapPush(h: BusyItem[], item: BusyItem): BusyItem[] {
  const a = [...h, item];
  let i = a.length - 1;
  while (i > 0) {
    const p = Math.floor((i - 1) / 2);
    if (a[p]!.freeTime <= a[i]!.freeTime) break;
    [a[p]!, a[i]!] = [a[i]!, a[p]!];
    i = p;
  }
  return a;
}

function heapPop(h: BusyItem[]): [BusyItem[], BusyItem] {
  if (h.length === 0) return [[], { freeTime: 0, id: -1 }];
  const top = h[0]!;
  if (h.length === 1) return [[], top!];
  const a = [...h];
  const last = a.pop()!;
  a[0]! = last;
  let i = 0;
  for (;;) {
    const l = 2 * i + 1;
    const r = 2 * i + 2;
    let smallest = i;
    if (l < a.length && a[l]!.freeTime < a[smallest]!.freeTime) smallest = l;
    if (r < a.length && a[r]!.freeTime < a[smallest]!.freeTime) smallest = r;
    if (smallest === i) break;
    [a[i]!, a[smallest]!] = [a[smallest]!, a[i]!];
    i = smallest;
  }
  return [a, top!];
}

function insertSorted(avail: number[], id: number): number[] {
  const a = [...avail];
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (a[mid]! < id) lo = mid + 1;
    else hi = mid;
  }
  a.splice(lo, 0, id);
  return a;
}

function record({ k, arrival, load }: SrvInput): Frame<SrvState>[] {
  let busy: BusyItem[] = [];
  let avail = Array.from({ length: k }, (_, i) => i);
  const cnt = new Array(k).fill(0);

  const { emit, frames } = createPrepRecorder<SrvState>(() => ({
    k,
    avail: avail.slice(),
    busy: busy.map((b) => ({ ...b })),
    cnt: cnt.slice(),
    req: 0,
    assigned: null,
    op: '',
    result: [],
    done: false,
  }));

  emit(
    'INIT',
    `${k} servers`,
    'Busiest Servers: a min-heap holds busy servers by free time and a Fenwick tree counts the free ids. Request i takes the first free id at or after i mod k, wrapping to the smallest, and is dropped when no server is free.',
    {},
  );

  for (let i = 0; i < arrival.length; i++) {
    const arr = arrival[i]!;
    const released: BusyItem[] = [];
    while (busy.length > 0 && busy[0]!.freeTime <= arr!) {
      let freed: BusyItem;
      [busy, freed] = heapPop(busy);
      avail = insertSorted(avail, freed.id);
      released.push(freed);
    }
    if (released.length > 0) {
      const names = released.map((b) => `${b.id} (busy until ${b.freeTime})`).join(', ');
      emit(
        'RELEASE',
        `free ${released.map((b) => b.id).join(',')}`,
        `t=${arr}: release server${released.length > 1 ? 's' : ''} ${names} — an end time ≤ the arrival frees a server before the search.`,
        { req: i, op: `release @${arr}` },
      );
    }
    if (avail.length === 0) {
      emit(
        'SKIP',
        `req ${i} @${arr}`,
        `Request ${i} at t=${arr}: all ${k} servers are busy → dropped; no counter moves.`,
        {
          req: i,
          op: `skip @${arr}`,
        },
      );
      continue;
    }
    const target = i % k;
    const before = avail.filter((x) => x < target).length;
    const wrap = before === avail.length;
    const idx = wrap ? 0 : before;
    const srv = avail[idx]!;
    avail = [...avail.slice(0, idx), ...avail.slice(idx + 1)];
    cnt[srv!]!++;
    busy = heapPush(busy, { freeTime: arr! + load[i]!, id: srv });
    const pick = wrap
      ? `every free id is below ${target}, so wrap to the smallest free id`
      : `${before} free id${before === 1 ? '' : 's'} below ${target}, so take free id #${before + 1}`;
    emit(
      'ASSIGN',
      `srv ${srv}`,
      `Request ${i} at t=${arr}: target ${i} mod ${k} = ${target}; ${pick} → server ${srv}, busy until ${arr! + load[i]!}. cnt[${srv}]=${cnt[srv!]!}.`,
      {
        req: i,
        assigned: srv,
        op: `req${i}→srv${srv}`,
        cnt: cnt.slice(),
        avail: avail.slice(),
        busy: busy.slice(),
      },
      'good',
    );
  }

  const mx = Math.max(...cnt);
  const result = cnt.map((c, i) => (c === mx ? i : -1)).filter((i) => i >= 0);
  emit(
    'DONE',
    `[${result.join(',')}]`,
    `Done. Max requests handled = ${mx}. Busiest server(s): [${result.join(', ')}].`,
    { op: 'done', result, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<SrvState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;

  const isSkip = s.op.startsWith('skip');
  const isRelease = s.op.startsWith('release');
  const step = s.done ? 3 : isSkip || s.assigned !== null ? 2 : isRelease ? 1 : 0;
  const tone = isSkip ? 'bad' : s.done || s.assigned !== null ? 'good' : 'now';

  const maxCnt = Math.max(1, ...s.cnt);
  const busyMap = new Map<number, number>();
  for (const b of s.busy) busyMap.set(b.id, b.freeTime);
  const winnerSet = new Set(s.result);

  const rackItems: ServerRackItem[] = s.cnt.map((c, id) => {
    const freeUntil = busyMap.get(id);
    const isBusy = freeUntil !== undefined;
    return {
      id,
      title: `Server #${id}`,
      statusLabel: isBusy ? `busy→t${freeUntil}` : 'FREE',
      state: isBusy ? 'busy' : 'free',
      count: c,
      maxCount: maxCnt,
      assigned: s.assigned === id,
      winner: s.done && winnerSet.has(id),
      detail: `handled = ${c} req(s)${s.req % s.k === id && !s.done ? ' · target (i mod k)' : ''}`,
    };
  });

  const outItems: OutputItem[] = s.result.map((id) => ({
    text: `srv ${id}`,
    tag: `max=${s.cnt[id] ?? 0}`,
    fresh: s.done,
  }));

  return (
    <ArrayCanvas
      className="hk-board dk-board"
      steps={dkSteps(
        'release busy servers with freeTime <= arrival',
        'target = i mod k; probe >= target else wrap to min free',
        'push (arrival + load, srv) to busy min-heap',
        'return servers with max cnt',
      )}
      step={step}
      story={frame.move.caption}
      meta={dkMeta([
        { k: 'req i', v: s.req, tone: 'now' },
        { k: 'free', v: `[${s.avail.join(', ')}]`, tone: 'look' },
        { k: 'busy', v: s.busy.length, tone: 'mem' },
      ])}
    >
      <div className="hk-split">
        <OpBanner
          badge={
            s.done
              ? 'DONE'
              : isSkip
                ? 'DROPPED'
                : isRelease
                  ? 'RELEASE'
                  : s.assigned !== null
                    ? 'ASSIGN'
                    : 'INIT'
          }
          sig={s.op || `ServerPool(k = ${s.k})`}
          tone={tone}
          pills={[
            { label: 'target (i mod k)', value: `srv ${s.req % s.k}`, tone: 'look' },
            {
              label: 'free pool',
              value: s.avail.length ? `[${s.avail.join(', ')}]` : 'none',
              tone: 'mem',
            },
            ...(s.assigned !== null
              ? [{ label: 'assigned', value: `srv ${s.assigned}`, tone: 'good' as const }]
              : []),
          ]}
        />

        <Pane
          label={`Server Ring Rack — k = ${s.k} Servers (Wrap-Around Selection i mod k)`}
          tag={`${s.avail.length} free · ${s.busy.length} busy`}
          tagTone={isSkip ? 'bad' : s.assigned !== null ? 'good' : 'look'}
        >
          <ServerRackGrid items={rackItems} />
        </Pane>

        <OutputPill
          label="Busiest Server(s) — Max Requests Handled"
          items={outItems}
          tone="good"
          emptyText="awaiting final tally at stream end"
        />
      </div>
    </ArrayCanvas>
  );
}

function Inspector({ frame }: InspectorProps<SrvState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="request" v={s.req || '—'} />
      <VizStatRow k="assigned" v={s.assigned ?? '—'} />
      <VizStatRow k="avail" v={s.avail.length ? `[${s.avail.join(', ')}]` : 'empty'} />
      <VizStatRow k="counts" v={`[${s.cnt.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'prep-design-find-servers-that-handled-most-number-of-requests';
export const title = 'Find Servers That Handled Most Number of Requests';

const practiceQuiz: QuizQuestion[] = designPracticeQuiz(
  'find-servers-that-handled-most-number-of-requests',
);
export const simulator: ProblemSimulator = {
  practice: { quiz: practiceQuiz },
  inputs: [
    {
      id: 'srv1',
      label: 'k=3, arrival=[1,2,3,4,5], load=[5,1,4,3,2]',
      value: { k: 3, arrival: [1, 2, 3, 4, 5], load: [5, 1, 4, 3, 2] },
    },
    {
      id: 'srv2',
      label: 'k=3, arrival=[1,2,3,4,5,6], load=[4,4,3,1,2,1]',
      value: { k: 3, arrival: [1, 2, 3, 4, 5, 6], load: [4, 4, 3, 1, 2, 1] },
      hint: 'Expected [0, 2]: request 3 is dropped with all three busy; server 0 frees exactly at 5 and request 4 wraps from target 1 to it; servers 1 and 2 free at 6 and request 5 takes server 2, so servers 0 and 2 tie at 2.',
    },
  ] satisfies SampleInput<SrvInput>[],
  record,
  View: markAlgorithmCanvasView(View),
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as SrvState | undefined;
    return s?.done
      ? { ok: true, label: `[${s.result.join(',')}]` }
      : { ok: false, label: 'incomplete' };
  },
};
