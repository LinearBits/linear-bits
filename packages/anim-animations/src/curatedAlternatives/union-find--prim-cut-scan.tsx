import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createPrepRecorder } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import { VizStage, RailGroup, RailStat, RailStack, RailResult } from '@linear-anim/runtime';
import { GraphInspector, GraphStatRow as InspectorRow } from '@linear-anim/runtime';
import { cn, vizText } from '@linear-anim/runtime';
import type { UFInput } from '../union-find';
import type { AlternativeSimulator } from '../imported/simulators/types';

type Phase = 'init' | 'start' | 'scan' | 'pick' | 'stuck' | 'report' | 'done';

interface CutState {
  adj: number[][];
  pos: [number, number][];
  w: number[][];
  edges: [number, number, number][];
  inForest: boolean[];
  chosen: boolean[];
  start: number | null;
  /** Edge index being compared against the best of this scan. */
  cand: number | null;
  /** Cheapest crossing edge found so far in this scan (-1 = none yet). */
  best: number;
  /** Edge checks across every scan: the repeated work this method pays. */
  checks: number;
  /** Tree edges reported so far, in Kruskal's order. */
  mst: [number, number][];
  total: number;
  phase: Phase;
}

const edgeText = (e: readonly [number, number, number]) => `(${e[0]},${e[1]}) w=${e[2]}`;

function normalizeUFGraph({ n, edges, pos }: UFInput): UFInput {
  const safeN = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
  const safeEdges = edges.filter(
    ([u, v]) =>
      Number.isInteger(u) &&
      Number.isInteger(v) &&
      u >= 0 &&
      u < safeN &&
      v >= 0 &&
      v < safeN &&
      u !== v,
  );
  const safePos: [number, number][] =
    pos.length === safeN
      ? pos
      : Array.from({ length: safeN }, (_, i) => {
          const angle = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, safeN);
          return [Math.round(160 + 92 * Math.cos(angle)), Math.round(132 + 92 * Math.sin(angle))];
        });
  return { n: safeN, edges: safeEdges, pos: safePos };
}

function record(rawInput: UFInput): Frame<CutState>[] {
  const { n, edges, pos } = normalizeUFGraph(rawInput);
  const adj: number[][] = Array.from({ length: n }, () => []);
  const w: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  for (const [u, v, ww] of edges) {
    adj[u]!.push(v);
    adj[v]!.push(u);
    w[u]![v] = ww;
    w[v]![u] = ww;
  }
  const inForest = new Array<boolean>(n).fill(false);
  const chosen = new Array<boolean>(edges.length).fill(false);
  const mst: [number, number][] = [];
  let total = 0;
  let checks = 0;
  const { emit, frames } = createPrepRecorder<CutState>(() => ({
    adj,
    pos,
    w,
    edges,
    inForest: inForest.slice(),
    chosen: chosen.slice(),
    start: null,
    cand: null,
    best: -1,
    checks,
    mst: mst.slice(),
    total,
    phase: 'init',
  }));
  const snap = () => ({
    inForest: inForest.slice(),
    chosen: chosen.slice(),
    checks,
    mst: mst.slice(),
    total,
  });
  /** Which start node's tree each node joined (-1 = outside), for the captions only. */
  const treeId = new Array<number>(n).fill(-1);
  const nodesWhere = (keep: (i: number) => boolean) =>
    `{${Array.from({ length: n }, (_, i) => i)
      .filter(keep)
      .join(', ')}}`;

  emit(
    'INIT',
    `${n} nodes`,
    `Prim-style cut scan: all ${n} nodes start outside the forest and none of the ${edges.length} edges is chosen. From each node not yet in a tree, keep adding the cheapest edge with exactly one end inside.`,
  );

  for (let start = 0; start < n; start++) {
    if (inForest[start]) {
      emit(
        'SKIP',
        `skip ${start}`,
        `Node ${start} is already in a tree, so continue to the next start.`,
        {
          ...snap(),
          start,
          phase: 'start',
        },
      );
      continue;
    }
    inForest[start] = true;
    treeId[start] = start;
    emit(
      'START',
      `start ${start}`,
      `Node ${start} is outside every tree, so start a new tree there: mark it in the forest.`,
      { ...snap(), start, phase: 'start' },
    );
    for (;;) {
      let best = -1;
      const crossing = edges.filter(([u, v]) => inForest[u] !== inForest[v]).length;
      emit(
        'SCAN',
        `scan ${edges.length}`,
        `best = −1. Scan all ${edges.length} edges for the cheapest one with exactly one end in the forest ${nodesWhere((i) => inForest[i]!)}; ${crossing} edge${crossing === 1 ? ' crosses' : 's cross'} that cut.`,
        { ...snap(), start, best, phase: 'scan' },
      );
      for (let i = 0; i < edges.length; i++) {
        const edge = edges[i]!;
        checks += 1;
        if (inForest[edge[0]] === inForest[edge[1]]) continue;
        if (best === -1 || edge[2] < edges[best]![2]) {
          const previous = best;
          best = i;
          emit(
            'CUT_BEST',
            `best ${edgeText(edge)}`,
            previous === -1
              ? `${edgeText(edge)} crosses the cut and is the first crossing edge seen, so best = it.`
              : `${edgeText(edge)} crosses the cut and is cheaper than ${edgeText(edges[previous]!)}, so best = it.`,
            { ...snap(), start, cand: i, best, phase: 'scan' },
          );
        } else {
          emit(
            'CUT_WORSE',
            `keep ${edges[best]![2]}`,
            `${edgeText(edge)} crosses the cut but is not cheaper than ${edgeText(edges[best]!)}, so best stays.`,
            { ...snap(), start, cand: i, best, phase: 'scan' },
          );
        }
      }
      if (best === -1) {
        emit(
          'STUCK',
          'tree done',
          `No edge crosses the cut, so the tree grown from node ${start}, ${nodesWhere((i) => treeId[i] === start)}, is complete. Break out of the scan loop.`,
          { ...snap(), start, best, phase: 'stuck' },
        );
        break;
      }
      const picked = edges[best]!;
      const joining = inForest[picked[0]] ? picked[1] : picked[0];
      chosen[best] = true;
      treeId[joining] = start;
      inForest[picked[0]] = true;
      inForest[picked[1]] = true;
      emit(
        'PICK',
        `+${edgeText(picked)}`,
        `Choose ${edgeText(picked)}, the cheapest crossing edge after ${checks} edge checks so far. Node ${joining} joins the tree.`,
        { ...snap(), start, cand: best, best, phase: 'pick' },
      );
    }
  }

  const order = edges.map((_, i) => i).sort((a, b) => edges[a]![2] - edges[b]![2]);
  const count = chosen.filter(Boolean).length;
  emit(
    'REPORT',
    `${count} chosen`,
    `Report the ${count} chosen edge${count === 1 ? '' : 's'} the way Kruskal emits them: by weight, equal weights in input order.`,
    { ...snap(), phase: 'report' },
  );
  for (const i of order) {
    if (!chosen[i]) continue;
    const edge = edges[i]!;
    mst.push([edge[0], edge[1]]);
    total += edge[2];
    emit(
      'APPEND',
      `+${edge[2]} → ${total}`,
      `Append ${edgeText(edge)} to the result; total weight is now ${total}.`,
      {
        ...snap(),
        cand: i,
        phase: 'report',
      },
    );
  }

  const forest = mst.length < n - 1;
  emit(
    'DONE',
    forest ? `forest ${total}` : `MST ${total}`,
    forest
      ? `Return ${mst.length} edges, total ${total}: the graph is disconnected, so this is a minimum spanning forest. The scans cost ${checks} edge checks in all.`
      : `Return ${mst.length} edges connecting all ${n} nodes, total ${total}. The scans cost ${checks} edge checks in all.`,
    { ...snap(), phase: 'done' },
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<CutState>) {
  const s = frame.state;
  const n = s.inForest.length;
  const chosenEdges = s.edges.flatMap((e, i) =>
    s.chosen[i] ? [[e[0], e[1]] as [number, number]] : [],
  );
  const cand = s.cand !== null && s.phase === 'scan' ? s.edges[s.cand]! : null;
  const bestEdge = s.best >= 0 && s.phase === 'scan' ? s.edges[s.best]! : null;
  const isEnd = (node: number) => cand !== null && (cand[0] === node || cand[1] === node);
  const inside = s.inForest.filter(Boolean).length;
  const status =
    s.phase === 'done'
      ? `${s.mst.length === n - 1 ? 'MST' : 'forest'} = ${s.mst.length} edge${s.mst.length === 1 ? '' : 's'} · weight ${s.total}`
      : cand !== null
        ? `${edgeText(cand)} crosses · best ${bestEdge ? edgeText(bestEdge) : '—'}`
        : s.phase === 'scan'
          ? `scanning · ${inside} node${inside === 1 ? '' : 's'} in the forest`
          : s.phase === 'init'
            ? `${n} nodes outside · ${s.edges.length} edges`
            : `${inside}/${n} nodes in the forest`;
  const mstEdgeItems = (s.phase === 'report' || s.phase === 'done' ? s.mst : chosenEdges).map(
    (e) => ({
      label: `${e[0]}–${e[1]} (${s.w[e[0]]![e[1]]})`,
      tone: 'good' as const,
    }),
  );
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="in forest" v={`${inside}/${n}`} />
            <RailStat k="edge checks" v={s.checks} tone="accent" />
          </RailGroup>
          <RailStack label="tree edges" items={mstEdgeItems} />
          <RailResult
            label={s.phase === 'done' && s.mst.length < n - 1 ? 'forest weight' : 'weight'}
            value={s.phase === 'report' || s.phase === 'done' ? s.total : '…'}
            tone={s.phase === 'done' ? 'good' : 'accent'}
          />
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => (isEnd(node) ? 'team-1' : s.inForest[node] ? 'team-2' : 'team-0')}
        nodeBadge={(node) => ({
          text: s.inForest[node] ? 'in' : 'out',
          tone: isEnd(node) ? 'accent' : 'muted',
        })}
        highlightEdges={chosenEdges}
        edgeLabel={(a, b) => {
          const weight = s.w[a]?.[b];
          return weight !== undefined && weight >= 0 ? weight : undefined;
        }}
        height={264}
      />
      <div className={cn('font-mono', vizText.sm, s.phase === 'done' ? 'text-good' : 'text-ink')}>
        {status}
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        lit = chosen · bright = crossing edge under test · in/out = forest
      </div>
    </VizStage>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<CutState>) {
  return (
    <GraphInspector
      frame={frame}
      selectedNode={selectedNode}
      rows={(s) => (
        <>
          <InspectorRow
            k="in forest"
            v={`${s.inForest.filter(Boolean).length} / ${s.inForest.length}`}
          />
          <InspectorRow k="edge checks" v={s.checks} />
          <InspectorRow k="chosen" v={s.chosen.filter(Boolean).length} />
          <InspectorRow k="weight" v={s.total} />
        </>
      )}
    />
  );
}

export const manifestId = 'union-find';
export const approachId = 'prim-cut-scan';

export const simulator: AlternativeSimulator = {
  time: 'O(V·E + E log E)',
  space: 'O(V + E)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1]?.state as CutState | undefined;
    const tree = last ? last.mst.map(([u, v]) => `[${u},${v},${last.w[u]![v]}]`).join(' ') : '';
    const kind = last && last.mst.length < last.inForest.length - 1 ? 'forest' : 'MST';
    return { ok: true, label: `${kind} ${last?.total ?? 0}: ${tree}` };
  },
};
