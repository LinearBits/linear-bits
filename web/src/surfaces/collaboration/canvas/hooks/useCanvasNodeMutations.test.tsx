/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCanvasNodeMutations } from './useCanvasNodeMutations';

const deleteElements = vi.fn(() => Promise.resolve({ deletedNodes: [], deletedEdges: [] }));

vi.mock('@xyflow/react', () => ({
  useReactFlow: () => ({ deleteElements }),
}));

describe('useCanvasNodeMutations', () => {
  it('deletes through xyflow so guards and slot cleanup still run', () => {
    const setNodes = vi.fn();
    const { result } = renderHook(() => useCanvasNodeMutations({ setNodes }));

    result.current.removeNode('panel-1');

    // Filtering `nodes` directly here would skip onBeforeDelete (locked panels),
    // onNodesDelete (removal bookkeeping) and unparentOnHostDelete (slot children).
    expect(deleteElements).toHaveBeenCalledWith({ nodes: [{ id: 'panel-1' }] });
    expect(setNodes).not.toHaveBeenCalled();
  });
});
