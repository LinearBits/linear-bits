/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  loadLayouts: vi.fn(),
  saveLayouts: vi.fn(),
  migrateLayouts: vi.fn(),
}));

vi.mock('@/store/canvas-layout', () => ({
  loadLayouts: mocks.loadLayouts,
  saveLayouts: mocks.saveLayouts,
}));
vi.mock('../layout/layoutMigration', () => ({ migrateLayouts: mocks.migrateLayouts }));

import { useCanvasLayoutPersistence } from './useCanvasLayoutPersistence';

describe('useCanvasLayoutPersistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadLayouts.mockReturnValue({
      'problem:visualize': {
        nodes: { panel: { x: 10, y: 20 } },
        removed: ['code'],
        removedEdges: [],
        viewport: { x: 0, y: 0, zoom: 1 },
      },
    });
    mocks.migrateLayouts.mockImplementation((layouts) => layouts);
  });

  it('loads and migrates saved layouts once while retaining edits across renders', () => {
    const { result, rerender } = renderHook(() => useCanvasLayoutPersistence());
    const firstLayoutRef = result.current.layoutRef;
    act(() => result.current.removedRef.current['problem:visualize']?.add('notes'));

    rerender();
    rerender();
    expect(mocks.loadLayouts).toHaveBeenCalledTimes(1);
    expect(mocks.migrateLayouts).toHaveBeenCalledTimes(1);
    expect(result.current.layoutRef).toBe(firstLayoutRef);
    expect(result.current.removedRef.current['problem:visualize']?.has('notes')).toBe(true);

    act(() => result.current.persist());
    expect(mocks.saveLayouts).toHaveBeenCalledWith(
      expect.objectContaining({
        'problem:visualize': expect.objectContaining({ removed: ['code', 'notes'] }),
      }),
    );
  });

  it("keeps another tab's newer layout for canvases this tab did not change", () => {
    let storage: Record<string, unknown> = {
      'x:visualize': { nodes: { panel: { x: 0, y: 0 } }, removed: [], removedEdges: [] },
      'y:visualize': { nodes: { panel: { x: 0, y: 0 } }, removed: [], removedEdges: [] },
    };
    mocks.loadLayouts.mockImplementation(() => storage);
    mocks.saveLayouts.mockImplementation((next: Record<string, unknown>) => {
      storage = next;
    });
    const tabA = renderHook(() => useCanvasLayoutPersistence()).result;
    const tabB = renderHook(() => useCanvasLayoutPersistence()).result;

    act(() => {
      tabB.current.layoutRef.current['x:visualize'] = { panel: { x: 300, y: 0 } } as never;
      tabB.current.persist();
    });
    act(() => {
      tabA.current.layoutRef.current['y:visualize'] = { panel: { x: 50, y: 0 } } as never;
      tabA.current.persist();
    });

    expect(storage['x:visualize']).toEqual(
      expect.objectContaining({ nodes: { panel: { x: 300, y: 0 } } }),
    );
    expect(storage['y:visualize']).toEqual(
      expect.objectContaining({ nodes: { panel: { x: 50, y: 0 } } }),
    );
  });
});
