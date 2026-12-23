import type { GraphFrame, GraphScene } from '../../../../spec/scribbleSpec';

export const nodes: GraphScene['nodes'] = [
  { id: '7', x: 0, y: 0 },
  { id: '13', x: 28, y: 26 },
  { id: '11', x: 56, y: 0 },
  { id: '10', x: 84, y: 26 },
  { id: "7'", x: 14, y: 62 },
  { id: "13'", x: 42, y: 88 },
  { id: "11'", x: 70, y: 62 },
  { id: "10'", x: 98, y: 88 },
];

/** Every arrow is hidden until a frame draws it, so a scene declares exactly the arrows its frames use. */
export function drawn(headline: string, frames: GraphFrame[]): GraphScene {
  const keys = new Set<string>();
  const edges: GraphScene['edges'] = [];
  for (const frame of frames) {
    for (const mark of frame.edges ?? []) {
      const key = `${mark.from}>${mark.to}`;
      if (keys.has(key)) continue;
      keys.add(key);
      edges.push({ from: mark.from, to: mark.to, hidden: true, directed: true });
    }
  }
  return { kind: 'graph', headline, nodes, edges, frames };
}

export type Edges = NonNullable<GraphFrame['edges']>;

export type Edge = Edges[number];

export type Tone = Edge['tone'];

export const next = (from: string, to: string, tone: Tone = 'ink'): Edge => ({ from, to, tone });

export const rand = (from: string, to: string, tone: Tone = 'purple'): Edge => ({
  from,
  to,
  tone,
  style: 'dashed',
});

export const cut = (from: string, to: string): Edge => ({ from, to, tone: 'red', style: 'cross' });

export const origRandoms: Edges = [rand('7', '11'), rand('13', '7'), rand('10', '13')];

export const origNext: Edges = [next('7', '13'), next('13', '11'), next('11', '10')];

export const woven: Edges = [
  next('7', "7'"),
  next("7'", '13'),
  next('13', "13'"),
  next("13'", '11'),
  next('11', "11'"),
  next("11'", '10'),
  next('10', "10'"),
];
