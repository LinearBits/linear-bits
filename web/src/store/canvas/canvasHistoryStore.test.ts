// @vitest-environment happy-dom
import { describe, expect, it, beforeEach } from 'vitest';

import { renderHook } from '@testing-library/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import {
  useCanvasHistoryStore,
  canvasHistoryActions,
  useCanvasCanUndo,
  useCanvasCanRedo,
  useCanvasHistoryLength,
} from './canvasHistoryStore';

function panelNode(id: string, x: number): PanelFlowNode {
  return { id, type: 'panel', position: { x, y: 0 }, data: { kind: id, title: id } };
}

describe('useCanvasHistoryStore', () => {
  const key = 'test:visualize';

  beforeEach(() => {
    useCanvasHistoryStore.setState({ stacks: {} });
    useCanvasHistoryStore.getState().reset(key);
  });

  it('records, undoes, and redoes structural snapshots', () => {
    const sig0 = 's0';
    const sig1 = 's1';
    const store = useCanvasHistoryStore.getState();
    store.record(key, sig0, [panelNode('a', 0)], []);
    store.record(key, sig1, [panelNode('a', 40)], []);
    expect(store.canUndo(key)).toBe(true);
    const prev = store.undo(key);
    expect(prev?.nodes[0]?.position.x).toBe(0);
    const again = store.redo(key);
    expect(again?.nodes[0]?.position.x).toBe(40);
    store.retire(key);
    expect(store.historyLength(key)).toBe(2);
  });

  it('keeps the redo branch when the restored layout is recorded again', () => {
    const store = useCanvasHistoryStore.getState();
    store.record(key, 's0', [panelNode('a', 0)], []);
    store.record(key, 's1', [panelNode('a', 40)], []);
    store.undo(key);
    expect(store.record(key, 's0', [panelNode('a', 0)], [])).toBe(false);
    expect(store.canRedo(key)).toBe(true);
    store.redo(key);
    expect(store.record(key, 's1', [panelNode('a', 40)], [])).toBe(false);
    expect(store.historyLength(key)).toBe(2);
    // A real edit after an undo still replaces the redo branch.
    store.undo(key);
    expect(store.record(key, 's2', [panelNode('a', 80)], [])).toBe(true);
    expect(store.canRedo(key)).toBe(false);
    expect(store.historyLength(key)).toBe(2);
  });

  it('skips duplicate signatures', () => {
    const store = useCanvasHistoryStore.getState();
    store.record(key, 'same', [panelNode('a', 0)], []);
    const changed = store.record(key, 'same', [panelNode('a', 0)], []);
    expect(changed).toBe(false);
    expect(store.historyLength(key)).toBe(1);
  });

  it('isolates snapshots from later node mutations', () => {
    const store = useCanvasHistoryStore.getState();
    const first = panelNode('a', 0);
    store.record(key, 's0', [first], []);
    first.position.x = 99;
    store.record(key, 's1', [panelNode('a', 1)], []);
    expect(store.undo(key)?.nodes[0]?.position.x).toBe(0);
  });

  it('keeps one live board payload without pinning it in every layout frame', () => {
    const store = useCanvasHistoryStore.getState();
    const node = {
      ...panelNode('wb', 0),
      data: { kind: 'whiteboard', title: 'wb', subDoc: { payload: { elements: [1, 2, 3] } } },
    } as PanelFlowNode;
    const latest = {
      ...panelNode('wb', 10),
      data: { kind: 'whiteboard', title: 'wb', subDoc: { payload: { elements: [4, 5] } } },
    } as PanelFlowNode;
    store.record(key, 's0', [node], []);
    store.record(key, 's1', [latest], []);
    const frames = useCanvasHistoryStore.getState().stacks[key]?.history ?? [];
    expect(frames.every((frame) => frame.nodes[0]?.data.subDoc === undefined)).toBe(true);
    const prev = store.undo(key);
    expect(prev?.nodes[0]).not.toBe(node);
    expect(prev?.nodes[0]?.data.subDoc).toBe(latest.data.subDoc);
    expect(prev?.nodes[0]?.position).not.toBe(node.position);
  });

  it('restores deleted panel content and releases it after undo history expires', () => {
    const store = useCanvasHistoryStore.getState();
    const node = {
      ...panelNode('wb', 0),
      data: { kind: 'whiteboard', title: 'wb', subDoc: { payload: { elements: [1] } } },
    } as PanelFlowNode;
    store.record(key, 's0', [node], []);
    store.record(key, 's1', [], []);
    expect(store.undo(key)?.nodes[0]?.data.subDoc).toBe(node.data.subDoc);

    for (let index = 0; index <= 60; index += 1) {
      store.record(key, `later-${index}`, [panelNode('other', index)], []);
    }
    expect(useCanvasHistoryStore.getState().stacks[key]?.liveData.has('wb')).toBe(false);
  });

  it('restores a deleted panel with the content it had when deleted', () => {
    const store = useCanvasHistoryStore.getState();
    const placed = {
      ...panelNode('code', 0),
      data: { kind: 'code', title: 'code', subDoc: { payload: { text: 'v1' } } },
    } as PanelFlowNode;
    const typed = {
      ...placed,
      data: { ...placed.data, subDoc: { payload: { text: 'v2' } } },
    } as PanelFlowNode;
    store.record(key, 's0', [placed], []);
    // Typing changes content, not layout: same signature, no new frame.
    expect(store.record(key, 's0', [typed], [])).toBe(false);
    expect(store.historyLength(key)).toBe(1);
    store.record(key, 's1', [], []);

    expect(store.undo(key)?.nodes[0]?.data.subDoc).toBe(typed.data.subDoc);
  });

  it('LRU-evicts stale keys so a long session cannot grow stacks without bound', () => {
    const store = useCanvasHistoryStore.getState();
    for (let i = 0; i < 60; i++) {
      store.record(`evict:${i}`, `sig-${i}`, [panelNode('a', i)], []);
    }
    const keyCount = Object.keys(useCanvasHistoryStore.getState().stacks).length;
    expect(keyCount).toBeLessThanOrEqual(40); // capped, not 60+
    expect(store.historyLength('evict:59')).toBeGreaterThan(0); // most recent retained
    expect(store.historyLength('evict:0')).toBe(0); // oldest evicted
  });

  it('bounds snapshots across many boards while keeping the current undo trail', () => {
    const store = useCanvasHistoryStore.getState();
    for (let board = 0; board < 40; board += 1) {
      for (let step = 0; step < 60; step += 1) {
        store.record(
          `board:${board}`,
          `step:${step}`,
          Array.from({ length: 20 }, (_, index) => panelNode(`node:${index}`, step)),
          [],
        );
      }
    }
    const stacks = useCanvasHistoryStore.getState().stacks;
    const elements = Object.values(stacks).reduce(
      (total, stack) =>
        total +
        stack.history.reduce((count, frame) => count + frame.nodes.length + frame.edges.length, 0),
      0,
    );
    expect(elements).toBeLessThanOrEqual(12_000);
    expect(store.historyLength('board:39')).toBe(60);
    expect(store.historyLength('board:0')).toBe(0);
  });

  it('shortens a single oversized undo trail and releases expired panel content', () => {
    const store = useCanvasHistoryStore.getState();
    for (let step = 0; step < 60; step += 1) {
      const nodes = Array.from({ length: 300 }, (_, index) => panelNode(`node:${index}`, step));
      if (step === 0) {
        nodes[0] = {
          ...panelNode('orphan', step),
          data: {
            kind: 'whiteboard',
            title: 'orphan',
            subDoc: { nodeId: 'orphan', kind: 'whiteboard', rev: 1, payload: { elements: [1] } },
          },
        };
      }
      store.record('dense-board', `step:${step}`, nodes, []);
    }
    expect(store.historyLength('dense-board')).toBe(40);
    expect(store.undo('dense-board')?.nodes[0]?.position.x).toBe(58);
    expect(useCanvasHistoryStore.getState().stacks['dense-board']?.liveData.has('orphan')).toBe(
      false,
    );
    expect(useCanvasHistoryStore.getState().stacks['dense-board']?.liveBytes).toBe(0);
  });

  it('evicts old boards when their live panel payloads exceed the shared budget', () => {
    const store = useCanvasHistoryStore.getState();
    let latestPayload: Uint8Array | undefined;
    for (let board = 0; board < 20; board += 1) {
      const payload = new Uint8Array(1024 * 1024);
      latestPayload = payload;
      store.record(
        `payload:${board}`,
        'first',
        [
          {
            ...panelNode('whiteboard', 0),
            data: {
              kind: 'whiteboard',
              title: 'Canvas',
              subDoc: { nodeId: 'whiteboard', kind: 'whiteboard', rev: 1, payload },
            },
          },
        ],
        [],
      );
    }
    const stacks = useCanvasHistoryStore.getState().stacks;
    expect(
      Object.values(stacks).reduce((total, stack) => total + stack.liveBytes, 0),
    ).toBeLessThanOrEqual(12 * 1024 * 1024);
    expect(store.historyLength('payload:0')).toBe(0);
    expect(stacks['payload:19']?.liveData.get('whiteboard')?.subDoc?.payload).toBe(latestPayload);
  });

  it('keeps the active board intact when its own panel payload exceeds the budget', () => {
    const payload = new Uint8Array(16 * 1024 * 1024);
    useCanvasHistoryStore.getState().record(
      'active-large',
      'first',
      [
        {
          ...panelNode('whiteboard', 0),
          data: {
            kind: 'whiteboard',
            title: 'Canvas',
            subDoc: { nodeId: 'whiteboard', kind: 'whiteboard', rev: 1, payload },
          },
        },
      ],
      [],
    );
    const active = useCanvasHistoryStore.getState().stacks['active-large'];
    expect(active?.liveBytes).toBeGreaterThan(12 * 1024 * 1024);
    expect(active?.liveData.get('whiteboard')?.subDoc?.payload).toBe(payload);
    useCanvasHistoryStore.getState().retire('active-large');
    expect(useCanvasHistoryStore.getState().stacks['active-large']).toBeUndefined();
  });

  it('provides stable actions and granular reactive selector hooks', () => {
    const k = 'actions-test';
    expect(canvasHistoryActions.record(k, 'sig-1', [panelNode('n1', 10)], [])).toBe(true);
    expect(useCanvasHistoryStore.getState().historyLength(k)).toBe(1);

    expect(canvasHistoryActions.record(k, 'sig-2', [panelNode('n1', 20)], [])).toBe(true);
    expect(useCanvasHistoryStore.getState().historyLength(k)).toBe(2);

    expect(useCanvasHistoryStore.getState().canUndo(k)).toBe(true);
    expect(useCanvasHistoryStore.getState().canRedo(k)).toBe(false);

    const undone = canvasHistoryActions.undo(k);
    expect(undone?.nodes[0]?.position.x).toBe(10);
    expect(useCanvasHistoryStore.getState().canUndo(k)).toBe(false);
    expect(useCanvasHistoryStore.getState().canRedo(k)).toBe(true);

    const redone = canvasHistoryActions.redo(k);
    expect(redone?.nodes[0]?.position.x).toBe(20);

    canvasHistoryActions.reset(k);
    expect(useCanvasHistoryStore.getState().historyLength(k)).toBe(0);

    // Verify selector hooks via renderHook
    const len = renderHook(() => useCanvasHistoryLength(k));
    expect(len.result.current).toBe(0);

    const canUndoHook = renderHook(() => useCanvasCanUndo(k));
    expect(canUndoHook.result.current).toBe(false);

    const canRedoHook = renderHook(() => useCanvasCanRedo(k));
    expect(canRedoHook.result.current).toBe(false);
  });
});
