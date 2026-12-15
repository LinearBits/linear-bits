// @vitest-environment happy-dom
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  BoardNodeIdProvider,
  BoardProvider,
  useBoard,
  useBoardNodeId,
  useBoardStore,
  type BoardInstance,
} from './boardKit';

let api: BoardInstance | null = null;

function Probe() {
  api = useBoard();
  const count = useBoardStore((s) => s.nodes.length);
  const nodeId = useBoardNodeId();
  return (
    <span data-testid="probe">
      {count}:{nodeId ?? 'none'}
    </span>
  );
}

describe('board kit', () => {
  it('serves the board API, store selectors and node identity without React Flow', async () => {
    render(
      <BoardProvider>
        <BoardNodeIdProvider id="collab-code">
          <Probe />
        </BoardNodeIdProvider>
      </BoardProvider>,
    );
    expect(screen.getByTestId('probe').textContent).toBe('0:collab-code');
    act(() => {
      api!.setNodes([{ id: 'collab-code', position: { x: 0, y: 0 }, data: {} }]);
    });
    expect(screen.getByTestId('probe').textContent).toBe('1:collab-code');
    expect(api!.getNode('collab-code')?.id).toBe('collab-code');
    expect(api!.getViewport()).toEqual({ x: 0, y: 0, zoom: 1 });
    await expect(api!.fitView()).resolves.toBe(true);
  });

  it('re-runs a selector that closes over a value from an earlier selector', () => {
    function Selected() {
      api = useBoard();
      const selectedId = useBoardStore((s) => s.nodes.find((n) => n.selected)?.id ?? null);
      const label = useBoardStore((s) =>
        selectedId ? String(s.nodes.find((n) => n.id === selectedId)?.data.label ?? '') : 'none',
      );
      return <span data-testid="selected">{label}</span>;
    }
    render(
      <BoardProvider>
        <Selected />
      </BoardProvider>,
    );
    expect(screen.getByTestId('selected').textContent).toBe('none');
    act(() => {
      api!.setNodes([
        { id: 'a', position: { x: 0, y: 0 }, data: { label: 'Alpha' }, selected: true },
      ]);
    });
    expect(screen.getByTestId('selected').textContent).toBe('Alpha');
  });
});
