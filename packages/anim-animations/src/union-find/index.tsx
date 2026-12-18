import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
import { wireTeachingStack } from '@linear-anim/runtime';
import { goodCases, badCases } from './cases';
import { quiz, codePieces, goSolution } from './practice';
import { VizStage, RailGroup, RailStat, RailStack, RailResult } from '@linear-anim/runtime';
import { GraphInspector, GraphStatRow as InspectorRow } from '@linear-anim/runtime';
import { cn, vizText } from '@linear-anim/runtime';

export interface UFInput {
  n: number;
  /** [u, v, w] undirected weighted edges. */
  edges: [number, number, number][];
  pos: [number, number][];
}

type Status = 'init' | 'consider' | 'accept' | 'reject' | 'done';

export interface UFState {
  adj: number[][];
  pos: [number, number][];
  w: number[][];
  parent: number[];
  currentEdge: [number, number] | null;
  /** find() of the current edge's endpoints, taken before any union. */
  roots: [number, number] | null;
  mst: [number, number][];
  sortedEdges: [number, number, number][];
  edgeIdx: number;
  status: Status;
  mstWeight: number;
}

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

function record(rawInput: UFInput): Frame<UFState>[] {
  const { n, edges, pos } = normalizeUFGraph(rawInput);
  const adj: number[][] = Array.from({ length: n }, () => []);
  const w: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  for (const [u, v, ww] of edges) {
    adj[u]!.push(v);
    adj[v]!.push(u);
    w[u]![v] = ww;
    w[v]![u] = ww;
  }

  const sortedEdges = edges.slice().sort((a, b) => a[2] - b[2]);

  const parent = Array.from({ length: n }, (_, i) => i);
  const rank = new Array<number>(n).fill(0);

  const find = (x: number): number => {
    while (parent[x]! !== x) {
      parent[x] = parent[parent[x]!]!;
      x = parent[x]!;
    }
    return x;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return;
    if (rank[ra]! < rank[rb]!) parent[ra] = rb;
    else if (rank[ra]! > rank[rb]!) parent[rb] = ra;
    else {
      parent[rb] = ra;
      rank[ra]!++;
    }
  };

  const mst: [number, number][] = [];
  let mstWeight = 0;
  let roots: [number, number] | null = null;
  const frames: Frame<UFState>[] = [];

  const emit = (
    type: string,
    note: string,
    caption: string,
    currentEdge: [number, number] | null,
    edgeIdx: number,
    status: Status,
    tone?: 'good' | 'bad',
  ) =>
    frames.push({
      move: { type, note, caption, ...(tone !== undefined ? { tone } : {}) },
      state: {
        adj,
        pos,
        w,
        parent: parent.slice(),
        currentEdge,
        roots,
        mst: mst.map((e) => [e[0], e[1]] as [number, number]),
        sortedEdges,
        edgeIdx,
        status,
        mstWeight,
      },
    });

  emit(
    'INIT',
    `${n} sets`,
    `Kruskal's MST. Each node starts as its own disjoint set; sort all ${edges.length} edges by weight ascending (equal weights keep input order) and consider them cheapest-first.`,
    null,
    -1,
    'init',
  );

  let consideredCount = 0;
  for (let i = 0; i < sortedEdges.length && mst.length < n - 1; i++) {
    consideredCount = i + 1;
    const [u, v, ww] = sortedEdges[i]!;
    const ru = find(u);
    const rv = find(v);
    roots = [ru, rv];
    emit(
      'CONSIDER',
      `(${u},${v}) w=${ww}`,
      `Consider the next-cheapest edge (${u},${v}) with weight ${ww}. Check whether its endpoints are already in the same set: find(${u}) = ${ru}, find(${v}) = ${rv}.`,
      [u, v],
      i,
      'consider',
    );
    if (ru !== rv) {
      union(u, v);
      mst.push([u, v]);
      mstWeight += ww;
      emit(
        'ACCEPT',
        `+${ww} → ${mstWeight}`,
        `Roots differ (${ru} vs ${rv}) — no cycle. Union the sets and add edge (${u},${v}) to the MST; total weight is now ${mstWeight}.`,
        [u, v],
        i,
        'accept',
      );
    } else {
      emit(
        'REJECT',
        `cycle (${u},${v})`,
        `Both endpoints already share root ${ru}. Adding (${u},${v}) would close a cycle, so skip it.`,
        [u, v],
        i,
        'reject',
      );
    }
  }

  roots = null;
  emit(
    'DONE',
    mst.length === n - 1 ? `MST ${mstWeight}` : `forest ${mstWeight}`,
    mst.length === n - 1
      ? `Spanning tree complete: ${mst.length} = n − 1 edges connect all ${n} nodes at minimum total weight ${mstWeight}.${
          sortedEdges.length > consideredCount
            ? sortedEdges.length - consideredCount === 1
              ? ' The last edge is never examined.'
              : ` The other ${sortedEdges.length - consideredCount} edges are never examined.`
            : ''
        }`
      : `Every edge considered, but only ${mst.length} of the ${n - 1} edges a tree needs could be accepted: the graph is disconnected, so the result is a minimum spanning forest of total weight ${mstWeight}.`,
    null,
    sortedEdges.length,
    'done',
    'good',
  );

  return frames;
}

function View({ frame }: PluginViewProps<UFState>) {
  const s = frame.state;
  const n = s.parent.length;
  let sets = 0;
  for (let i = 0; i < n; i++) if (s.parent[i] === i) sets++;
  const considered = s.edgeIdx >= 0 ? Math.min(s.edgeIdx + 1, s.sortedEdges.length) : 0;
  const mstEdgeItems = s.mst.map((e) => ({
    label: `${e[0]}–${e[1]} (${s.w[e[0]]![e[1]]})`,
    tone: 'good' as const,
  }));
  // Accepted edges stay lit for the rest of the run. The edge under test lights
  // once it joins them; until then its endpoints carry the state, and a
  // rejected edge is drawn on its own in the clash colour.
  const ends = s.currentEdge;
  const isEnd = (node: number) => ends !== null && (ends[0] === node || ends[1] === node);
  const weightOf = (e: [number, number]) => s.w[e[0]]![e[1]]!;
  // parent[] is a snapshot; follow it up (without compressing) to the set's real root.
  const rootOf = (node: number) => {
    let x = node;
    while (s.parent[x] !== x) x = s.parent[x]!;
    return x;
  };
  const status =
    ends !== null && s.roots !== null
      ? `w=${weightOf(ends)} · find(${ends[0]})=${s.roots[0]} · find(${ends[1]})=${s.roots[1]}${
          s.status === 'accept' ? ' → union' : s.status === 'reject' ? ' → cycle' : ''
        }`
      : s.status === 'done'
        ? `${s.mst.length === n - 1 ? 'MST' : 'forest'} = ${s.mst.length} edge${
            s.mst.length === 1 ? '' : 's'
          } · weight ${s.mstWeight}`
        : `${sets} sets · ${s.sortedEdges.length} edges, cheapest first`;
  return (
    <VizStage
      rail={
        <>
          <RailGroup label="scan">
            <RailStat k="considered" v={`${considered}/${s.sortedEdges.length}`} />
            <RailStat k="sets" v={sets} />
          </RailGroup>
          <RailStack label="MST edges" items={mstEdgeItems} />
          <RailResult
            label={s.status === 'done' && s.mst.length < n - 1 ? 'forest weight' : 'MST weight'}
            value={s.mstWeight}
            tone={s.status === 'done' ? 'good' : 'accent'}
          />
        </>
      }
    >
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => (isEnd(node) ? 'team-1' : 'team-0')}
        nodeBadge={(node) => ({
          text: `root:${rootOf(node)}`,
          tone: isEnd(node) ? 'accent' : 'muted',
        })}
        highlightEdges={s.mst}
        clashEdge={s.status === 'reject' ? ends : null}
        edgeLabel={(a, b) => {
          const weight = s.w[a]?.[b];
          return weight !== undefined && weight >= 0 ? weight : undefined;
        }}
        height={264}
      />
      <div className={cn('font-mono', vizText.sm, s.status === 'done' ? 'text-good' : 'text-ink')}>
        {status}
      </div>
      <div className={cn(vizText.sm, 'text-ink3')}>
        lit = MST · bright = under test · red edge = closes a cycle
      </div>
    </VizStage>
  );
}

function Inspector({ frame, selectedNode }: InspectorProps<UFState>) {
  return (
    <GraphInspector
      frame={frame}
      selectedNode={selectedNode}
      rows={(s) => {
        const n = s.parent.length;
        let sets = 0;
        for (let i = 0; i < n; i++) if (s.parent[i] === i) sets++;
        const considered = s.edgeIdx >= 0 ? Math.min(s.edgeIdx + 1, s.sortedEdges.length) : 0;
        return (
          <>
            <InspectorRow k="edges considered" v={`${considered} / ${s.sortedEdges.length}`} />
            <InspectorRow k="MST size" v={`${s.mst.length} / ${n - 1}`} />
            <InspectorRow k="MST weight" v={s.mstWeight} />
            <InspectorRow k="disjoint sets" v={sets} />
          </>
        );
      }}
    />
  );
}

const inputs: SampleInput<UFInput>[] = [
  {
    id: 'pentagon',
    label: '5-node weighted graph',
    value: {
      n: 5,
      edges: [
        [0, 1, 2],
        [0, 3, 6],
        [1, 2, 3],
        [1, 3, 8],
        [1, 4, 5],
        [2, 4, 7],
        [3, 4, 9],
      ],
      pos: [
        [160, 40],
        [60, 120],
        [110, 220],
        [260, 120],
        [210, 220],
      ],
    },
  },
  {
    id: 'hex',
    label: '6-node weighted graph',
    value: {
      n: 6,
      edges: [
        [0, 1, 4],
        [0, 2, 3],
        [1, 2, 1],
        [1, 3, 2],
        [2, 3, 4],
        [3, 4, 2],
        [4, 5, 6],
        [2, 5, 5],
      ],
      pos: [
        [60, 60],
        [180, 40],
        [120, 140],
        [240, 140],
        [180, 230],
        [60, 200],
      ],
    },
  },
  {
    id: 'forest',
    label: 'two components · spanning forest',
    hint: 'Expected [[3,4,1], [1,2,2], [0,2,3]] with total 6. Nodes 3–4 never connect to 0–1–2, so only 3 of the n − 1 = 4 tree edges exist: the answer is a minimum spanning forest, and (0,1,4) is skipped because 0 and 1 already share a root. Growing a single tree from node 0 misses the 3–4 edge.',
    value: {
      n: 5,
      edges: [
        [3, 4, 1],
        [0, 1, 4],
        [1, 2, 2],
        [0, 2, 3],
      ],
      pos: [
        [60, 60],
        [180, 40],
        [120, 170],
        [250, 130],
        [250, 230],
      ],
    },
  },
];

const verdict = (frames: Frame<UFState>[]) => {
  const last = frames[frames.length - 1]?.state;
  const tree = last ? last.mst.map(([u, v]) => `[${u},${v},${last.w[u]![v]}]`).join(' ') : '';
  const kind = last && last.mst.length < last.parent.length - 1 ? 'forest' : 'MST';
  return { ok: true, label: `${kind} ${last?.mstWeight ?? 0}: ${tree}` };
};

const casesIntro =
  'Kruskal sorts edges by weight and walks them cheapest-first. An edge is accepted only when find() shows its endpoints sit in different sets; if they already share a root, adding it would close a cycle, so it is skipped. After n-1 accepts every node shares one root.';

const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  simulateSide: true,
  practice: {
    quiz,
    codePieces,
    cases: {
      good: goodCases,
      bad: badCases,
      intro: casesIntro,
      goodLabel: 'worked MSTs — every node connected',
      badLabel: 'cycle edges the disjoint-set rejects',
    },
    simulateQuestion: 'Which move comes next?',
  },
});

export const unionFindPlugin = definePlugin<UFInput, UFState>({
  meta: {
    id: 'union-find',
    title: "Union-Find and Kruskal's MST",
    difficulty: 'Medium',
    tags: ['graph', 'union-find', 'mst', 'greedy'],
    summary:
      "Kruskal's MST driven by a disjoint-set: sort edges by weight, union endpoints in different sets (add to tree), skip same-set edges (cycle).",
    timeComplexity: 'O(E log E)',
    spaceComplexity: 'O(V)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
  editable: [{ key: 'n', label: 'Nodes (n)', type: 'number', min: 2, max: 12 }],
});
