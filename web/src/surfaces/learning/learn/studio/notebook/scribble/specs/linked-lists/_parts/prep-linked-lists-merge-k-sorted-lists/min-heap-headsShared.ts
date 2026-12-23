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

/** Columns follow this method's final order, so the answer reads left to right. */
export const NODES: GraphScene['nodes'] = [
  { id: 'd', x: 4, y: 50 },
  { id: 'a1', x: 15, y: 10 },
  { id: 'b1', x: 26, y: 50 },
  { id: 'c2', x: 37, y: 90 },
  { id: 'b3', x: 48, y: 50 },
  { id: 'a4', x: 59, y: 10 },
  { id: 'b4', x: 70, y: 50 },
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

/** A graph scene whose links are exactly the ones its frames draw (all hidden until drawn). */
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
