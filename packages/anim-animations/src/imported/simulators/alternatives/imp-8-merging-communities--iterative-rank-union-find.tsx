import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { GraphBoard } from '@linear-anim/runtime';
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
import type { AlternativeSimulator } from '../types';

type Op = ['M', number, number] | ['Q', number];

interface MCInput {
  n: number;
  ops: Op[];
}

interface RankState {
  /** 1-indexed like the code: parent[p], rank[p], size[p] for person p (slot 0 unused). */
  parent: number[];
  rank: number[];
  size: number[];
  /** Merge edges drawn so far (0-indexed board nodes; person p is node p-1). */
  adj: number[][];
  pos: [number, number][];
  /** People named by the current operation (1-indexed). */
  pair: [number, number] | null;
  query: number | null;
  /** People whose parent pointer was just re-pointed to the root. */
  moved: number[];
  /** Roots on the current step (1-indexed). */
  roots: number[];
  compressions: number;
  components: number;
  printed: number[];
  done: boolean;
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

function record({ n, ops }: MCInput): Frame<RankState>[] {
  const pos = circleLayout(n);
  const parent = Array.from({ length: n + 1 }, (_, index) => index);
  const rank = new Array<number>(n + 1).fill(0);
  const size = new Array<number>(n + 1).fill(1);
  const adj: number[][] = Array.from({ length: n }, () => []);
  const printed: number[] = [];
  let components = n;
  let compressions = 0;
  let pair: [number, number] | null = null;
  let query: number | null = null;
  let moved: number[] = [];
  let roots: number[] = [];

  const { emit, frames } = createRecorder<RankState>(() => ({
    parent: parent.slice(),
    rank: rank.slice(),
    size: size.slice(),
    adj: adj.map((row) => row.slice()),
    pos,
    pair,
    query,
    moved: moved.slice(),
    roots: roots.slice(),
    compressions,
    components,
    printed: printed.slice(),
    done: false,
  }));

  emit(
    'INIT',
    `${n} singletons`,
    `Build the DSU for ${n} people: every person p gets parent[p] = p, size[p] = 1 and rank[p] = 0, so there are ${n} one-person communities. Rank is a height bound used to keep trees flat.`,
    {},
  );

  const find = (start: number): number => {
    let root = start;
    while (parent[root] !== root) root = parent[root]!;
    let x = start;
    const changed: number[] = [];
    const before: number[] = [];
    while (x !== root) {
      const up = parent[x]!;
      if (up !== root) {
        changed.push(x);
        before.push(up);
      }
      parent[x] = root;
      x = up;
    }
    if (changed.length > 0) {
      compressions += changed.length;
      moved = changed;
      roots = [root];
      emit(
        'COMPRESS',
        `compress → ${root}`,
        `Find(${start}) climbed to root ${root}, then a second loop re-points ${changed
          .map((node, index) => `${node} (was under ${before[index]})`)
          .join(', ')} straight at ${root}, so the next lookup is one hop.`,
        {},
      );
      moved = [];
    }
    return root;
  };

  for (const op of ops) {
    moved = [];
    roots = [];
    if (op[0] === 'M') {
      const [, a, b] = op;
      pair = [a, b];
      query = null;
      adj[a - 1]!.push(b - 1);
      adj[b - 1]!.push(a - 1);
      let left = find(a);
      let right = find(b);
      roots = [left, right];
      emit(
        'ROOTS',
        `Find ${a}→${left}, ${b}→${right}`,
        left === right
          ? `M ${a} ${b}: Find(${a}) and Find(${b}) both reach root ${left}.`
          : `M ${a} ${b}: Find(${a}) reaches root ${left} (rank ${rank[left]}) and Find(${b}) reaches root ${right} (rank ${rank[right]}).`,
        {},
      );
      if (left === right) {
        emit(
          'SAME',
          `same root ${left}`,
          `${a} and ${b} already share root ${left}, so Union returns without changing anything. Still ${components} ${plural(components, 'community', 'communities')}.`,
          {},
        );
        continue;
      }
      let why: string;
      if (rank[left]! < rank[right]!) {
        why = `rank ${rank[left]} < ${rank[right]}, so swap and hang ${left} under ${right}`;
        [left, right] = [right, left];
      } else {
        why = `rank ${rank[left]} ≥ ${rank[right]}, so hang ${right} under ${left}`;
      }
      parent[right] = left;
      size[left]! += size[right]!;
      components -= 1;
      roots = [left];
      emit(
        'LINK',
        `parent[${right}] = ${left}`,
        `${why}. size[${left}] grows to ${size[left]}, and ${components} ${plural(components, 'community remains', 'communities remain')}.`,
        {},
      );
      if (rank[left] === rank[right]) {
        rank[left]! += 1;
        emit(
          'RANK',
          `rank[${left}] = ${rank[left]}`,
          `Both trees had rank ${rank[left]! - 1}, so the merged tree may be one level taller: rank[${left}] becomes ${rank[left]}.`,
          {},
        );
      }
    } else {
      const [, member] = op;
      pair = null;
      query = member;
      const root = find(member);
      const answer = size[root]!;
      printed.push(answer);
      roots = [root];
      emit(
        'QUERY',
        `Q ${member} → ${answer}`,
        `Q ${member}: Find(${member}) = ${root} and size[${root}] = ${answer}, so print ${answer}.`,
        {},
      );
    }
  }

  pair = null;
  query = null;
  roots = [];
  const note = printed.length ? `prints ${printed.join(', ')}` : `${components} communities`;
  emit(
    'DONE',
    note,
    printed.length
      ? `All ${ops.length} operations done: the Q lines printed ${printed.join(', ')}, one per line. ${compressions} ${plural(compressions, 'pointer was', 'pointers were')} re-pointed by path compression.`
      : `All ${ops.length} operations done with no Q line, so nothing is printed; ${components} ${plural(components, 'community remains', 'communities remain')}.`,
    { done: true },
    'good',
  );
  return frames;
}

function rootOf(parent: readonly number[], person: number): number {
  let root = person;
  while (parent[root] !== root) root = parent[root]!;
  return root;
}

function View({ frame }: PluginViewProps<RankState>) {
  const s = frame.state;
  const moved = new Set(s.moved);
  const rail = (
    <>
      <RailGroup label="status">
        <RailStat k="communities" v={s.components} tone="accent" />
        {s.pair && <RailStat k="merging" v={`${s.pair[0]} ↔ ${s.pair[1]}`} />}
        {s.query !== null && <RailStat k="querying" v={s.query} />}
      </RailGroup>
      <RailGroup label="trees">
        <RailStat k="max rank" v={Math.max(...s.rank.slice(1))} />
        <RailStat k="compressed" v={s.compressions} />
      </RailGroup>
      {s.printed.length > 0 && (
        <RailResult
          label="last Q"
          value={s.printed[s.printed.length - 1]!}
          tone={s.done ? 'good' : 'accent'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${rootOf(s.parent, node + 1) % 3}`}
        nodeBadge={(node) => {
          const person = node + 1;
          const root = rootOf(s.parent, person);
          if (moved.has(person)) return { text: `↑${s.parent[person]}`, tone: 'warn' };
          const sz = s.size[root]!;
          return sz > 1 ? { text: `sz:${sz}`, tone: 'accent' } : null;
        }}
        nodeSubtitle={(node) => {
          const person = node + 1;
          return s.parent[person] === person
            ? `rank ${s.rank[person]}`
            : `parent ${s.parent[person]}`;
        }}
        label={(node) => String(node + 1)}
        activeNode={s.pair ? s.pair[0] - 1 : s.query !== null ? s.query - 1 : null}
        inspectNode={s.pair ? s.pair[1] - 1 : null}
        highlightEdge={s.pair ? [s.pair[0] - 1, s.pair[1] - 1] : null}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<RankState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="people" v={s.parent.length - 1} />
      <VizStatRow k="communities" v={s.components} />
      <VizStatRow k="roots" v={s.roots.join(', ') || '—'} />
      <VizStatRow k="parent[1..n]" v={s.parent.slice(1).join(' ')} />
      <VizStatRow k="rank[1..n]" v={s.rank.slice(1).join(' ')} />
      <VizStatRow k="printed" v={s.printed.join(', ') || '—'} />
    </VizInspector>
  );
}

export const manifestId = 'imp-8-merging-communities';
export const approachId = 'iterative-rank-union-find';

export const simulator: AlternativeSimulator = {
  time: 'O(Q·α(N))',
  space: 'O(N + Q)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const last = frames[frames.length - 1];
    return { ok: true, label: last?.move.note ?? '' };
  },
};
