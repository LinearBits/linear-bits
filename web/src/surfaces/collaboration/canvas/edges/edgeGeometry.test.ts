import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { bridgeEdgesFor, canBridgeNode } from './edgeBridge';
import { EdgeFocusStore } from './edgeContext';
import { borderPoint, floatingEdgeParams } from './floatingEdge';

describe('floating edges', () => {
  const left = { x: 0, y: 0, width: 100, height: 60 };
  const right = { x: 300, y: 0, width: 100, height: 60 };
  const below = { x: 0, y: 300, width: 100, height: 60 };

  it('leaves each panel through the side facing the other', () => {
    expect(floatingEdgeParams(left, right)).toEqual({
      sx: 100,
      sy: 30,
      tx: 300,
      ty: 30,
      sourceSide: 'right',
      targetSide: 'left',
    });
    const v = floatingEdgeParams(left, below);
    expect([v.sourceSide, v.targetSide]).toEqual(['bottom', 'top']);
    expect([v.sy, v.ty]).toEqual([60, 300]);
  });

  it('crosses the border on the line between centres', () => {
    const p = borderPoint(left, { x: 150, y: 130 });
    expect(p.side).toBe('bottom');
    expect(p.y).toBeCloseTo(60);
    expect(p.x).toBeCloseTo(50 + 100 * 0.3);
  });

  it('survives an unmeasured or overlapping panel', () => {
    expect(borderPoint({ x: 10, y: 10, width: 0, height: 0 }, { x: 99, y: 99 })).toMatchObject({
      x: 10,
      y: 10,
    });
    expect(borderPoint(left, { x: 50, y: 30 }).side).toBe('bottom');
  });
});

const n = (id: string): Node => ({ id, position: { x: 0, y: 0 }, data: {} });
const e = (source: string, target: string, extra: Partial<Edge> = {}): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
  ...extra,
});

describe('bridgeEdgesFor', () => {
  const nodes = ['a', 'b', 'mid', 'x', 'y'].map(n);

  it('wires every feeder to every panel the removed one fed, through the same ports', () => {
    const edges = [
      e('a', 'mid', { sourceHandle: 'out-a' }),
      e('b', 'mid'),
      e('mid', 'x', { targetHandle: 'in-x' }),
      e('mid', 'y'),
    ];
    const bridges = bridgeEdgesFor('mid', nodes, edges);
    expect(bridges.map((b) => `${b.source}>${b.target}`).sort()).toEqual([
      'a>x',
      'a>y',
      'b>x',
      'b>y',
    ]);
    expect(bridges.find((b) => b.source === 'a' && b.target === 'x')).toMatchObject({
      sourceHandle: 'out-a',
      targetHandle: 'in-x',
      type: 'removable',
    });
  });

  it('skips pairs already wired and self-loops, and never reuses an id', () => {
    const edges = [
      e('a', 'mid'),
      e('mid', 'a'),
      e('mid', 'x'),
      e('a', 'x'),
      { ...e('q', 'r'), id: 'e-a-x' },
    ];
    expect(bridgeEdgesFor('mid', nodes, edges)).toEqual([]);
    const fresh = bridgeEdgesFor('mid', nodes, [
      e('a', 'mid'),
      e('mid', 'x'),
      { ...e('q', 'r'), id: 'e-a-x' },
    ]);
    expect(fresh.map((b) => b.id)).toEqual(['e-a-x-2']);
  });

  it('offers the bridge only for a panel in the middle of a flow', () => {
    expect(canBridgeNode('mid', [e('a', 'mid'), e('mid', 'x')])).toBe(true);
    expect(canBridgeNode('mid', [e('a', 'mid')])).toBe(false);
    expect(canBridgeNode('mid', [e('mid', 'mid')])).toBe(false);
    expect(bridgeEdgesFor('gone', nodes, [e('a', 'gone')])).toEqual([]);
  });
});

describe('EdgeFocusStore', () => {
  const edges = [e('a', 'b'), e('b', 'c'), e('c', 'd')];

  it('lifts a hovered panel’s wires and dims the rest', () => {
    const store = new EdgeFocusStore();
    store.setEdges(edges);
    expect(store.statusOf('a-b')).toBeNull();
    store.setHovered('b');
    expect(['a-b', 'b-c', 'c-d'].map((id) => store.statusOf(id))).toEqual([
      'related',
      'related',
      'dimmed',
    ]);
    store.setHovered(null);
    expect(store.statusOf('c-d')).toBeNull();
  });

  it('lifts selected panels’ wires without dimming, and notifies only on change', () => {
    const store = new EdgeFocusStore();
    store.setEdges(edges);
    let calls = 0;
    store.subscribe(() => calls++);
    store.setSelected(['d']);
    expect(store.statusOf('c-d')).toBe('related');
    expect(store.statusOf('a-b')).toBeNull();
    store.setSelected(['d']);
    store.setEdges([...edges]);
    expect(calls).toBe(1);
  });

  it('picks the one selected edge for the toolbar, and none when several are selected', () => {
    const store = new EdgeFocusStore();
    store.setEdges([{ ...e('a', 'b'), selected: true }, e('b', 'c')]);
    expect(store.isSoloSelected('a-b')).toBe(true);
    store.setEdges([
      { ...e('a', 'b'), selected: true },
      { ...e('b', 'c'), selected: true },
    ]);
    expect(store.isSoloSelected('a-b')).toBe(false);
  });

  it('maps teammates’ selected edges to their colour, first teammate wins', () => {
    const store = new EdgeFocusStore();
    let calls = 0;
    store.subscribe(() => calls++);
    const peers = [
      { color: 'red', selection: ['edge:a-b', 'node-1'] },
      { color: 'blue', selection: ['edge:a-b', 'edge:b-c'] },
    ];
    store.setPeerSelections(peers);
    expect([
      store.peerColorOf('a-b'),
      store.peerColorOf('b-c'),
      store.peerColorOf('node-1'),
    ]).toEqual(['red', 'blue', null]);
    store.setPeerSelections(peers.map((p) => ({ ...p })));
    expect(calls).toBe(1);
    store.setPeerSelections(null);
    expect(store.peerColorOf('a-b')).toBeNull();
  });
});
