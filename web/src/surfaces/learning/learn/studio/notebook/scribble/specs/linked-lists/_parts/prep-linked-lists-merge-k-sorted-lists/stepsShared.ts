import type { GraphFrame, GraphScene } from '../../../../spec/scribbleSpec';

export const VALUES: Record<string, string> = {
  a1: '1',
  a4: '4',
  a5: '5',
  b1: '1',
  b3: '3',
  b4: '4',
  c2: '2',
  c6: '6',
};

/** Columns follow the final sorted order, so the answer reads left to right. */
export const NODES: GraphScene['nodes'] = [
  { id: 'd', x: 4, y: 50 },
  { id: 'b1', x: 15, y: 50 },
  { id: 'a1', x: 26, y: 10 },
  { id: 'c2', x: 37, y: 90 },
  { id: 'b3', x: 48, y: 50 },
  { id: 'b4', x: 59, y: 50 },
  { id: 'a4', x: 70, y: 10 },
  { id: 'a5', x: 81, y: 10 },
  { id: 'c6', x: 92, y: 90 },
];

export type Edge = NonNullable<GraphFrame['edges']>[number];

export type Tone = Edge['tone'];

/** "a1>a4 a4>a5" → edge marks in one tone. */
export const marks = (text: string, tone: Tone, style?: Edge['style']): Edge[] =>
  text
    .split(' ')
    .filter(Boolean)
    .map((pair) => {
      const [from = '', to = ''] = pair.split('>');
      return style ? { from, to, tone, style } : { from, to, tone };
    });

/**
 * A graph scene whose links are exactly the ones its frames draw (all hidden
 * until drawn, all one-way).
 */
export function chains(headline: string, frames: GraphFrame[]): GraphScene {
  const seen = new Set<string>();
  const edges: GraphScene['edges'] = [];
  for (const frame of frames) {
    for (const edge of frame.edges ?? []) {
      const key = `${edge.from}>${edge.to}`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push({ from: edge.from, to: edge.to, hidden: true });
      }
    }
  }
  return { kind: 'graph', directed: true, headline, nodes: NODES, edges, frames };
}

/**
 * One merge move. `merged` = links in the merged line so far (green), `fresh`
 * = the link this move sets (pink), `waiting` = untouched links (faint),
 * `dropped` = a link this move replaced (crossed).
 */
export function move(opts: {
  hint: string;
  placed: string[];
  /** cur, when it is not the last ring placed (the rest is hooked on without moving cur). */
  cur?: string;
  a: string | null;
  b: string | null;
  merged: string;
  fresh?: string;
  waiting: string;
  dropped?: string;
  board: NonNullable<GraphFrame['board']>;
  say?: GraphFrame['say'];
}): GraphFrame {
  const nodes: NonNullable<GraphFrame['nodes']> = {};
  const tones: NonNullable<GraphFrame['tones']> = {};
  const tags: Record<string, string> = {};
  const cur = opts.cur ?? opts.placed.at(-1) ?? 'd';
  for (const id of opts.placed) nodes[id] = 'visited';
  nodes[cur] = 'current';
  tags[cur] = 'cur';
  if (opts.a) {
    tones[opts.a] = 'blue';
    tags[opts.a] = 'a';
  }
  if (opts.b) {
    tones[opts.b] = 'orange';
    tags[opts.b] = 'b';
  }
  const frame: GraphFrame = {
    hint: opts.hint,
    labels: VALUES,
    nodes,
    tones,
    tags,
    edges: [
      ...marks(opts.waiting, 'faint'),
      ...marks(opts.dropped ?? '', 'red', 'cross'),
      ...marks(opts.merged, 'green'),
      ...marks(opts.fresh ?? '', 'pink'),
    ],
    board: opts.board,
  };
  if (opts.say) frame.say = opts.say;
  return frame;
}

export const took = (compare: string, take: string) => [
  { label: 'compare', value: compare, tone: 'purple' as const },
  { label: 'take', value: take, tone: 'pink' as const },
];
