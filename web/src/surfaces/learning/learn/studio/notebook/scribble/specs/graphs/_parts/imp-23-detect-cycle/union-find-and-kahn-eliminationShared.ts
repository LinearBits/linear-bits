import type { GraphScene } from '../../../../spec/scribbleSpec';

export const slides: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: '0', x: 6, y: 40 },
    { id: '1', x: 34, y: 8 },
    { id: '2', x: 34, y: 72 },
    { id: '3', x: 62, y: 40 },
    { id: '4', x: 62, y: 100 },
    { id: '5', x: 92, y: 72 },
  ],
  edges: [
    { from: '0', to: '1' },
    { from: '0', to: '2' },
    { from: '1', to: '3' },
    { from: '2', to: '3' },
    { from: '2', to: '4' },
    { from: '4', to: '5' },
    { from: '5', to: '2' },
  ],
};
