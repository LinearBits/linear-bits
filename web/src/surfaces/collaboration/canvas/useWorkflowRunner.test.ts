/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import type { Edge, Node } from '@xyflow/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Frame } from '@/core/types';

const mocks = vi.hoisted(() => ({
  transformFramesForGraph: vi.fn(),
  generateTrace: vi.fn(),
  setTransformedFrames: vi.fn(),
  setTrace: vi.fn(),
  setChainPaused: vi.fn(),
}));

vi.mock('@/lib/canvas', () => ({
  transformFramesForGraph: mocks.transformFramesForGraph,
  generateTrace: mocks.generateTrace,
}));

vi.mock('@/store/replay', () => ({
  useReplayActionsOptional: () => ({
    setTransformedFrames: mocks.setTransformedFrames,
    setTrace: mocks.setTrace,
    setChainPaused: mocks.setChainPaused,
  }),
}));

import { useWorkflowRunner } from './useWorkflowRunner';

const frame = (caption: string): Frame => ({
  move: { type: 'step', note: '', caption },
  state: caption,
});

const effectNode = (id: string, x = 0): Node => ({
  id,
  type: 'effect',
  data: { effectId: 'reverse' },
  position: { x, y: 0 },
});

describe('useWorkflowRunner', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mocks.generateTrace.mockReturnValue('trace');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('defers and coalesces workflow rebuilds, then publishes the latest result', () => {
    const baseFrames = [frame('base')];
    const rebuiltFrames = [frame('rebuilt')];
    mocks.transformFramesForGraph.mockReturnValue(rebuiltFrames);

    const { result, rerender } = renderHook(
      ({ nodes }: { nodes: Node[] }) => useWorkflowRunner({ baseFrames, nodes, edges: [] }),
      { initialProps: { nodes: [effectNode('first')] } },
    );

    expect(result.current).toBe(baseFrames);
    expect(mocks.transformFramesForGraph).not.toHaveBeenCalled();
    expect(mocks.generateTrace).not.toHaveBeenCalled();

    rerender({ nodes: [effectNode('second')] });
    rerender({ nodes: [effectNode('latest')] });
    act(() => vi.advanceTimersByTime(149));
    expect(mocks.transformFramesForGraph).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));

    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);
    expect(mocks.transformFramesForGraph.mock.calls[0]?.[1]).toEqual([effectNode('latest')]);
    expect(mocks.generateTrace).toHaveBeenCalledWith(rebuiltFrames, [effectNode('latest')], [], {
      chainPaused: false,
    });
    expect(result.current).toBe(rebuiltFrames);
    expect(mocks.setTransformedFrames).toHaveBeenCalledWith(rebuiltFrames);
    expect(mocks.setTrace).toHaveBeenCalledWith('trace');
    expect(mocks.setChainPaused).toHaveBeenCalledWith(false);

    act(() => vi.advanceTimersByTime(500));
    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);
  });

  it('never shows the previous input’s rebuild while new base frames are debounced', () => {
    const firstBase = [frame('first')];
    const nextBase = [frame('next')];
    mocks.transformFramesForGraph.mockImplementation((frames: Frame[]) => [
      frame(`rebuilt ${String(frames[0]?.state)}`),
    ]);
    const nodes = [effectNode('effect')];
    const { result, rerender } = renderHook(
      ({ baseFrames }: { baseFrames: Frame[] }) =>
        useWorkflowRunner({ baseFrames, nodes, edges: [] }),
      { initialProps: { baseFrames: firstBase } },
    );
    act(() => vi.advanceTimersByTime(150));
    expect(result.current[0]?.state).toBe('rebuilt first');

    rerender({ baseFrames: nextBase });
    expect(result.current).toBe(nextBase);

    act(() => vi.advanceTimersByTime(150));
    expect(result.current[0]?.state).toBe('rebuilt next');
  });

  it('ignores position-only graph changes', () => {
    const baseFrames = [frame('base')];
    mocks.transformFramesForGraph.mockReturnValue(baseFrames);
    const { rerender } = renderHook(
      ({ nodes }: { nodes: Node[] }) => useWorkflowRunner({ baseFrames, nodes, edges: [] }),
      { initialProps: { nodes: [effectNode('effect', 0)] } },
    );

    act(() => vi.advanceTimersByTime(150));
    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);

    rerender({ nodes: [effectNode('effect', 200)] });
    act(() => vi.advanceTimersByTime(200));

    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);
  });

  it('holds the graph signature through a drag and rebuilds once the drag settles', () => {
    const baseFrames = [frame('base')];
    mocks.transformFramesForGraph.mockReturnValue(baseFrames);
    const { rerender } = renderHook(
      ({ nodes }: { nodes: Node[] }) => useWorkflowRunner({ baseFrames, nodes, edges: [] }),
      { initialProps: { nodes: [effectNode('effect')] } },
    );
    act(() => vi.advanceTimersByTime(150));
    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);

    // A node that arrives mid-drag (say from a collaborator) waits for the drag to end.
    const added = effectNode('added', 400);
    rerender({ nodes: [{ ...effectNode('effect', 50), dragging: true }, added] });
    act(() => vi.advanceTimersByTime(200));
    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);

    rerender({ nodes: [effectNode('effect', 60), added] });
    act(() => vi.advanceTimersByTime(150));
    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(2);
    expect(mocks.transformFramesForGraph.mock.calls[1]?.[1]).toEqual([
      effectNode('effect'),
      effectNode('added'),
    ]);
  });

  it('retains only workflow fields while panel content and edge chrome change', () => {
    const baseFrames = [frame('base')];
    mocks.transformFramesForGraph.mockReturnValue(baseFrames);
    const content = { largePanelState: 'old drawing' };
    const params = { speed: 2 };
    const node: Node = {
      ...effectNode('effect', 40),
      data: { effectId: 'reverse', effectData: params, runState: 'running', subDoc: content },
      style: { width: 500 },
    };
    const edge: Edge = {
      id: 'wire',
      source: 'effect',
      target: 'sink',
      data: { largeEdgeState: content },
    };
    const { rerender } = renderHook(
      ({ nodes, edges }: { nodes: Node[]; edges: Edge[] }) =>
        useWorkflowRunner({ baseFrames, nodes, edges }),
      { initialProps: { nodes: [node], edges: [edge] } },
    );
    act(() => vi.advanceTimersByTime(150));

    const workflowNodes = mocks.transformFramesForGraph.mock.calls[0]?.[1];
    const workflowEdges = mocks.transformFramesForGraph.mock.calls[0]?.[2];
    expect(workflowNodes).toEqual([
      {
        id: 'effect',
        type: 'effect',
        position: { x: 0, y: 0 },
        data: { effectId: 'reverse', effectData: params, runState: 'running' },
      },
    ]);
    expect(workflowEdges).toEqual([{ id: 'wire', source: 'effect', target: 'sink' }]);

    rerender({
      nodes: [{ ...node, data: { ...node.data, subDoc: { largePanelState: 'new drawing' } } }],
      edges: [{ ...edge, data: { largeEdgeState: 'new chrome' } }],
    });
    act(() => vi.advanceTimersByTime(200));
    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);
  });

  it('cancels pending work on cleanup without forcing a rebuild', () => {
    const baseFrames = [frame('base')];
    const { unmount } = renderHook(() =>
      useWorkflowRunner({ baseFrames, nodes: [effectNode('effect')], edges: [] }),
    );

    unmount();
    act(() => vi.runAllTimers());

    expect(mocks.transformFramesForGraph).not.toHaveBeenCalled();
    expect(mocks.generateTrace).not.toHaveBeenCalled();
  });

  it('releases replay frames and trace when the canvas runner unmounts', () => {
    const rebuiltFrames = [frame('rebuilt')];
    mocks.transformFramesForGraph.mockReturnValue(rebuiltFrames);
    const { unmount } = renderHook(() =>
      useWorkflowRunner({
        baseFrames: [frame('base')],
        nodes: [effectNode('effect')],
        edges: [],
        immediate: true,
      }),
    );
    expect(mocks.setTransformedFrames).toHaveBeenCalledWith(rebuiltFrames);
    expect(mocks.setTrace).toHaveBeenCalledWith('trace');

    unmount();
    expect(mocks.setTransformedFrames).toHaveBeenLastCalledWith([]);
    expect(mocks.setTrace).toHaveBeenLastCalledWith('');
    expect(mocks.setChainPaused).toHaveBeenLastCalledWith(false);
  });

  it('preserves the immediate rebuild mode without doing render-time work', () => {
    const baseFrames = [frame('base')];
    const rebuiltFrames = [frame('rebuilt')];
    mocks.transformFramesForGraph.mockReturnValue(rebuiltFrames);

    const { result } = renderHook(() =>
      useWorkflowRunner({
        baseFrames,
        nodes: [effectNode('effect')],
        edges: [],
        immediate: true,
      }),
    );

    expect(mocks.transformFramesForGraph).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(rebuiltFrames);
    expect(vi.getTimerCount()).toBe(0);
  });
});
