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
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

/** "M a b" merges the communities of a and b; "Q a" reports a's community size. People are 1-indexed in the op list. */
type Op = ['M', number, number] | ['Q', number];

interface MCInput {
  /** Number of people (1..n). */
  n: number;
  ops: Op[];
}

interface MCState {
  /** parent[i] for 0-indexed nodes 0..n-1 (person p is node p-1). */
  parent: number[];
  size: number[];
  /** Union edges drawn so far (0-indexed). */
  adj: number[][];
  pos: [number, number][];
  /** Highlighted union pair (0-indexed) or null. */
  pair: [number, number] | null;
  /** Node being queried (0-indexed) or null. */
  query: number | null;
  /** Latest query answer (community size) or null. */
  answer: number | null;
  components: number;
  done: boolean;
}

function record({ n, ops }: MCInput): Frame<MCState>[] {
  // Layout is presentation only, so it is derived here rather than carried in the input.
  const pos = circleLayout(n);
  const parent = Array.from({ length: n }, (_, i) => i);
  const size = new Array<number>(n).fill(1);
  const adj: number[][] = Array.from({ length: n }, () => []);
  let components = n;
  let answer: number | null = null;
  const printed: number[] = [];

  const find = (x: number): number => {
    while (parent[x] !== x) {
      parent[x]! = parent[parent[x]!]!;
      x = parent[x]!;
    }
    return x;
  };

  const { emit, frames } = createRecorder<MCState>(() => ({
    parent: parent.slice(),
    size: size.slice(),
    adj: adj.map((row) => row.slice()),
    pos,
    pair: null,
    query: null,
    answer,
    components,
    done: false,
  }));

  emit(
    'INIT',
    `${n} singletons`,
    `Build the DSU: each of the ${n} people is their own root with size 1, so there are ${n} communities. Then replay the operations: "M a b" merges two communities; "Q a" prints the size of a's community.`,
    { pair: null, query: null },
  );

  for (const op of ops) {
    if (op[0] === 'M') {
      const a = op[1] - 1;
      const b = op[2] - 1;
      // Draw the merge edge regardless (it reflects the relationship asserted).
      adj[a]!.push(b);
      adj[b]!.push(a);
      const ra = find(a);
      const rb = find(b);
      if (ra === rb) {
        emit(
          'MERGE',
          `M ${op[1]} ${op[2]}`,
          `Operation M ${op[1]} ${op[2]}: people ${op[1]} and ${op[2]} are already in the same community (root ${ra + 1}), so nothing merges. Component count stays ${components}.`,
          { pair: [a, b], query: null },
        );
      } else {
        // Union by size: attach the smaller tree under the larger root.
        let big = ra;
        let small = rb;
        if (size[big]! < size[small]!) {
          big = rb;
          small = ra;
        }
        parent[small] = big;
        size[big]! += size[small]!;
        components -= 1;
        emit(
          'MERGE',
          `M ${op[1]} ${op[2]}`,
          `Operation M ${op[1]} ${op[2]}: union the communities of ${op[1]} and ${op[2]} under root ${big + 1}; the merged community now holds ${size[big]} people and the component count drops to ${components}.`,
          { pair: [a, b], query: null },
        );
      }
    } else {
      const a = op[1] - 1;
      const r = find(a);
      answer! = size[r]!;
      printed.push(answer);
      emit(
        'QUERY',
        `Q ${op[1]} → ${answer}`,
        `Operation Q ${op[1]}: person ${op[1]} sits in the community rooted at ${r + 1}, which contains ${answer} ${answer === 1 ? 'person' : 'people'}. Report ${answer}.`,
        { pair: null, query: a },
      );
    }
  }

  const finalNote = printed.length ? `prints ${printed.join(', ')}` : `${components} communities`;
  const finalCaption = printed.length
    ? `All operations replayed. The ${printed.length} Q ${printed.length === 1 ? 'line printed' : 'lines printed'} ${printed.join(', ')}, one per line; ${components} ${components === 1 ? 'community remains' : 'communities remain'} overall.`
    : `All operations replayed with no Q line, so nothing is printed; ${components} ${components === 1 ? 'community remains' : 'communities remain'}.`;
  emit('DONE', finalNote, finalCaption, { pair: null, query: null, done: true }, 'good');

  return frames;
}

function colorOf(parent: number[], node: number): number {
  let r = node;
  while (parent[r] !== r) r = parent[r]!;
  return r % 3;
}

function View({ frame }: PluginViewProps<MCState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailGroup label="status">
        <RailStat k="communities" v={s.components} tone="accent" />
        {s.pair && <RailStat k="merging" v={`${s.pair[0] + 1} ↔ ${s.pair[1] + 1}`} />}
        {s.query !== null && <RailStat k="querying" v={s.query + 1} />}
      </RailGroup>
      {s.answer !== null && (
        <RailResult label="last Q" value={s.answer} tone={s.done ? 'good' : 'accent'} />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${colorOf(s.parent, node)}`}
        nodeBadge={(node) => {
          const root = colorOf(s.parent, node);
          const sz = s.size[root];
          return sz !== undefined && sz > 1 ? { text: `sz:${sz}`, tone: 'accent' } : null;
        }}
        label={(node) => String(node + 1)}
        activeNode={s.pair ? s.pair[0] : s.query}
        inspectNode={s.pair ? s.pair[1] : null}
        highlightEdge={s.pair}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<MCState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="people" v={s.parent.length} />
      <VizStatRow k="communities" v={s.components} />
      <VizStatRow k="merging" v={s.pair ? `${s.pair[0] + 1} ↔ ${s.pair[1] + 1}` : '—'} />
      <VizStatRow k="querying" v={s.query !== null ? s.query + 1 : '—'} />
      <VizStatRow k="last Q answer" v={s.answer ?? '—'} />
    </VizInspector>
  );
}

const M1: MCInput = {
  n: 6,
  ops: [
    ['M', 1, 2],
    ['M', 3, 4],
    ['Q', 1],
    ['M', 2, 4],
    ['Q', 3],
    ['M', 5, 6],
    ['Q', 5],
    ['M', 4, 5],
    ['Q', 1],
  ],
};

const M2: MCInput = {
  n: 7,
  ops: [
    ['M', 1, 2],
    ['M', 2, 3],
    ['Q', 3],
    ['M', 5, 6],
    ['M', 6, 7],
    ['Q', 7],
    ['M', 3, 7],
    ['Q', 1],
    ['M', 4, 4],
    ['Q', 4],
  ],
};

export const manifestId = 'imp-8-merging-communities';
export const title = 'Merging Communities';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'm6', label: '6 people', value: M1 },
    { id: 'm7', label: '7 people', value: M2 },
  ] satisfies SampleInput<MCInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1];
    return { ok: true, label: last?.move.note ?? '' };
  },
};
