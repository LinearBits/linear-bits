import type { GraphFrame, GraphScene } from '../../../../spec/scribbleSpec';

export const chats: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 38, y: 50 },
    { id: '2', x: 8, y: 14 },
    { id: '3', x: 8, y: 86 },
    { id: '4', x: 90, y: 14 },
    { id: '5', x: 90, y: 86 },
  ],
  edges: [
    { from: '1', to: '2' },
    { from: '2', to: '3' },
    { from: '1', to: '3' },
    { from: '4', to: '5' },
    { from: '1', to: '5' },
  ],
};

/** Captain arrows (child → captain), hidden until a frame draws them. */
export const withArrows = (
  ...pairs: [string, string][]
): Omit<GraphScene, 'frames' | 'headline'> => ({
  ...chats,
  edges: [
    ...pairs.map(([from, to]) => ({ from, to, hidden: true, directed: true })),
    ...chats.edges,
  ],
});

export type Mark = NonNullable<GraphFrame['edges']>[number];

export const arrow = (from: string, to: string): Mark => ({ from, to, tone: 'purple' });

export const allBlue = { '1': 'blue', '2': 'blue', '3': 'blue', '4': 'blue', '5': 'blue' } as const;
