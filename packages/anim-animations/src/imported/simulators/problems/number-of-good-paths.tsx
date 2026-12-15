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
  VizStatRow,
  RailGroup,
  RailResult,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

interface GPInput {
  vals: number[];
  adj: number[][];
  /** Optional layout override; the tree is laid out on a circle otherwise. */
  pos?: [number, number][];
}

interface GPState {
  vals: number[];
  adj: number[][];
  pos: [number, number][];
  parent: number[];
  active: number | null;
  inspect: number | null;
  highlightEdge: [number, number] | null;
  groupVal: number | null; // the value of the group currently being processed
  res: number;
  done: boolean;
}

function record({ vals, adj, pos }: GPInput): Frame<GPState>[] {
  const n = vals.length;
  const layout = pos ?? circleLayout(n);
  const parent = Array.from({ length: n }, (_, i) => i);
  let res = n;

  const find = (x: number): number => {
    if (parent[x] !== x) parent[x] = find(parent[x]!);
    return parent[x]!;
  };

  const { emit, frames } = createRecorder<GPState>(() => ({
    vals: vals,
    adj: adj,
    pos: layout,
    parent: parent.slice(),
    res: res,
    active: null,
    inspect: null,
    highlightEdge: null,
    groupVal: null,
    done: false,
  }));

  emit(
    'INIT',
    `res=${res}`,
    `A good path has equal end values and nothing larger between. Go through values in ascending order, union neighbours ≤ the value, count pairs per component. res starts at n = ${n}: every node alone.`,
    { active: null, inspect: null, highlightEdge: null, groupVal: null },
  );

  const ids = Array.from({ length: n }, (_, i) => i).sort((a, b) => vals[a]! - vals[b]!);

  let i = 0;
  while (i < n) {
    let j = i;
    while (j < n && vals[ids[j]!] === vals[ids[i]!]) j += 1;
    const val = vals[ids[i]!]!;
    const groupNodes = ids.slice(i, j);
    emit(
      'GROUP',
      `value ${val}`,
      `Process the value group ${val}: nodes [${groupNodes.join(', ')}]. Union each of them with any neighbour whose value is ≤ ${val}.`,
      { active: null, inspect: null, highlightEdge: null, groupVal: val },
    );

    for (let k = i; k < j; k++) {
      const u = ids[k]!;
      for (const v of adj[u]!) {
        if (vals[v]! <= vals[u]!) {
          const ru = find(u);
          const rv = find(v);
          if (ru !== rv) {
            if (vals[ru]! < vals[rv]!) parent[ru] = rv;
            else parent[rv] = ru;
            emit(
              'UNION',
              `union ${u}-${v}`,
              `Neighbour ${v} (value ${vals[v]}) ≤ ${vals[u]}, so union ${u} and ${v} into one component.`,
              { active: u, inspect: v, highlightEdge: [u, v], groupVal: val },
            );
          } else {
            emit(
              'SAME',
              `skip ${u}-${v}`,
              `Neighbour ${v} (value ${vals[v]}) ≤ ${vals[u]}, but ${u} and ${v} are already in the same component.`,
              { active: u, inspect: v, highlightEdge: [u, v], groupVal: val },
            );
          }
        }
      }
    }

    const cnt = new Map<number, number>();
    for (let k = i; k < j; k++) {
      const r = find(ids[k]!);
      cnt.set(r, (cnt.get(r) ?? 0) + 1);
    }
    let added = 0;
    for (const c of cnt.values()) added += (c * (c - 1)) / 2;
    res += added;
    const sizes = [...cnt.values()].join(', ');
    emit(
      'COUNT',
      `+${added}`,
      `Within value ${val}, the components hold [${sizes}] of these nodes. Each component of size c adds c·(c−1)/2 good paths: +${added}. res = ${res}.`,
      { active: null, inspect: null, highlightEdge: null, groupVal: val },
    );

    i = j;
  }

  emit(
    'DONE',
    `${res} good paths`,
    `All value groups processed. Total good paths = ${res}.`,
    { active: null, inspect: null, highlightEdge: null, groupVal: null, done: true },
    'good',
  );
  return frames;
}

function team(s: GPState, node: number): string {
  if (s.groupVal !== null && s.vals[node] === s.groupVal) return 'team-1';
  if (s.groupVal !== null && s.vals[node]! < s.groupVal) return 'team-2';
  return 'team-0';
}

function View({ frame }: PluginViewProps<GPState>) {
  const s = frame.state;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="value" v={s.groupVal ?? '—'} tone="accent" />
            <RailStat k="paths" v={s.res} />
          </RailGroup>
          {s.done && <RailResult label="answer" value={s.res} tone="good" />}
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => team(s, node)}
        label={(node) => String(node)}
        nodeBadge={(node) => ({
          text: `val:${s.vals[node]}`,
          tone: s.vals[node] === s.groupVal ? 'accent' : 'muted',
        })}
        activeNode={s.active}
        inspectNode={s.inspect}
        highlightEdge={s.highlightEdge}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<GPState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="processing value" v={s.groupVal ?? '—'} />
      <VizStatRow k="good paths (res)" v={s.res} />
      <VizStatRow k="parent" v={`[${s.parent.join(', ')}]`} />
      <VizStatRow k="vals" v={`[${s.vals.join(', ')}]`} />
    </VizInspector>
  );
}

// Tree: 0-1-2, 2-3, 2-4. vals chosen so nodes 1 & 4 (both value 3) form one good path.
const T5: GPInput = {
  vals: [1, 3, 2, 1, 3],
  adj: [[1], [0, 2], [1, 3, 4], [2], [2]],
};
// Path 0-1-2-3 with vals [1,1,1,1]: every pair is a good path -> 4 + 6 = 10.
const T4: GPInput = {
  vals: [1, 1, 1, 1],
  adj: [[1], [0, 2], [1, 3], [2]],
};

export const manifestId = 'imp-18-number-of-good-paths';
export const title = 'Number of Good Paths';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 't5', label: '5 nodes', value: T5 },
    { id: 't4', label: '4 nodes', value: T4 },
  ] satisfies SampleInput<GPInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as GPState | undefined;
    return { ok: true, label: `${s ? s.res : 0} good paths` };
  },
};
