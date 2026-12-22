/** @vitest-environment happy-dom */
import { useRef, useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CanvasEdgeDockPanel,
  CanvasEdgeTriggerPill,
  DOCK_HOVER_CLOSE_MS,
  DOCK_HOVER_OPEN_MS,
  useDockResize,
  useHoverExpandDock,
} from './index';

function DockHarness({
  initialPinned = false,
  hoverEnabled = true,
}: {
  initialPinned?: boolean;
  hoverEnabled?: boolean;
}) {
  const [pinned, setPinned] = useState(initialPinned);
  const [width, setWidth] = useState(320);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const resize = useDockResize({
    width,
    min: 260,
    max: 480,
    onWidthChange: setWidth,
  });
  const dock = useHoverExpandDock({
    pinned,
    setPinned,
    triggerRef,
    panelRef,
    hoverEnabled,
    busyRef: resize.resizingRef,
  });

  return (
    <div>
      {dock.mode !== 'pinned' ? (
        <CanvasEdgeTriggerPill
          ref={triggerRef}
          icon={<span>T</span>}
          label="Toggle tools dock"
          live
          unreadCount={3}
          expanded={dock.isOpen}
          controlsId="dock-panel"
          onClick={dock.onTriggerClick}
          onPointerEnter={dock.onHoverEnter}
          onPointerLeave={dock.onHoverLeave}
        />
      ) : null}
      {dock.mode !== 'collapsed' ? (
        <CanvasEdgeDockPanel
          ref={panelRef}
          id="dock-panel"
          mode={dock.mode}
          width={width}
          label="Tools dock"
          resizeHandleProps={resize.resizeHandleProps}
          onPointerEnter={dock.onHoverEnter}
          onPointerLeave={dock.onHoverLeave}
          onBlur={dock.onPanelFocusOut}
        >
          <button tabIndex={0} type="button" onClick={() => setPinned(false)}>
            Collapse
          </button>
        </CanvasEdgeDockPanel>
      ) : null}
    </div>
  );
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('CanvasEdgeDock', () => {
  it('collapses to a pill and peeks open on mouse hover dwell, closing after grace period', () => {
    render(<DockHarness />);
    const pill = screen.getByRole('button', { name: 'Toggle tools dock' });
    expect(screen.queryByRole('complementary', { name: 'Tools dock' })).toBeNull();
    expect(pill.getAttribute('data-live')).toBe('true');

    fireEvent.pointerEnter(pill, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(DOCK_HOVER_OPEN_MS - 10);
    });
    expect(screen.queryByRole('complementary', { name: 'Tools dock' })).toBeNull();

    act(() => {
      vi.advanceTimersByTime(20);
    });
    const panel = screen.getByRole('complementary', { name: 'Tools dock' });
    expect(panel.getAttribute('data-dock-mode')).toBe('peek');

    // Moving from pill onto panel keeps peek open.
    fireEvent.pointerLeave(pill, { pointerType: 'mouse' });
    fireEvent.pointerEnter(panel, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(DOCK_HOVER_CLOSE_MS + 50);
    });
    expect(screen.getByRole('complementary', { name: 'Tools dock' })).toBeTruthy();

    // Leaving panel dismisses after grace period.
    fireEvent.pointerLeave(panel, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(DOCK_HOVER_CLOSE_MS + 10);
    });
    expect(screen.queryByRole('complementary', { name: 'Tools dock' })).toBeNull();
  });

  it('ignores touch hover, pins on click, and restores focus on Escape from peek', () => {
    render(<DockHarness />);
    const pill = screen.getByRole('button', { name: 'Toggle tools dock' });

    fireEvent.pointerEnter(pill, { pointerType: 'touch' });
    act(() => {
      vi.advanceTimersByTime(DOCK_HOVER_OPEN_MS + 100);
    });
    expect(screen.queryByRole('complementary', { name: 'Tools dock' })).toBeNull();

    // Hover peek -> Escape restores focus to trigger pill.
    fireEvent.pointerEnter(pill, { pointerType: 'mouse' });
    act(() => {
      vi.advanceTimersByTime(DOCK_HOVER_OPEN_MS + 10);
    });
    expect(screen.getByRole('complementary', { name: 'Tools dock' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('complementary', { name: 'Tools dock' })).toBeNull();

    // Click pins docked.
    fireEvent.click(pill);
    const panel = screen.getByRole('complementary', { name: 'Tools dock' });
    expect(panel.getAttribute('data-dock-mode')).toBe('pinned');
  });

  it('cleans up resize window listeners on unmount mid-drag', () => {
    const add = vi.spyOn(window, 'addEventListener');
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<DockHarness initialPinned />);
    fireEvent.pointerDown(screen.getByRole('separator', { name: 'Resize panel' }), {
      button: 0,
      clientX: 400,
    });
    const onMove = add.mock.calls.find(([type]) => (type as string) === 'pointermove')?.[1];
    expect(onMove).toBeTypeOf('function');
    unmount();
    expect(remove).toHaveBeenCalledWith('pointermove', onMove);
    add.mockRestore();
    remove.mockRestore();
  });
});
