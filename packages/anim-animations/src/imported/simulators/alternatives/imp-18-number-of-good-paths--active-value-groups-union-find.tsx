import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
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
import type { AlternativeSimulator } from '../types';

interface GPInput {
  vals: number[];
  adj: number[][];
  pos?: [number, number][];
}

interface ActiveState {
  vals: number[];
  adj: number[][];
  pos: [number, number][];
  order: number[];
  parent: number[];
  size: number[];
  active: boolean[];
  groupVal: number | null;
  node: number | null;
  neighbor: number | null;
  unions: number;
  result: number;
  done: boolean;
}

/** The edge list the code receives: each tree edge once, smaller node first. */
function edgesOf(adj: number[][]): [number, number][] {
  const edges: [number, number][] = [];
  adj.forEach((row, u) => {
    for (const v of row) if (u < v) edges.push([u, v]);
  });
  return edges;
}

function record({ vals, adj, pos }: GPInput): Frame<ActiveState>[] {
  const n = vals.length;
  const layout = pos ?? circleLayout(n);
  const adjacency: number[][] = Array.from({ length: n }, () => []);
  for (const [left, right] of edgesOf(adj)) {
    adjacency[left]!.push(right);
    adjacency[right]!.push(left);
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => vals[a]! - vals[b]!);
  const parent = Array.from({ length: n }, (_, i) => i);
  const size = new Array<number>(n).fill(1);
  const active = new Array<boolean>(n).fill(false);
  let groupVal: number | null = null;
  let node: number | null = null;
  let neighbor: number | null = null;
  let unions = 0;
  let result = n;
  let done = false;

  const find = (x: number): number => {
    if (parent[x] !== x) parent[x] = find(parent[x]!);
    return parent[x]!;
  };

  const { emit, frames } = createRecorder<ActiveState>(() => ({
    vals,
    adj,
    pos: layout,
    order: order.slice(),
    parent: parent.slice(),
    size: size.slice(),
    active: active.slice(),
    groupVal,
    node,
    neighbor,
    unions,
    result,
    done,
  }));

  emit(
    'INIT',
    `result=${n}`,
    `result starts at n = ${n}: each node alone is a good path. order sorted by value = [${order.join(', ')}]; every node starts inactive, its own component of size 1.`,
    {},
  );

  for (let start = 0; start < n; ) {
    let end = start;
    while (end < n && vals[order[end]!] === vals[order[start]!]) {
      active[order[end]!] = true;
      end += 1;
    }
    groupVal = vals[order[start]!]!;
    node = null;
    neighbor = null;
    const group = order.slice(start, end);
    emit(
      'ACTIVATE',
      `value ${groupVal}`,
      `Value group ${groupVal}: mark nodes [${group.join(', ')}] active. Now exactly the nodes with value ≤ ${groupVal} are active, and only active nodes may be joined.`,
      {},
    );

    for (let index = start; index < end; index++) {
      node = order[index]!;
      for (const next of adjacency[node]!) {
        neighbor = next;
        if (!active[next]) {
          emit(
            'INACTIVE',
            `skip ${node}-${next}`,
            `Neighbour ${next} of ${node} is not active yet (value ${vals[next]} > ${groupVal}), so the edge ${node}–${next} waits for a later group.`,
            {},
          );
          continue;
        }
        let leftRoot = find(node);
        let rightRoot = find(next);
        if (leftRoot === rightRoot) {
          emit(
            'SAME',
            `same ${node}-${next}`,
            `Neighbour ${next} is active, but find(${node}) = find(${next}) = ${leftRoot}: they are already one component, so union returns early.`,
            {},
          );
          continue;
        }
        const tie = size[leftRoot] === size[rightRoot];
        if (size[leftRoot]! < size[rightRoot]!) [leftRoot, rightRoot] = [rightRoot, leftRoot];
        parent[rightRoot] = leftRoot;
        size[leftRoot]! += size[rightRoot]!;
        unions += 1;
        emit(
          'UNION',
          `union ${node}-${next}`,
          `Neighbour ${next} is active, so union(${node}, ${next}): root ${rightRoot} hangs under ${tie ? `root ${leftRoot} (sizes tie)` : `the larger root ${leftRoot}`}, whose component now holds ${size[leftRoot]} nodes.`,
          {},
        );
      }
    }

    const counts = new Map<number, number>();
    for (let index = start; index < end; index++) {
      const root = find(order[index]!);
      counts.set(root, (counts.get(root) ?? 0) + 1);
    }
    let added = 0;
    for (const count of counts.values()) added += (count * (count - 1)) / 2;
    result += added;
    node = null;
    neighbor = null;
    emit(
      'COUNT',
      `+${added}`,
      `Value-${groupVal} nodes per component: [${[...counts.values()].join(', ')}]. Each count c adds c·(c−1)/2 paths between equal endpoints: +${added}, so result = ${result}.`,
      {},
    );
    start = end;
  }

  groupVal = null;
  done = true;
  emit(
    'DONE',
    `${result} good paths`,
    `Every value group is processed after ${unions} ${unions === 1 ? 'union' : 'unions'}. Return result = ${result} good paths.`,
    {},
    'good',
  );
  return frames;
}

function team(s: ActiveState, node: number): string {
  if (s.groupVal !== null && s.vals[node] === s.groupVal) return 'team-1';
  if (s.active[node]) return 'team-2';
  return 'team-0';
}

function components(s: ActiveState): string {
  const root = (x: number): number => {
    let r = x;
    while (s.parent[r] !== r) r = s.parent[r]!;
    return r;
  };
  const roots = new Set<number>();
  s.active.forEach((on, i) => {
    if (on) roots.add(root(i));
  });
  return roots.size === 0 ? '—' : [...roots].map((r) => `${r}:${s.size[r]}`).join(' ');
}

function View({ frame }: PluginViewProps<ActiveState>) {
  const s = frame.state;
  const activeCount = s.active.filter(Boolean).length;
  const edge: [number, number] | null =
    s.node !== null && s.neighbor !== null ? [s.node, s.neighbor] : null;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="value" v={s.groupVal ?? '—'} tone="accent" />
            <RailStat k="paths" v={s.result} />
          </RailGroup>
          <RailGroup label="union-find">
            <RailStat k="active" v={`${activeCount} / ${s.vals.length}`} />
            <RailStat k="unions" v={s.unions} />
            <RailStat k="root:size" v={components(s)} />
          </RailGroup>
          {s.done && <RailResult label="answer" value={s.result} tone="good" />}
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
          tone: s.vals[node] === s.groupVal ? 'accent' : s.active[node] ? 'good' : 'muted',
        })}
        activeNode={s.node}
        inspectNode={s.neighbor}
        highlightEdge={edge}
        edgeTone={edge && !s.active[edge[1]] ? 'warn' : 'active'}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ActiveState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="processing value" v={s.groupVal ?? '—'} />
      <VizStatRow k="result" v={s.result} />
      <VizStatRow k="order" v={`[${s.order.join(', ')}]`} />
      <VizStatRow k="active" v={`[${s.active.map((a) => (a ? 1 : 0)).join(', ')}]`} />
      <VizStatRow k="parent" v={`[${s.parent.join(', ')}]`} />
      <VizStatRow k="size" v={`[${s.size.join(', ')}]`} />
    </VizInspector>
  );
}

export const manifestId = 'imp-18-number-of-good-paths';
export const approachId = 'active-value-groups-union-find';

export const simulator: AlternativeSimulator = {
  time: 'O(N log N + E·α(N))',
  space: 'O(N + E)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ActiveState | undefined;
    return { ok: true, label: `${s ? s.result : 0} good paths` };
  },
};
