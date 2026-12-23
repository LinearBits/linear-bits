import type { GraphScene } from '../../../../spec/scribbleSpec';

export const tree: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'mul', x: 50, y: 6 },
    { id: 'sub', x: 25, y: 40 },
    { id: 'add', x: 75, y: 40 },
    { id: 'n6', x: 12, y: 78 },
    { id: 'n2', x: 38, y: 78 },
    { id: 'n3', x: 62, y: 78 },
    { id: 'n1', x: 88, y: 78 },
  ],
  edges: [
    { from: 'mul', to: 'sub' },
    { from: 'mul', to: 'add' },
    { from: 'sub', to: 'n6' },
    { from: 'sub', to: 'n2' },
    { from: 'add', to: 'n3' },
    { from: 'add', to: 'n1' },
  ],
};
const TOKEN: Record<string, string> = {
  mul: '×',
  sub: '−',
  add: '+',
  n6: '6',
  n2: '2',
  n3: '3',
  n1: '1',
};
export const labels = (hide: string[] = []) =>
  Object.fromEntries(Object.entries(TOKEN).filter(([id]) => !hide.includes(id)));
const kinds = {
  mul: 'orange',
  sub: 'orange',
  add: 'orange',
  n6: 'blue',
  n2: 'blue',
  n3: 'blue',
  n1: 'blue',
} as const;
export const tones = (hide: string[] = []) =>
  Object.fromEntries(Object.entries(kinds).filter(([id]) => !hide.includes(id)));
export const card = ['6', '2', '−', '3', '1', '+', '×'];
