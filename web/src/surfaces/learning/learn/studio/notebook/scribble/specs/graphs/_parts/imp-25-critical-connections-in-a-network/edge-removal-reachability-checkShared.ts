import type { GraphScene } from '../../../../spec/scribbleSpec';

export const islands: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '0', x: 6, y: 15 },
    { id: '1', x: 30, y: 50 },
    { id: '2', x: 6, y: 85 },
    { id: '3', x: 54, y: 50 },
    { id: '4', x: 74, y: 12 },
    { id: '5', x: 74, y: 88 },
    { id: '6', x: 96, y: 60 },
  ],
  edges: [
    { from: '0', to: '1', weight: '#0' },
    { from: '1', to: '2', weight: '#1' },
    { from: '2', to: '0', weight: '#2' },
    { from: '1', to: '3', weight: '#3' },
    { from: '3', to: '4', weight: '#4' },
    { from: '4', to: '5', weight: '#5' },
    { from: '5', to: '3', weight: '#6' },
    { from: '5', to: '6', weight: '#7' },
  ],
};

export const all = {
  '0': 'green',
  '1': 'green',
  '2': 'green',
  '3': 'green',
  '4': 'green',
  '5': 'green',
  '6': 'green',
} as const;
