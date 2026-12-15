/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { useCanvasKeyboardShortcuts } from './useCanvasKeyboardShortcuts';

const selected = { id: 'n', position: { x: 0, y: 0 }, selected: true, data: {} } as PanelFlowNode;

function setup(nodes: PanelFlowNode[] = [selected]) {
  const setNodes = vi.fn();
  const fitView = vi.fn();
  renderHook(() =>
    useCanvasKeyboardShortcuts({
      fitView,
      undo: vi.fn(),
      redo: vi.fn(),
      toggleFocusCanvas: vi.fn(),
      nodesRef: { current: nodes },
      setNodes,
    }),
  );
  return { setNodes, fitView };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('useCanvasKeyboardShortcuts', () => {
  it('nudges the selected panel from a plain target', () => {
    const { setNodes } = setup();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(setNodes).toHaveBeenCalledTimes(1);
  });

  it('never nudges a locked panel, even when it is selected', () => {
    const locked = { ...selected, data: { locked: true } } as PanelFlowNode;
    const { setNodes } = setup([locked]);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('never nudges a panel its node holds still', () => {
    const pinned = { ...selected, draggable: false } as PanelFlowNode;
    const { setNodes } = setup([pinned]);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('leaves arrow keys to a focused slider inside the panel', () => {
    const { setNodes } = setup();
    const slider = document.createElement('div');
    slider.setAttribute('role', 'slider');
    document.body.appendChild(slider);
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(setNodes).not.toHaveBeenCalled();
  });

  it('leaves every shortcut to a dialog open over the board', () => {
    const { setNodes, fitView } = setup();
    const dialog = document.createElement('div');
    dialog.setAttribute('aria-modal', 'true');
    const button = document.createElement('button');
    dialog.appendChild(button);
    document.body.appendChild(dialog);
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', bubbles: true }));
    expect(setNodes).not.toHaveBeenCalled();
    expect(fitView).not.toHaveBeenCalled();
  });

  it('does not zoom-to-fit on a key another handler already consumed', () => {
    const { fitView } = setup();
    const ev = new KeyboardEvent('keydown', { key: 'z', bubbles: true, cancelable: true });
    ev.preventDefault();
    document.body.dispatchEvent(ev);
    expect(fitView).not.toHaveBeenCalled();
  });

  it('switches between the Select (V) and Hand (H) tools outside text fields', () => {
    const setHandTool = vi.fn();
    renderHook(() =>
      useCanvasKeyboardShortcuts({
        fitView: vi.fn(),
        undo: vi.fn(),
        redo: vi.fn(),
        toggleFocusCanvas: vi.fn(),
        nodesRef: { current: [] },
        setHandTool,
      }),
    );
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));
    expect(setHandTool.mock.calls).toEqual([[true], [false]]);

    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', bubbles: true }));
    expect(setHandTool).toHaveBeenCalledTimes(2);
  });
});
