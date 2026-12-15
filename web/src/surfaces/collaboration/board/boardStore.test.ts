// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { Node } from '@xyflow/react';
import { BoardStore, applyBoardNodeChanges } from './boardStore';

const node = (id: string, x = 0, y = 0): Node => ({
  id,
  type: 'panel',
  position: { x, y },
  data: {},
  width: 100,
  height: 80,
});

describe('applyBoardNodeChanges', () => {
  it('applies position, dimension, select, remove and add changes', () => {
    const a = node('a');
    const b = node('b', 200);
    const next = applyBoardNodeChanges(
      [
        { type: 'position', id: 'a', position: { x: 10, y: 20 }, dragging: true },
        {
          type: 'dimensions',
          id: 'a',
          dimensions: { width: 300, height: 200 },
          setAttributes: true,
        },
        { type: 'select', id: 'a', selected: true },
        { type: 'remove', id: 'b' },
        { type: 'add', item: node('c', 400) },
      ],
      [a, b],
    );
    expect(next.map((n) => n.id)).toEqual(['a', 'c']);
    expect(next[0]).toMatchObject({
      position: { x: 10, y: 20 },
      dragging: true,
      width: 300,
      height: 200,
      selected: true,
    });
  });

  it('keeps the array and untouched node identities when nothing changes', () => {
    const nodes = [node('a'), node('b')];
    expect(applyBoardNodeChanges([], nodes)).toBe(nodes);
    const next = applyBoardNodeChanges([{ type: 'select', id: 'a', selected: true }], nodes);
    expect(next[1]).toBe(nodes[1]);
  });
});

describe('BoardStore', () => {
  it('notifies subscribers and exposes a React-Flow-shaped node lookup', () => {
    const store = new BoardStore([node('a', 5, 6)]);
    const listener = vi.fn();
    store.subscribe(listener);
    store.setNodes((nds) => nds.map((n) => ({ ...n, position: { x: 50, y: 60 } })));
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.state.nodeLookup.get('a')).toMatchObject({
      data: {},
      measured: { width: 100, height: 80 },
      internals: { positionAbsolute: { x: 50, y: 60 } },
    });
    store.setNodes((nds) => nds);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('maps client points to surface coordinates through the identity viewport', () => {
    const store = new BoardStore();
    const el = document.createElement('div');
    el.getBoundingClientRect = () => ({ left: 40, top: 100 }) as DOMRect;
    store.domNode = el;
    expect(store.screenToFlowPosition({ x: 140, y: 150 })).toEqual({ x: 100, y: 50 });
    expect(store.flowToScreenPosition({ x: 100, y: 50 })).toEqual({ x: 140, y: 150 });
  });

  it('keeps a repeat spotlight for its full pulse, and ends it on clear', () => {
    vi.useFakeTimers();
    try {
      const store = new BoardStore();
      const el = document.createElement('div');
      const pane = document.createElement('div');
      pane.dataset.boardNodeId = 'a';
      el.append(pane);
      store.domNode = el;
      const lit = () => pane.classList.contains('board-pane--spotlight');
      store.focusNodes(['a']);
      vi.advanceTimersByTime(600);
      store.focusNodes(['a']);
      vi.advanceTimersByTime(600);
      expect(lit()).toBe(true);
      vi.advanceTimersByTime(300);
      expect(lit()).toBe(false);
      store.focusNodes(['a']);
      store.clearSpotlight();
      expect(lit()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('deletes through the registered pipeline and drops connected edges', async () => {
    const store = new BoardStore([node('a'), node('b')], [{ id: 'e', source: 'a', target: 'b' }]);
    const onNodesDelete = vi.fn();
    store.deleteHooks = { onNodesDelete };
    await store.deleteElements({ nodes: [{ id: 'a' }] });
    expect(store.state.nodes.map((n) => n.id)).toEqual(['b']);
    expect(store.state.edges).toEqual([]);
    expect(onNodesDelete).toHaveBeenCalledWith([expect.objectContaining({ id: 'a' })]);
  });

  it('honours a vetoing onBeforeDelete', async () => {
    const store = new BoardStore([node('a')]);
    store.deleteHooks = { onBeforeDelete: async () => false };
    await store.deleteElements({ nodes: [{ id: 'a' }] });
    expect(store.state.nodes).toHaveLength(1);
  });
});
