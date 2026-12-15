import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

/** A friendship log: [timestamp, personX, personY], people are 0-indexed. */
export type Log = [number, number, number];

export interface EMInput {
  /** Number of people (0..n-1). */
  n: number;
  logs: Log[];
  /** Optional layout override; the board is laid out on a circle of n people otherwise. */
  pos?: [number, number][];
}

interface EMState {
  parent: number[];
  size: number[];
  /** Union edges drawn so far (0-indexed). */
  adj: number[][];
  pos: [number, number][];
  /** Highlighted union pair (0-indexed) or null. */
  pair: [number, number] | null;
  /** Timestamp of the log currently processed, or null. */
  ts: number | null;
  components: number;
  /** Earliest timestamp at which everyone is connected, or null if not yet / never. */
  earliest: number | null;
  done: boolean;
}

function record({ n, logs, pos }: EMInput): Frame<EMState>[] {
  const layout = pos ?? circleLayout(n);
  // Sort logs by timestamp ascending (stable copy — never mutate the input).
  const sorted = logs.slice().sort((a, b) => a[0] - b[0]);

  const parent = Array.from({ length: n }, (_, i) => i);
  const size = new Array<number>(n).fill(1);
  const adj: number[][] = Array.from({ length: n }, () => []);
  let components = n;
  let earliest: number | null = null;

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x]! = parent[parent[x]!]!;
      x = parent[x]!;
    }
    return x;
  };
  const { emit, frames } = createRecorder<EMState>(() => ({
    parent: parent.slice(),
    size: size.slice(),
    adj: adj.map((row) => row.slice()),
    pos: layout,
    components: components,
    earliest: earliest,
    pair: null,
    ts: null,
    done: false,
  }));
  // renamed from snapshot

  emit(
    'INIT',
    `${n} people · ${sorted.length} logs`,
    `Earliest Moment Everyone Becomes Friends: ${n} people start as ${n} separate components. We sort the ${sorted.length} friendship logs by timestamp ascending and union each pair; the answer is the first timestamp at which the component count reaches 1.`,
    { pair: null, ts: null },
  );

  for (const [index, [ts, x, y]] of sorted.entries()) {
    adj[x]!.push(y);
    adj[y]!.push(x);
    const rx = find(x);
    const ry = find(y);
    if (rx === ry) {
      emit(
        'UNION',
        `t=${ts}: ${x}~${y}`,
        `At t=${ts}, ${x} and ${y} become friends, but they are already in the same component (root ${rx}). The component count stays ${components}.`,
        { pair: [x, y], ts: ts },
      );
      continue;
    }
    // Union by size.
    let big = rx;
    let small = ry;
    if (size[big]! < size[small]!) {
      big = ry;
      small = rx;
    }
    parent[small] = big;
    size[big]! += size[small]!;
    components -= 1;
    if (components === 1) {
      earliest = ts;
      const unread = sorted.length - index - 1;
      emit(
        'CONNECTED',
        `t=${ts}: all joined`,
        `At t=${ts}, ${x} and ${y} merge their groups under root ${big} and the component count drops to 1 — everyone is now connected. No earlier log could have done it, so return ${ts} at once${unread > 0 ? ` and leave the ${unread} later log${unread === 1 ? '' : 's'} unread` : ''}.`,
        { pair: [x, y], ts: ts },
        'good',
      );
      break;
    } else {
      emit(
        'UNION',
        `t=${ts}: ${x}~${y}`,
        `At t=${ts}, ${x} and ${y} merge their groups under root ${big}; the component count drops to ${components}.`,
        { pair: [x, y], ts: ts },
      );
    }
  }

  if (earliest !== null) {
    emit(
      'DONE',
      `earliest = ${earliest}`,
      `Everyone became connected at timestamp ${earliest} — the earliest moment when all ${n} people are friends.`,
      { pair: null, ts: earliest, done: true },
      'good',
    );
  } else {
    emit(
      'DONE',
      `earliest = -1`,
      `All logs processed but ${components} components remain — the group never fully connects, so the answer is -1.`,
      { pair: null, ts: null, done: true },
      'bad',
    );
  }

  return frames;
}

export function colorOf(parent: number[], node: number): number {
  let r = node;
  while (parent[r] !== r) r = parent[r]!;
  return r % 3;
}

function View({ frame }: PluginViewProps<EMState>) {
  const s = frame.state;
  const ans = s.earliest ?? (s.done ? -1 : null);
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat
              k="components"
              v={s.components}
              tone={s.components === 1 ? 'good' : undefined}
            />
            <RailStat k="t" v={s.ts ?? '—'} tone="accent" />
          </RailGroup>
          {ans !== null && (
            <RailResult label="earliest" value={ans} tone={ans === -1 ? 'bad' : 'good'} />
          )}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${colorOf(s.parent, node)}`}
        nodeBadge={(node) => ({
          text: `c:${colorOf(s.parent, node)}`,
          tone: s.pair && (s.pair[0] === node || s.pair[1] === node) ? 'accent' : 'muted',
        })}
        activeNode={s.pair ? s.pair[0] : null}
        inspectNode={s.pair ? s.pair[1] : null}
        highlightEdge={s.pair}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<EMState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="people" v={s.parent.length} />
      <VizStatRow k="components" v={s.components} />
      <VizStatRow k="timestamp" v={s.ts ?? '—'} />
      <VizStatRow k="union pair" v={s.pair ? `${s.pair[0]} ~ ${s.pair[1]}` : '—'} />
      <VizStatRow k="earliest moment" v={s.earliest ?? (s.done ? -1 : '—')} />
    </VizInspector>
  );
}

const E1: EMInput = {
  // Connects fully at t=20190301 (canonical six-person example).
  n: 6,
  logs: [
    [20190101, 0, 1],
    [20190104, 3, 4],
    [20190107, 2, 3],
    [20190211, 1, 5],
    [20190224, 2, 4],
    [20190301, 0, 3],
    [20190312, 1, 2],
    [20190322, 4, 5],
  ],
};

const E3: EMInput = {
  // Listed out of time order: sorted, the merges are t=2, 4, 7 → answer 7.
  n: 4,
  logs: [
    [9, 0, 3],
    [2, 0, 1],
    [4, 1, 2],
    [7, 2, 3],
  ],
};

const E2: EMInput = {
  // Never fully connects: node 4 stays isolated → answer -1.
  n: 5,
  logs: [
    [10, 0, 1],
    [20, 1, 2],
    [30, 0, 2],
    [40, 2, 3],
  ],
};

export const manifestId = 'imp-14-the-earliest-moment-when-everyone-become-friends';
export const title = 'The Earliest Moment When Everyone Become Friends';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'connects', label: '6 people (connects)', value: E1 },
    { id: 'never', label: '5 people (never)', value: E2 },
    {
      id: 'shuffled',
      label: '4 people (logs out of order)',
      value: E3,
      hint: 'earliest = 7: in time order the merges are 0–1 at t=2, 1–2 at t=4 and 2–3 at t=7. Reading the logs as listed would reach one group at t=4, before person 3 has any friend.',
    },
  ] satisfies SampleInput<EMInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as EMState | undefined;
    const ans = s?.earliest ?? -1;
    return { ok: ans !== -1, label: `earliest = ${ans}` };
  },
};
