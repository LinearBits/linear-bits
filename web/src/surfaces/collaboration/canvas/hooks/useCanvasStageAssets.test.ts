/** @vitest-environment happy-dom */
import type { SetStateAction } from 'react';
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PanelFlowNode } from '../nodes';
import { useCanvasStageAssets } from './useCanvasStageAssets';

function mountAt(search: string, standalone: boolean) {
  window.history.replaceState(null, '', `/learn/studio${search}`);
  let nodes: PanelFlowNode[] = [];
  const setNodes = vi.fn((next: SetStateAction<PanelFlowNode[]>) => {
    nodes = typeof next === 'function' ? next(nodes) : next;
  });
  renderHook(() =>
    useCanvasStageAssets({
      standalone,
      canModifyCanvas: true,
      wrapperRef: { current: null },
      screenToFlowPosition: (p) => p,
      nodesRef: { current: [] },
      setNodes,
      setEdges: vi.fn(),
      fitView: vi.fn(),
      fitCanvas: vi.fn(),
      requestFitCanvas: vi.fn(),
      enterProblemInMode: vi.fn(),
    }),
  );
  return nodes.map((n) => n.data.problemId);
}

describe('useCanvasStageAssets URL intake', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => window.history.replaceState(null, '', '/'));

  it("leaves a problem page's own item alone", () => {
    expect(mountAt('?item=two-sum-sorted&mode=visualize', false)).toEqual([]);
    expect(window.location.search).toBe('?item=two-sum-sorted&mode=visualize');
  });

  it('adds the linked problem on a free canvas and clears the link', () => {
    expect(mountAt('?item=two-sum-sorted', true)).toEqual(['two-sum-sorted']);
    expect(window.location.search).toBe('');
  });

  it('still adds an explicit addProblem on a problem page', () => {
    expect(mountAt('?item=two-sum-sorted&addProblem=valid-parentheses', false)).toEqual([
      'valid-parentheses',
    ]);
    expect(window.location.search).toBe('?item=two-sum-sorted');
  });
});
