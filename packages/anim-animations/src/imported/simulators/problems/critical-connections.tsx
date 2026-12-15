import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createRecorder } from '@linear-anim/runtime';
import {
  VizStage,
  RailGroup,
  RailStat,
  RailResult,
  VizStatRow,
  VizInspector,
  VizEmpty,
  DpHeader,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

interface CCInput {
  adj: number[][];
  /** Optional drawing override; nodes sit on a circle otherwise. */
  pos?: [number, number][];
}

interface CCState {
  adj: number[][];
  pos: [number, number][];
  disc: number[];
  low: number[];
  active: number | null;
  inspect: number | null;
  highlightEdge: [number, number] | null;
  bridges: [number, number][];
  done: boolean;
}

function record({ adj, pos }: CCInput): Frame<CCState>[] {
  const n = adj.length;
  const layout = pos ?? circleLayout(n);
  const disc = new Array<number>(n).fill(-1);
  const low = new Array<number>(n).fill(-1);
  const bridges: [number, number][] = [];
  let timer = 0;

  const { emit, frames } = createRecorder<CCState>(() => ({
    adj,
    pos: layout,
    disc: disc.slice(),
    low: low.slice(),
    active: null,
    inspect: null,
    highlightEdge: null,
    bridges: bridges.map((b) => [b[0], b[1]] as [number, number]),
    done: false,
  }));

  emit(
    'INIT',
    'Tarjan',
    'disc[u] is when DFS first reaches u; low[u] is the earliest disc its subtree can reach through one back edge. Tree edge u–v is critical when low[v] > disc[u]. The edge back to the parent is skipped.',
    { active: null, inspect: null, highlightEdge: null },
  );

  const dfs = (u: number, parent: number) => {
    disc[u] = timer;
    low[u] = timer;
    timer += 1;
    emit(
      'DISCOVER',
      `disc[${u}]=${disc[u]}`,
      `Enter node ${u}: set disc[${u}] = low[${u}] = ${disc[u]}.`,
      { active: u, inspect: null, highlightEdge: null },
    );

    for (const v of adj[u]!) {
      if (v === parent) continue;
      if (disc[v] === -1) {
        emit(
          'TREE',
          `edge ${u}-${v}`,
          `Tree edge ${u} → ${v}: ${v} is undiscovered, so recurse into it.`,
          { active: u, inspect: v, highlightEdge: [u, v] },
        );
        dfs(v, u);
        if (low[v]! < low[u]!) {
          low[u]! = low[v]!;
          emit(
            'LOW',
            `low[${u}]=${low[u]}`,
            `Back from ${v}: low[${v}] = ${low[v]} is smaller, so pull low[${u}] down to ${low[u]}.`,
            { active: u, inspect: v, highlightEdge: [u, v] },
          );
        }
        if (low[v]! > disc[u]) {
          bridges.push([u, v]);
          emit(
            'BRIDGE',
            `bridge ${u}-${v}`,
            `low[${v}] = ${low[v]} > disc[${u}] = ${disc[u]}: nothing in ${v}'s subtree reaches back to ${u} or above it, so edge ${u}-${v} is a bridge.`,
            { active: u, inspect: v, highlightEdge: [u, v] },
          );
        } else {
          emit(
            'NOBRIDGE',
            `keep ${u}-${v}`,
            `low[${v}] = ${low[v]} ≤ disc[${u}] = ${disc[u]}: a back-edge bypasses ${u}-${v}, so it is not a bridge.`,
            { active: u, inspect: v, highlightEdge: [u, v] },
          );
        }
      } else if (disc[v]! < low[u]!) {
        low[u]! = disc[v]!;
        emit(
          'BACK',
          `low[${u}]=${low[u]}`,
          `Back edge ${u} → ${v}: ${v} is already visited at disc ${disc[v]}, so lower low[${u}] to ${low[u]}.`,
          { active: u, inspect: v, highlightEdge: [u, v] },
        );
      }
    }
  };

  dfs(0, -1);

  const bridgeText = bridges.length ? bridges.map((b) => `(${b[0]}, ${b[1]})`).join(', ') : 'none';
  emit(
    'DONE',
    bridgeCount(bridges.length),
    `DFS complete. Critical connections (bridges): ${bridgeText}.`,
    { active: null, inspect: null, highlightEdge: null, done: true },
    'good',
  );
  return frames;
}

function bridgeCount(count: number): string {
  return `${count} ${count === 1 ? 'bridge' : 'bridges'}`;
}

/** The returned edge list, in the order the DFS confirms the bridges. */
function bridgeList(bridges: readonly [number, number][]): string {
  return `[${bridges.map((b) => `[${b[0]}, ${b[1]}]`).join(', ')}]`;
}

function isBridge(s: CCState, v: number, u: number): boolean {
  return s.bridges.some((b) => (b[0] === v && b[1] === u) || (b[0] === u && b[1] === v));
}

/** GraphBoard's defaults: a 300×220 box grown to hold every 20px node. */
const NODE_R = 20;
function boardBox(pos: readonly [number, number][]) {
  let x0 = 0;
  let y0 = 0;
  let x1 = 300;
  let y1 = 220;
  for (const [x, y] of pos) {
    x0 = Math.min(x0, Math.floor(x - NODE_R - 4));
    y0 = Math.min(y0, Math.floor(y - NODE_R - 4));
    x1 = Math.max(x1, Math.ceil(x + NODE_R + 10));
    y1 = Math.max(y1, Math.ceil(y + NODE_R + 10));
  }
  return `${x0} ${y0} ${x1 - x0} ${y1 - y0}`;
}

/**
 * GraphBoard lights one tone at a time, so the confirmed bridges are drawn on a
 * matching overlay: they stay red while the DFS keeps walking other edges.
 */
export function BridgeOverlay({ s }: { s: Pick<CCState, 'pos' | 'bridges'> }) {
  return (
    <svg
      viewBox={boardBox(s.pos)}
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    >
      {s.bridges.map(([a, b]) => {
        const [ax, ay] = s.pos[a]!;
        const [bx, by] = s.pos[b]!;
        const len = Math.hypot(bx - ax, by - ay) || 1;
        const ux = ((bx - ax) / len) * (NODE_R + 1);
        const uy = ((by - ay) / len) * (NODE_R + 1);
        return (
          <line
            key={`${Math.min(a, b)}-${Math.max(a, b)}`}
            x1={ax + ux}
            y1={ay + uy}
            x2={bx - ux}
            y2={by - uy}
            stroke="var(--edge-clash)"
            strokeWidth={3}
            strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
}

/** disc[] and low[] per node under the graph: the two numbers every step compares. */
function DiscLowTable({ s }: { s: CCState }) {
  const nodes = s.adj.map((_, n) => n);
  const row = (label: string, values: number[] | null) => (
    <div className="flex" style={{ gap: 4 }}>
      <DpHeader width={36}>{label}</DpHeader>
      {nodes.map((n) => (
        <DpHeader key={n} width={30}>
          {values === null ? (
            n
          ) : (
            <span className={n === s.active ? 'text-accent' : 'text-ink2'}>
              {values[n] === -1 ? '·' : values[n]}
            </span>
          )}
        </DpHeader>
      ))}
    </div>
  );
  return (
    <div className="flex flex-col" style={{ alignSelf: 'center' }}>
      {row('node', null)}
      {row('disc', s.disc)}
      {row('low', s.low)}
    </div>
  );
}

function View({ frame }: PluginViewProps<CCState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="node">
        <RailStat k="active" v={s.active ?? '—'} tone={s.active !== null ? 'accent' : undefined} />
        <RailStat k="inspect" v={s.inspect ?? '—'} />
      </RailGroup>
      {(s.done || s.bridges.length > 0) && (
        <RailResult
          label="bridges"
          value={s.bridges.length ? s.bridges.map((b) => `(${b[0]},${b[1]})`).join(' ') : 'none'}
          tone={s.done ? (s.bridges.length > 0 ? 'good' : 'bad') : 'accent'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      {/* Sized to the graph, not the column: the overlay fills this box, so a
          wider table below (8+ nodes) must not stretch it off the board. */}
      <div style={{ position: 'relative', width: 'max-content', alignSelf: 'center' }}>
        <GraphBoard
          adj={s.adj}
          pos={s.pos}
          nodeClass={(node) =>
            s.disc[node] === -1 ? 'team-0' : node === s.active ? 'team-1' : 'team-2'
          }
          nodeBadge={(node) => {
            if (s.disc[node] === -1) return null;
            return {
              text: `${s.disc[node]}/${s.low[node]}`,
              tone: node === s.active ? 'accent' : 'good',
            };
          }}
          activeNode={s.active}
          inspectNode={s.inspect}
          highlightEdge={s.highlightEdge}
          edgeTone={
            s.highlightEdge && isBridge(s, s.highlightEdge[0], s.highlightEdge[1])
              ? 'clash'
              : 'active'
          }
        />
        <BridgeOverlay s={s} />
      </div>
      <DiscLowTable s={s} />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<CCState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const fmt = (arr: number[]) => `[${arr.map((x) => (x === -1 ? '·' : x)).join(', ')}]`;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="disc" v={fmt(s.disc)} />
      <VizStatRow k="low" v={fmt(s.low)} />
      <VizStatRow
        k="bridges"
        v={s.bridges.length ? s.bridges.map((b) => `(${b[0]},${b[1]})`).join(' ') : '∅'}
      />
    </VizInspector>
  );
}

// 0-1-2 triangle, then bridge 2-3 and bridge 3-4 (a tail).
const G5: CCInput = {
  adj: [[1, 2], [0, 2], [1, 0, 3], [2, 4], [3]],
};
// Two triangles joined by a single bridge (1-3), drawn side by side so no edge
// crosses the bridge (on a circle, 0-2 would cut straight through it).
const G6: CCInput = {
  adj: [
    [1, 2],
    [0, 2, 3],
    [0, 1],
    [1, 4, 5],
    [3, 5],
    [3, 4],
  ],
  pos: [
    [36, 45],
    [106, 110],
    [36, 175],
    [194, 110],
    [264, 45],
    [264, 175],
  ],
};

export const manifestId = 'imp-25-critical-connections-in-a-network';
export const title = 'Critical Connections in a Network';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'g5', label: '5 nodes', value: G5 },
    { id: 'g6', label: '6 nodes', value: G6 },
  ] satisfies SampleInput<CCInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as CCState | undefined;
    return { ok: true, label: bridgeList(s ? s.bridges : []) };
  },
};
