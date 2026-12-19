import { type Frame, type InspectorProps, type PluginViewProps } from '@linear-anim/runtime';
import { createRecorder } from '@linear-anim/runtime';
import { GraphBoard, circleLayout } from '@linear-anim/runtime';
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

interface ADInput {
  words: string[];
}

interface DfsState {
  adj: number[][];
  pos: [number, number][];
  labels: string[];
  /** 0 unvisited, 1 on the DFS path, 2 finished. */
  state: number[];
  /** Open visit() calls, outermost first. */
  path: number[];
  /** Post-order: a letter is appended once everything after it is finished. */
  order: number[];
  active: number | null;
  edge: [number, number] | null;
  clash: [number, number] | null;
  answer: string | null;
}

function record({ words }: ADInput): Frame<DfsState>[] {
  // Same node indices as the primary (first-seen letter order), so both boards line up.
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
  const state = new Array<number>(n).fill(0);
  const path: number[] = [];
  const order: number[] = [];
  let active: number | null = null;
  let edge: [number, number] | null = null;
  let clash: [number, number] | null = null;
  let answer: string | null = null;

  const { emit, frames } = createRecorder<DfsState>(() => ({
    adj: adj.map((row) => row.slice()),
    pos,
    labels,
    state: state.slice(),
    path: path.slice(),
    order: order.slice(),
    active,
    edge,
    clash,
    answer,
  }));

  const letters = [...labels].sort();
  emit(
    'INIT',
    `${n} letters`,
    `Register every letter that appears (${letters.join(', ')}) as a node with an empty edge set. Then each adjacent word pair adds at most one edge, and a DFS post-order gives the alphabet.`,
  );

  for (let i = 0; i + 1 < words.length; i++) {
    const first = words[i]!;
    const second = words[i + 1]!;
    if (first.length > second.length && first.startsWith(second)) {
      answer = '';
      emit(
        'DONE',
        'prefix clash',
        `"${first}" comes before "${second}", yet "${second}" is a proper prefix of it — no letter order sorts a word ahead of its own prefix, so return "".`,
        {},
        'bad',
      );
      return frames;
    }
    for (let c = 0; c < first.length && c < second.length; c++) {
      if (first[c] !== second[c]) {
        const u = idx.get(first[c]!)!;
        const v = idx.get(second[c]!)!;
        const fresh = !adj[u]!.includes(v);
        if (fresh) adj[u]!.push(v);
        edge = [u, v];
        emit(
          'EDGE',
          `${first[c]} → ${second[c]}`,
          `"${first}" vs "${second}": they first differ at position ${c}, so ${first[c]} comes before ${second[c]} — add edge ${first[c]} → ${second[c]}${fresh ? '' : ' (already there)'}.`,
        );
        break;
      }
    }
  }
  edge = null;

  const sorted = (list: number[]) =>
    list.slice().sort((a, b) => labels[a]!.localeCompare(labels[b]!));

  const visit = (u: number, from: number | null): boolean => {
    active = u;
    edge = from === null ? null : [from, u];
    if (state[u] === 1) {
      clash = from === null ? null : [from, u];
      emit(
        'CYCLE',
        `${labels[u]} is still open`,
        `${labels[u]} is still on the DFS path (state 1), so ${from === null ? labels[u] : `edge ${labels[from]} → ${labels[u]}`} closes a cycle. visit returns false, and every open call returns false with it.`,
        {},
        'bad',
      );
      return false;
    }
    if (state[u] === 2) {
      emit(
        'SEEN',
        `${labels[u]} finished`,
        from === null
          ? `${labels[u]} is already finished (state 2) — it sits in the post-order, so visit(${labels[u]}) returns true at once.`
          : `${labels[from]} → ${labels[u]}: ${labels[u]} is already finished (state 2), so it is safely placed after ${labels[from]}. Return true.`,
      );
      return true;
    }
    state[u] = 1;
    path.push(u);
    const next = sorted(adj[u]!);
    emit(
      'ENTER',
      `visit ${labels[u]}`,
      `Mark ${labels[u]} open (state 1) and walk its edges${next.length ? ` to ${next.map((v) => labels[v]).join(', ')}` : ' — it has none'}. Path: ${path.map((v) => labels[v]).join(' → ')}.`,
    );
    for (const v of next) {
      if (!visit(v, u)) return false;
      active = u;
      edge = null;
    }
    state[u] = 2;
    path.pop();
    order.push(u);
    active = u;
    edge = null;
    emit(
      'FINISH',
      `post-order ${order.map((v) => labels[v]).join('')}`,
      `Every letter after ${labels[u]} is finished, so mark ${labels[u]} done (state 2) and append it: post-order is now "${order.map((v) => labels[v]).join('')}".`,
      {},
    );
    return true;
  };

  for (const u of sorted(labels.map((_, i) => i))) {
    if (!visit(u, null)) {
      active = null;
      answer = '';
      emit(
        'DONE',
        'cycle',
        `visit(${labels[u]}) failed because of a cycle — no alphabet can satisfy every edge, so return "".`,
        {},
        'bad',
      );
      return frames;
    }
  }

  const post = order.map((v) => labels[v]).join('');
  order.reverse();
  answer = order.map((v) => labels[v]).join('');
  active = null;
  emit(
    'REVERSE',
    `reverse → ${answer}`,
    `Post-order "${post}" lists each letter after all the letters it must precede. Reverse it so every edge points forward: "${answer}".`,
  );
  emit(
    'DONE',
    `order "${answer}"`,
    `Return "${answer}" — every letter comes before the letters the dictionary says follow it.`,
    {},
    'good',
  );
  return frames;
}

function View({ frame }: PluginViewProps<DfsState>) {
  const s = frame.state;
  const rail = (
    <>
      <RailStack
        label="dfs path"
        topLabel="top"
        highlightEnd="bottom"
        items={s.path.map((v) => s.labels[v] ?? '')}
      />
      <RailStack label="post-order" items={s.order.map((v) => s.labels[v] ?? '')} />
      <RailGroup label="active">
        <RailStat k="cur" v={s.active !== null ? s.labels[s.active] : '—'} tone="accent" />
        <RailStat k="finished" v={`${s.state.filter((x) => x === 2).length}/${s.labels.length}`} />
      </RailGroup>
      {s.answer !== null && (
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
        nodeClass={(node) => `team-${s.state[node] === 2 ? 1 : s.state[node] === 1 ? 2 : 0}`}
        nodeBadge={(node) => {
          if (s.state[node] === 2) {
            const at = s.order.indexOf(node);
            return { text: s.answer ? `#${at + 1}` : `post ${at + 1}`, tone: 'good' };
          }
          if (s.state[node] === 1) return { text: 'open', tone: 'warn' };
          return null;
        }}
        label={(v) => s.labels[v]!}
        activeNode={s.active}
        highlightEdge={s.edge}
        clashEdge={s.clash}
        directed
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<DfsState>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="current" v={s.active !== null ? s.labels[s.active] : '—'} />
      <VizStatRow k="dfs path" v={s.path.map((v) => s.labels[v]).join(' → ') || '—'} />
      <VizStatRow k="post-order" v={s.order.map((v) => s.labels[v]).join('') || '—'} />
      <VizStatRow k="answer" v={s.answer === null ? '…' : `"${s.answer}"`} />
    </VizInspector>
  );
}

export const manifestId = 'imp-2-alien-dictionary';
export const approachId = 'depth-first-character-order';

export const simulator: AlternativeSimulator = {
  time: 'O(W + C log C + E log C)',
  space: 'O(C + E)',
  record,
  View,
  Inspector,
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as DfsState | undefined;
    return { ok: true, label: s ? `"${s.answer ?? ''}"` : 'invalid' };
  },
};
