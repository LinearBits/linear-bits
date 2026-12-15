/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import type { Edge, Node } from '@xyflow/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultEdgeOpts } from '@/lib/canvas/layoutPrefs';
import { useRemoveNodeKeepingFlow } from './useRemoveNodeKeepingFlow';

const deleteElements = vi.fn();
vi.mock('@/surfaces/collaboration/board', () => ({ useBoard: () => ({ deleteElements }) }));

const node = (id: string): Node => ({ id, position: { x: 0, y: 0 }, data: {} });
const wire = (source: string, target: string): Edge => ({
  id: `${source}-${target}`,
  source,
  target,
});

function setup(edges: Edge[], nodesRef = { current: ['a', 'mid', 'x'].map(node) }) {
  let current = edges.filter((e) => e.source !== 'mid' && e.target !== 'mid');
  const setEdges = vi.fn((update: Edge[] | ((prev: Edge[]) => Edge[])) => {
    current = typeof update === 'function' ? update(current) : update;
  });
  const beforeRemove = vi.fn();
  const { result } = renderHook(() =>
    useRemoveNodeKeepingFlow({
      nodesRef,
      edges,
      edgeOpts: defaultEdgeOpts,
      setEdges,
      beforeRemove,
    }),
  );
  return { result, setEdges, beforeRemove, edges: () => current };
}

describe('useRemoveNodeKeepingFlow', () => {
  beforeEach(() => deleteElements.mockReset());

  it('deletes through the guarded path, then wires the feeder to what it fed', async () => {
    deleteElements.mockResolvedValue({ deletedNodes: [node('mid')], deletedEdges: [] });
    const { result, beforeRemove, edges } = setup([wire('a', 'mid'), wire('mid', 'x')]);
    expect(result.current.canBridge('mid')).toBe(true);
    await act(() => result.current.removeNodeKeepingFlow('mid'));
    expect(beforeRemove).toHaveBeenCalledTimes(1);
    expect(deleteElements).toHaveBeenCalledWith({ nodes: [{ id: 'mid' }] });
    expect(edges()).toEqual([
      expect.objectContaining({ source: 'a', target: 'x', type: 'removable' }),
    ]);
  });

  it('adds nothing when the delete was refused (locked panel, read-only seat)', async () => {
    deleteElements.mockResolvedValue({ deletedNodes: [], deletedEdges: [] });
    const { result, setEdges } = setup([wire('a', 'mid'), wire('mid', 'x')]);
    await act(() => result.current.removeNodeKeepingFlow('mid'));
    expect(setEdges).not.toHaveBeenCalled();
  });

  it('skips a bridge to a panel a peer removed while the delete ran', async () => {
    const nodesRef = { current: ['a', 'mid', 'x'].map(node) };
    deleteElements.mockImplementation(async () => {
      nodesRef.current = ['a'].map(node);
      return { deletedNodes: [node('mid')], deletedEdges: [] };
    });
    const { result, edges } = setup([wire('a', 'mid'), wire('mid', 'x')], nodesRef);
    await act(() => result.current.removeNodeKeepingFlow('mid'));
    expect(edges()).toEqual([]);
  });

  it('does not offer a bridge for a panel at the end of a flow', () => {
    const { result } = setup([wire('a', 'mid')]);
    expect(result.current.canBridge('mid')).toBe(false);
  });

  it('disambiguates bridge edge IDs if a colliding edge id arrives while deleteElements awaits', async () => {
    const nodesRef = { current: ['a', 'mid', 'x', 'q', 'r'].map(node) };
    let current: Edge[] = [];
    const setEdges = vi.fn((update: Edge[] | ((prev: Edge[]) => Edge[])) => {
      current = typeof update === 'function' ? update(current) : update;
    });
    deleteElements.mockImplementation(async () => {
      current = [{ id: 'e-a-x', source: 'q', target: 'r' }];
      return { deletedNodes: [node('mid')], deletedEdges: [] };
    });
    const { result } = renderHook(() =>
      useRemoveNodeKeepingFlow({
        nodesRef,
        edges: [wire('a', 'mid'), wire('mid', 'x')],
        edgeOpts: defaultEdgeOpts,
        setEdges,
      }),
    );
    await act(() => result.current.removeNodeKeepingFlow('mid'));
    expect(current.map((e) => e.id)).toEqual(['e-a-x', 'e-a-x-2']);
  });
});
