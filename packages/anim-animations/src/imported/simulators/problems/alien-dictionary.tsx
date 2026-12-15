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
  RailStack,
  VizStatRow,
  VizInspector,
  VizEmpty,
} from '@linear-anim/runtime';
import { circleLayout } from '@linear-anim/runtime';

interface ADInput {
  words: string[];
}

interface ADState {
  adj: number[][];
  pos: [number, number][];
  labels: string[]; // the distinct letters, indexed
  color: number[]; // 0 untouched, 2 in-queue (indeg 0), 1 placed in order
  active: number | null;
  queue: number[];
  indeg: number[];
  order: number[];
  answer: string;
  done: boolean;
}

function record({ words }: ADInput): Frame<ADState>[] {
  // Distinct letters in first-seen order, mapped to node indices.
  const labels: string[] = [];
  const idx = new Map<string, number>();
  for (const w of words) {
    for (const ch of w) {
      if (!idx.has(ch)) {
        idx.set(ch, labels.length);
        labels.push(ch);
      }
    }
  }
  const n = labels.length;
  const pos = circleLayout(n);
  const adj: number[][] = Array.from({ length: n }, () => []);
  const indeg = new Array<number>(n).fill(0);
  const edges: [string, string][] = [];
  // A word listed before its own proper prefix (abc, then ab) fits no alphabet.
  let prefixClash: [string, string] | null = null;

  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i]!;
    const b = words[i + 1]!;
    if (a.length > b.length && a.startsWith(b)) {
      prefixClash = [a, b];
      break;
    }
    const m = Math.min(a.length, b.length);
    for (let j = 0; j < m; j++) {
      if (a[j] !== b[j]) {
        const u = idx.get(a[j]!) as number;
        const v = idx.get(b[j]!) as number;
        if (!adj[u]!.includes(v)) {
          adj[u]!.push(v);
          indeg[v]!++;
          edges.push([a[j]!, b[j]!]);
        }
        break;
      }
    }
  }

  const color = new Array<number>(n).fill(0);
  const queue: number[] = [];
  const order: number[] = [];
  let answer = '';

  const { emit, frames } = createRecorder<ADState>(() => ({
    adj: adj,
    pos: pos,
    labels: labels,
    color: color.slice(),
    queue: queue.slice(),
    indeg: indeg.slice(),
    order: order.slice(),
    answer: answer,
    active: null,
    done: false,
  }));

  if (prefixClash) {
    const [longer, prefix] = prefixClash;
    emit(
      'INIT',
      'compare pairs',
      'Compare each pair of adjacent words in the sorted dictionary; the first position where they differ gives a precedence edge (earlier letter → later letter).',
      { active: null },
    );
    emit(
      'DONE',
      'prefix clash',
      `"${longer}" is listed before "${prefix}", but "${prefix}" is a proper prefix of it and never differs — no letter order sorts a longer word ahead of its own prefix, so the answer is "".`,
      { active: null, done: true },
      'bad',
    );
    return frames;
  }

  emit(
    'INIT',
    'build graph',
    `Compare each adjacent pair of words: the first letters that differ give an edge, earlier → later (${edges.length ? edges.map(([u, v]) => `${u}→${v}`).join(', ') : 'none here'}). Kahn's BFS over that graph spells out the alphabet.`,
    { active: null },
  );

  for (let i = 0; i < n; i++) {
    if (indeg[i] === 0) {
      color[i] = 2;
      queue.push(i);
    }
  }
  emit(
    'SEED',
    `queue [${queue.map((i) => labels[i]).join(', ')}]`,
    queue.length > 0
      ? `Queue every letter with in-degree 0 (no letter must come before it): [${queue.map((i) => labels[i]).join(', ')}].`
      : 'No letter has in-degree 0 — every letter must come after another one, so the queue starts empty.',
    { active: null },
  );

  while (queue.length > 0) {
    const v = queue.shift() as number;
    color[v] = 1;
    order.push(v);
    answer = order.map((i) => labels[i]).join('');
    emit(
      'PLACE',
      `place ${labels[v]}`,
      `Dequeue "${labels[v]}" and append it to the order — alien order so far is "${answer}".`,
      { active: v },
    );

    for (const nb of adj[v]!) {
      indeg[nb]!--;
      if (indeg[nb] === 0) {
        color[nb] = 2;
        queue.push(nb);
        emit(
          'RELAX',
          `${labels[nb]} ready`,
          `Removing "${labels[v]}" drops "${labels[nb]}" to in-degree 0, so all its predecessors are placed — enqueue it.`,
          { active: v },
        );
      }
    }
  }

  if (order.length === n) {
    emit(
      'DONE',
      `order "${answer}"`,
      `Every letter placed — the alien alphabet order is "${answer}".`,
      { active: null, done: true },
      'good',
    );
  } else {
    answer = '';
    emit(
      'DONE',
      'cycle',
      `Only ${order.length} of ${n} letters could be placed — a cycle makes the order invalid, so the answer is "".`,
      { active: null, done: true },
      'bad',
    );
  }
  return frames;
}

function View({ frame }: PluginViewProps<ADState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailStack
        label="queue"
        topLabel="front"
        highlightEnd="bottom"
        items={s.queue.map((n) => s.labels[n] ?? '')}
      />
      <RailStack label="order" items={s.order.map((n) => s.labels[n] ?? '')} />
      <RailGroup label="active">
        <RailStat k="cur" v={s.active !== null ? s.labels[s.active] : '—'} tone="accent" />
      </RailGroup>
      {s.done && (
        <RailResult
          label="answer"
          value={s.answer ? `"${s.answer}"` : '""'}
          tone={s.answer ? 'good' : 'bad'}
        />
      )}
    </>
  );
  return (
    <VizStage rail={rail}>
      <GraphBoard
        adj={s.adj}
        pos={s.pos}
        nodeClass={(node) => `team-${s.color[node]}`}
        nodeBadge={(node) => {
          if (s.color[node] === 1) return { text: '✓', tone: 'good' };
          const deg = s.indeg[node];
          if (deg === undefined) return null;
          return { text: `in:${deg}`, tone: deg === 0 ? 'good' : 'warn' };
        }}
        label={(n) => s.labels[n]!}
        activeNode={s.active}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<ADState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active !== null ? s.labels[s.active] : '—'} />
      <VizStatRow
        k="queue"
        v={s.queue.length ? `[${s.queue.map((n) => s.labels[n]).join(', ')}]` : '∅'}
      />
      <VizStatRow k="order" v={s.answer ? `"${s.answer}"` : '—'} />
      <VizStatRow k="placed" v={`${s.order.length} / ${s.labels.length}`} />
    </VizInspector>
  );
}

const WERTF: ADInput = { words: ['wrt', 'wrf', 'er', 'ett', 'rftt'] };
const PREFIX_TRAP: ADInput = { words: ['abc', 'ab'] };
const CYCLE: ADInput = { words: ['z', 'x', 'z'] };

export const manifestId = 'imp-2-alien-dictionary';
export const title = 'Alien Dictionary';

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'wertf', label: 'wrt, wrf, er, ett, rftt', value: WERTF },
    {
      id: 'prefix-trap',
      label: 'abc, ab',
      value: PREFIX_TRAP,
      hint: 'Returns "" — ab is a proper prefix of abc yet is listed after it, and no letter order sorts a longer word ahead of its own prefix.',
    },
    {
      id: 'cycle',
      label: 'z, x, z',
      value: CYCLE,
      hint: 'Returns "" — the pair z, x puts z before x and the pair x, z puts x before z, a cycle no alphabet can satisfy.',
    },
  ] satisfies SampleInput<ADInput>[],
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ADState | undefined;
    return { ok: true, label: s ? `"${s.answer}"` : 'invalid' };
  },
};
