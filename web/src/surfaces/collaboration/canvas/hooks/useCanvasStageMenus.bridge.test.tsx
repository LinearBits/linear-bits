/**
 * @vitest-environment happy-dom
 *
 * "Remove, keep connections" (React Flow's delete-middle-node pattern): offered
 * only for an editable, unlocked panel that sits in the middle of a flow.
 */
import { renderHook } from '@testing-library/react';
import type { Node } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../ui';
import { useCanvasStageMenus } from './useCanvasStageMenus';

const event = { preventDefault: vi.fn(), clientX: 40, clientY: 40 } as unknown as React.MouseEvent;
const panel = (locked = false) =>
  ({ id: 'mid', data: { kind: 'trace', title: 'Trace', locked } }) as unknown as Node;

function open({
  bridgeable,
  canModify = true,
  locked = false,
  withAction = true,
}: {
  bridgeable: boolean;
  canModify?: boolean;
  locked?: boolean;
  withAction?: boolean;
}) {
  let items: MenuItem[] = [];
  const removeNodeKeepingFlow = vi.fn();
  const { result } = renderHook(() =>
    useCanvasStageMenus({
      wrapperRef: { current: null },
      focusNode: vi.fn(),
      fitView: vi.fn(),
      reset: vi.fn(),
      canModify,
      lock: false,
      setLock: vi.fn(),
      setMenu: (m) => {
        items = m?.items ?? [];
      },
      setNodes: vi.fn(),
      recolorNode: vi.fn(),
      minimizeNode: vi.fn(),
      removeNode: vi.fn(),
      ...(withAction ? { removeNodeKeepingFlow, canBridge: () => bridgeable } : {}),
      toggleNodeLock: vi.fn(),
      onCanvasSnap: vi.fn(),
      onFillCanvas: vi.fn(),
    }),
  );
  result.current.onNodeContextMenu(event, panel(locked));
  return { items, removeNodeKeepingFlow };
}

const LABEL = 'Remove, keep connections';

describe('useCanvasStageMenus — remove and keep the flow', () => {
  it('offers it for a panel with wires in and out, and runs it on that panel', () => {
    const { items, removeNodeKeepingFlow } = open({ bridgeable: true });
    const item = items.find((i) => i.label === LABEL);
    expect(item).toBeDefined();
    item!.onClick?.();
    expect(removeNodeKeepingFlow).toHaveBeenCalledWith('mid');
  });

  it('withholds it for an end-of-flow panel, a locked panel, a read-only seat, or no handler', () => {
    const labels = (o: Parameters<typeof open>[0]) => open(o).items.map((i) => i.label);
    expect(labels({ bridgeable: false })).not.toContain(LABEL);
    expect(labels({ bridgeable: true, locked: true })).not.toContain(LABEL);
    expect(labels({ bridgeable: true, canModify: false })).not.toContain(LABEL);
    expect(labels({ bridgeable: true, withAction: false })).not.toContain(LABEL);
    expect(labels({ bridgeable: true })).toContain('Remove panel');
  });
});
