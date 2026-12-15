/**
 * @vitest-environment happy-dom
 *
 * Context-menu contracts for useCanvasStageMenus — in the interview console the
 * docked grid owns geometry, so the freeform Snap/Fill/Fit items must not show
 * (they would fight the re-dock), while Tidy stays wired to the caller's reset.
 */
import { renderHook } from '@testing-library/react';
import type { Node } from '@xyflow/react';
import { describe, expect, it, vi } from 'vitest';
import type { MenuItem } from '../ui';
import { useCanvasStageMenus } from './useCanvasStageMenus';

interface Menu {
  x: number;
  y: number;
  items: MenuItem[];
}

function setup(
  consoleMode: boolean,
  opts: { canModify?: boolean; wrapper?: HTMLDivElement | null; lock?: boolean } = {},
) {
  let menu: Menu | null = null;
  const reset = vi.fn();
  const fitView = vi.fn();
  const setNodes = vi.fn();
  const { result } = renderHook(() =>
    useCanvasStageMenus({
      wrapperRef: { current: opts.wrapper ?? null },
      focusNode: vi.fn(),
      fitView,
      reset,
      consoleMode,
      ...(opts.canModify === undefined ? {} : { canModify: opts.canModify }),
      lock: opts.lock ?? false,
      setLock: vi.fn(),
      setMenu: (m) => {
        menu = m;
      },
      setNodes,
      recolorNode: vi.fn(),
      minimizeNode: vi.fn(),
      removeNode: vi.fn(),
      toggleNodeLock: vi.fn(),
      onCanvasSnap: vi.fn(),
      onFillCanvas: vi.fn(),
    }),
  );
  return {
    result,
    labels: () => (menu?.items ?? []).map((i) => i.label),
    menu: () => menu,
    reset,
    setNodes,
  };
}

const event = { preventDefault: vi.fn(), clientX: 40, clientY: 40 } as unknown as React.MouseEvent;
const node = { id: 'n1', data: { kind: 'whiteboard', title: 'Board' } } as unknown as Node;

describe('useCanvasStageMenus — node menu', () => {
  it('offers freeform snap targets on the regular canvas', () => {
    const { result, labels } = setup(false);
    result.current.onNodeContextMenu(event, node);
    expect(labels()).toEqual(
      expect.arrayContaining(['Focus', 'Snap to left half', 'Snap to right half', 'Fill view']),
    );
  });

  it('hides snap targets in console mode but keeps panel actions (G21)', () => {
    const { result, labels } = setup(true);
    result.current.onNodeContextMenu(event, node);
    const items = labels();
    expect(items).not.toContain('Snap to left half');
    expect(items).not.toContain('Snap to right half');
    expect(items).not.toContain('Fill view');
    expect(items).toEqual(
      expect.arrayContaining(['Focus', 'Recolor', 'Minimize', 'Lock panel', 'Remove panel']),
    );
  });
});

describe('useCanvasStageMenus — pane menu', () => {
  it('offers the full freeform set on the regular canvas', () => {
    const { result, labels } = setup(false);
    result.current.onPaneContextMenu(event);
    expect(labels()).toEqual(['Fit view', 'Tidy layout', 'Fill canvas with panels', 'Lock canvas']);
  });

  it('keeps only Tidy + Lock in console mode, with Tidy calling reset (G21)', () => {
    const { result, labels, menu, reset } = setup(true);
    result.current.onPaneContextMenu(event);
    expect(labels()).toEqual(['Tidy layout', 'Lock canvas']);
    menu()!
      .items.find((i) => i.label === 'Tidy layout')!
      .onClick();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

describe('useCanvasStageMenus — read-only seat', () => {
  it('offers only Focus on a panel the seat may not edit', () => {
    const { result, labels } = setup(false, { canModify: false });
    result.current.onNodeContextMenu(event, node);
    expect(labels()).toEqual(['Focus']);
  });

  it('withholds layout mutations from the pane menu', () => {
    const { result, labels } = setup(false, { canModify: false });
    result.current.onPaneContextMenu(event);
    expect(labels()).toEqual(['Fit view', 'Lock canvas']);
  });
});

describe('useCanvasStageMenus — Cmd/Ctrl+A', () => {
  const pressSelectAll = (target: EventTarget) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'a', metaKey: true, bubbles: true, cancelable: true }),
    );

  it('selects every panel while the board has focus', () => {
    const wrapper = document.createElement('div');
    const inner = document.createElement('div');
    wrapper.appendChild(inner);
    document.body.appendChild(wrapper);
    const { setNodes } = setup(false, { wrapper });
    pressSelectAll(inner);
    expect(setNodes).toHaveBeenCalledTimes(1);
    wrapper.remove();
  });

  it('leaves select-all alone outside the board and on a locked canvas', () => {
    const wrapper = document.createElement('div');
    const outside = document.createElement('div');
    document.body.append(wrapper, outside);
    const { setNodes } = setup(false, { wrapper });
    pressSelectAll(outside);
    expect(setNodes).not.toHaveBeenCalled();
    const locked = setup(false, { wrapper, lock: true });
    pressSelectAll(wrapper);
    expect(locked.setNodes).not.toHaveBeenCalled();
    wrapper.remove();
    outside.remove();
  });
});
