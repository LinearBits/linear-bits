import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder, GraphBoard } from '@linear-anim/runtime';
import {
  VizStatRow,
  RailGroup,
  RailResult,
  RailStack,
  RailStat,
  VizInspector,
  VizEmpty,
  VizStage,
} from '@linear-anim/runtime';
import type { AlternativeSimulator } from '../types';

interface BipInput {
  adj: number[][];
  pos: [number, number][];
}

interface DfsBipState {
  adj: number[][];
  pos: [number, number][];
  /** 0 uncoloured, 1 team-1, 2 team-2 */
  colors: number[];
  /** Open colorComponent calls, outermost first. */
  stack: number[];
  calls: number;
  active: number | null;
  inspect: number | null;
  clashEdge: [number, number] | null;
  bipartite: boolean | null;
  done: boolean;
}

const team = (c: number) => `team-${c}`;

function record({ adj, pos }: BipInput): Frame<DfsBipState>[] {
  const n = adj.length;
  const colors = new Array<number>(n).fill(0);
  const stack: number[] = [];
  let calls = 0;
  let bipartite: boolean | null = null;

  const { emit, frames } = createRecorder<DfsBipState>(() => ({
    adj,
    pos,
    colors: colors.slice(),
    stack: stack.slice(),
    calls,
    active: null,
    inspect: null,
    clashEdge: null,
    bipartite,
    done: false,
  }));

  emit(
    'INIT',
    'colors all 0',
    `colors starts as ${n} zeros (uncoloured). Instead of a queue, colorComponent recurses: it paints a node, then dives into each uncoloured neighbour with the opposite colour before looking at the next one.`,
    { active: null, inspect: null, clashEdge: null },
  );

  const colorComponent = (vertex: number, color: number): boolean => {
    stack.push(vertex);
    calls += 1;
    colors[vertex] = color;
    emit(
      'PAINT',
      `paint ${vertex} team-${color}`,
      `colorComponent(${vertex}, ${color}): paint node ${vertex} team-${color}. ${stack.length} call${stack.length === 1 ? '' : 's'} open on the recursion stack.`,
      { active: vertex, inspect: null, clashEdge: null },
    );
    for (const neighbor of adj[vertex]!) {
      if (colors[neighbor] === 0) {
        emit(
          'CALL',
          `recurse ${vertex}→${neighbor}`,
          `Neighbour ${neighbor} is uncoloured, so call colorComponent(${neighbor}, ${3 - color}) — node ${vertex} waits until that whole branch is coloured.`,
          { active: vertex, inspect: neighbor, clashEdge: null },
        );
        if (!colorComponent(neighbor, 3 - color)) {
          emit(
            'UNWIND',
            `${vertex} returns false`,
            `colorComponent(${neighbor}) returned false, so colorComponent(${vertex}) stops scanning and returns false too.`,
            { active: vertex, inspect: neighbor, clashEdge: null },
            'bad',
          );
          stack.pop();
          return false;
        }
      } else if (colors[neighbor] === color) {
        emit(
          'CLASH',
          `edge ${vertex}-${neighbor} clashes`,
          `Neighbour ${neighbor} is already team-${color}, the same as node ${vertex}. Edge ${vertex}-${neighbor} breaks the 2-colouring, so return false.`,
          { active: vertex, inspect: neighbor, clashEdge: [vertex, neighbor] },
          'bad',
        );
        stack.pop();
        return false;
      } else {
        emit(
          'OK',
          `edge ${vertex}-${neighbor} ok`,
          `Neighbour ${neighbor} is team-${colors[neighbor]}, opposite to node ${vertex} — this edge is consistent.`,
          { active: vertex, inspect: neighbor, clashEdge: null },
        );
      }
    }
    emit(
      'RETURN',
      `${vertex} returns true`,
      `Every neighbour of node ${vertex} is checked and consistent, so colorComponent(${vertex}) returns true${stack.length > 1 ? ` to node ${stack[stack.length - 2]}` : ''}.`,
      { active: vertex, inspect: null, clashEdge: null },
      'good',
    );
    stack.pop();
    return true;
  };

  for (let vertex = 0; vertex < n; vertex++) {
    if (colors[vertex] !== 0) continue;
    emit(
      'SEED',
      `start at ${vertex}`,
      `Node ${vertex} is uncoloured, so it starts a new component: call colorComponent(${vertex}, 1).`,
      { active: vertex, inspect: null, clashEdge: null },
    );
    if (!colorComponent(vertex, 1)) {
      bipartite = false;
      const clash = frames.find((frame) => frame.move.type === 'CLASH')?.state.clashEdge ?? null;
      emit(
        'DONE',
        'not bipartite',
        `colorComponent(${vertex}) returned false, so isBipartite returns false: the graph is NOT bipartite. ${calls} call${calls === 1 ? '' : 's'} made.`,
        { active: null, inspect: null, clashEdge: clash, bipartite, done: true },
        'bad',
      );
      return frames;
    }
  }

  bipartite = true;
  emit(
    'DONE',
    'bipartite',
    `Every component was coloured without a clash after ${calls} call${calls === 1 ? '' : 's'}, so return true: the graph IS bipartite.`,
    { active: null, inspect: null, clashEdge: null, bipartite, done: true },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DfsBipState>) {
  const s = frame.state;
  const painted = s.colors.filter((c) => c !== 0).length;
  const rail = (
    <>
      <RailStack
        label="call stack"
        items={s.stack.map((v) => `color(${v}, ${s.colors[v]})`)}
        topLabel="top"
      />
      <RailGroup label="scan">
        <RailStat k="current" v={s.active ?? '—'} tone="accent" />
        <RailStat k="depth" v={s.stack.length} />
        <RailStat k="calls" v={s.calls} />
        <RailStat k="painted" v={`${painted}/${s.adj.length}`} />
      </RailGroup>
      {s.bipartite !== null && (
        <RailResult
          label="bipartite"
          value={s.bipartite ? 'true' : 'false'}
          tone={s.bipartite ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => team(s.colors[node] ?? 0)}
        nodeBadge={(node) => {
          const c = s.colors[node];
          if (c === 1) return { text: 'A', tone: 'accent' };
          if (c === 2) return { text: 'B', tone: 'good' };
          return null;
        }}
        activeNode={s.active}
        inspectNode={s.inspect}
        highlightEdge={s.clashEdge}
        edgeTone={s.clashEdge ? 'clash' : 'active'}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DfsBipState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  const painted = s.colors.filter((c) => c !== 0).length;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active ?? '—'} />
      <VizStatRow k="open calls" v={s.stack.length ? s.stack.join(' → ') : '∅'} />
      <VizStatRow k="calls made" v={s.calls} />
      <VizStatRow k="painted" v={`${painted} / ${s.adj.length}`} />
      <VizStatRow k="bipartite" v={s.bipartite === null ? '?' : String(s.bipartite)} />
    </VizInspector>
  );
}

export const manifestId = 'imp-7-is-graph-bipartite';
export const approachId = 'dfs-two-coloring';

export const simulator: AlternativeSimulator = {
  time: 'O(V + E)',
  space: 'O(V)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DfsBipState | undefined;
    const ok = s?.bipartite === true;
    return { ok, label: ok ? 'bipartite' : 'not bipartite' };
  },
};
