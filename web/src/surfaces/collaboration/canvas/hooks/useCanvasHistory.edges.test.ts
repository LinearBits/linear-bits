// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';
import type { Edge } from '@xyflow/react';
import { describe, expect, it } from 'vitest';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useCanvasHistoryStore } from '@/store/canvas';
import { useCanvasHistory } from './useCanvasHistory';

const panel = (id: string, x: number): PanelFlowNode => ({
  id,
  type: 'panel',
  position: { x, y: 0 },
  width: 200,
  data: { kind: id, title: id },
});
const wire = (data: Record<string, unknown> = {}, extra: Partial<Edge> = {}): Edge => ({
  id: 'e1',
  source: 'a',
  target: 'b',
  type: 'removable',
  data: { label: '·', pathType: 'bezier', ...data },
  ...extra,
});

function setup(historyKey: string) {
  const builtKeyRef = { current: historyKey };
  return renderHook(() => {
    const [nodes, setNodes] = useState<PanelFlowNode[]>([panel('a', 0), panel('b', 400)]);
    const [edges, setEdges] = useState<Edge[]>([wire()]);
    const history = useCanvasHistory({
      nodes,
      edges,
      historyKey,
      builtKeyRef,
      setNodes,
      setEdges: setEdges as never,
    });
    return { edges, setEdges, history };
  });
}

describe('useCanvasHistory — edge toolbar edits', () => {
  it('records a recolour and a relabel as undo steps, and undo reverts only the last', async () => {
    const historyKey = 'history-test:edge-style';
    const { result } = setup(historyKey);
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));

    act(() => result.current.setEdges([wire({ stroke: 'var(--bad)' })]));
    await waitFor(() => expect(lengthOf()).toBe(2));
    act(() => result.current.setEdges([wire({ stroke: 'var(--bad)', label: 'calls' })]));
    await waitFor(() => expect(lengthOf()).toBe(3));

    act(() => result.current.history.undo());
    expect(result.current.edges[0]?.data).toMatchObject({ stroke: 'var(--bad)', label: '·' });
    act(() => result.current.history.undo());
    expect(result.current.edges[0]?.data).not.toHaveProperty('stroke');
  });

  it('records a reconnect onto another port of the same panel', async () => {
    const historyKey = 'history-test:edge-port';
    const { result } = setup(historyKey);
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));
    act(() => result.current.setEdges([wire({}, { targetHandle: 'in-2' })]));
    await waitFor(() => expect(lengthOf()).toBe(2));
  });

  it('still records nothing for a selection change', async () => {
    const historyKey = 'history-test:edge-select';
    const { result } = setup(historyKey);
    const lengthOf = () => useCanvasHistoryStore.getState().historyLength(historyKey);
    await waitFor(() => expect(lengthOf()).toBe(1));
    act(() => result.current.setEdges([wire({}, { selected: true })]));
    await new Promise((r) => setTimeout(r, 80));
    expect(lengthOf()).toBe(1);
  });
});
