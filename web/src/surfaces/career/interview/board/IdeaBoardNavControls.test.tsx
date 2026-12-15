/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { IdeaBoardNavControls } from './IdeaBoardNavControls';
import { IdeaBoardArrangeMenu } from './IdeaBoardArrangeMenu';
import { useBoardFullWindow, type BoardFullWindow } from './useBoardFullWindow';
import type { BoardCamera } from './useIdeaBoardCamera';

afterEach(cleanup);

function camera(patch: Partial<BoardCamera> = {}): BoardCamera {
  return {
    moveTo: vi.fn(),
    fitRect: vi.fn(),
    fitAll: vi.fn(),
    fitSelection: vi.fn(() => true),
    zoomStep: vi.fn(),
    zoomToLevel: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    canBack: false,
    canForward: false,
    fly: vi.fn(),
    cancel: vi.fn(),
    cancelFlight: vi.fn(),
    ...patch,
  };
}

const fullWindow = (patch: Partial<BoardFullWindow> = {}): BoardFullWindow => ({
  on: false,
  fullscreen: false,
  toggle: vi.fn(),
  exit: vi.fn(),
  toggleFullscreen: vi.fn(),
  hint: false,
  ...patch,
});

function renderNav(props: Partial<Parameters<typeof IdeaBoardNavControls>[0]> = {}) {
  const all = {
    zoom: 1,
    min: 0.2,
    max: 1.8,
    onZoom: vi.fn(),
    camera: camera(),
    fullWindow: fullWindow(),
    snap: false,
    onToggleSnap: vi.fn(),
    hasSelection: false,
    ...props,
  };
  render(<IdeaBoardNavControls {...all} />);
  return all;
}

describe('IdeaBoardNavControls', () => {
  it('keeps a compact readout and puts zoom steps, slider and fit in its menu', () => {
    const props = renderNav({ zoom: 0.42 });
    expect(screen.queryByRole('button', { name: 'Zoom in' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Fit board to screen' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'View options' }));
    const slider = screen.getByRole('slider', { name: 'Zoom level' });
    expect(slider.getAttribute('aria-valuetext')).toBe('42%');
    fireEvent.change(slider, { target: { value: '55' } });
    expect(props.onZoom).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Zoom in' }));
    expect(props.camera.zoomStep).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Zoom out' }));
    expect(props.camera.zoomStep).toHaveBeenCalledWith(-1);
    fireEvent.click(screen.getByRole('menuitem', { name: /Fit board to screen/ }));
    expect(props.camera.fitAll).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Zoom 42%/ }));
    expect(props.camera.zoomToLevel).toHaveBeenCalledWith(1);
  });

  it('keeps view history, snap and full window in the zoom menu', () => {
    const props = renderNav({ camera: camera({ canBack: true }), snap: true });
    const trigger = screen.getByRole('button', { name: 'View options' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu', { name: 'View options' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Zoom to selection/ })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getByRole('menuitem', { name: /Next view/ })).toHaveProperty('disabled', true);
    expect(screen.getByRole('slider', { name: 'Zoom level' })).toBeTruthy();
    expect(
      screen.getByRole('menuitemcheckbox', { name: 'Snap to grid' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Full window' })).toBeTruthy();
    // Focus moves into the menu, and a pick hands it back to the trigger.
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Zoom out' }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Previous view/ }));
    expect(props.camera.back).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps menu keys away from the board and closes on Escape', () => {
    const onWindowKey = vi.fn();
    window.addEventListener('keydown', onWindowKey);
    renderNav({ hasSelection: true });
    fireEvent.click(screen.getByRole('button', { name: 'View options' }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'f' });
    expect(onWindowKey).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'View options' }));
    window.removeEventListener('keydown', onWindowKey);
  });

  it('switches full window from its own button', () => {
    const props = renderNav({ fullWindow: fullWindow({ on: true, hint: true }) });
    expect(screen.getByRole('status').textContent).toMatch(/Esc/);
    fireEvent.click(screen.getByRole('button', { name: 'View options' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Exit full window' }));
    expect(props.fullWindow.toggle).toHaveBeenCalled();
  });
});

describe('IdeaBoardArrangeMenu', () => {
  const items = [
    { id: 'a', rect: { x: 0, y: 0, width: 100, height: 60 } },
    { id: 'b', rect: { x: 150, y: 40, width: 100, height: 60 } },
  ];

  it('aligns from the menu; distribute needs three cards', () => {
    const onArrange = vi.fn();
    render(<IdeaBoardArrangeMenu items={() => items} onArrange={onArrange} />);
    const trigger = screen.getByRole('button', { name: 'Arrange selection' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menuitem', { name: /Distribute horizontally/ })).toHaveProperty(
      'disabled',
      true,
    );
    // Focus starts on the first row; arrows walk the enabled ones.
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Align left/ }));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Align center/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Align top/ }));
    expect(onArrange).toHaveBeenCalledWith(new Map([['b', { x: 150, y: 0 }]]));
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('opens on the page, outside the zoomed selection bar, inside the viewport', () => {
    render(
      <div className="idea-board__selection-bar" data-testid="bar">
        <IdeaBoardArrangeMenu items={() => items} onArrange={vi.fn()} />
      </div>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Arrange selection' }));
    const menu = screen.getByRole('menu', { name: 'Arrange' });
    expect(screen.getByTestId('bar').contains(menu)).toBe(false);
    expect(menu.parentElement).toBe(document.body);
    expect(parseFloat(menu.style.left)).toBeGreaterThanOrEqual(8);
    expect(parseFloat(menu.style.top)).toBeGreaterThanOrEqual(8);
  });

  it('answers the ⌥ keys and skips no-op arrangements', () => {
    const onArrange = vi.fn();
    render(<IdeaBoardArrangeMenu items={() => items} onArrange={onArrange} />);
    act(
      () => void window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', altKey: true })),
    );
    expect(onArrange).toHaveBeenCalledWith(new Map([['b', { x: 0, y: 40 }]]));
    onArrange.mockClear();
    const aligned = [items[0]!, { id: 'b', rect: { ...items[1]!.rect, x: 0 } }];
    cleanup();
    render(<IdeaBoardArrangeMenu items={() => aligned} onArrange={onArrange} />);
    act(
      () => void window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', altKey: true })),
    );
    expect(onArrange).not.toHaveBeenCalled();
  });

  it('leaves the ⌥ keys alone while the board is hidden or the key is taken', () => {
    const onArrange = vi.fn();
    render(
      <div className="idea-board idea-board--inactive" aria-hidden>
        <IdeaBoardArrangeMenu items={() => items} onArrange={onArrange} />
      </div>,
    );
    act(
      () => void window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', altKey: true })),
    );
    expect(onArrange).not.toHaveBeenCalled();
    cleanup();
    render(<IdeaBoardArrangeMenu items={() => items} onArrange={onArrange} />);
    const taken = new KeyboardEvent('keydown', { code: 'KeyA', altKey: true, cancelable: true });
    taken.preventDefault();
    act(() => void window.dispatchEvent(taken));
    expect(onArrange).not.toHaveBeenCalled();
  });
});

describe('useBoardFullWindow', () => {
  beforeEach(() => {
    sessionStorage.clear();
    delete document.documentElement.dataset.boardFullWindow;
  });

  it('toggles the page switch and remembers it for the session', () => {
    const { result, unmount } = renderHook(() =>
      useBoardFullWindow({ enabled: true, canExitOnEscape: () => true }),
    );
    expect(result.current.on).toBe(false);
    act(() => result.current.toggle());
    expect(result.current.on).toBe(true);
    expect(result.current.hint).toBe(true);
    expect(document.documentElement.dataset.boardFullWindow).toBe('');
    expect(sessionStorage.getItem('linear-pad:board-full-window')).toBe('on');
    // Leaving the board (Tools view, another page) puts the chrome back.
    unmount();
    expect(document.documentElement.dataset.boardFullWindow).toBeUndefined();
  });

  it('exits on Escape only when nothing else wants the key, and toggles on \\', () => {
    let free = false;
    const { result } = renderHook(() =>
      useBoardFullWindow({ enabled: true, canExitOnEscape: () => free }),
    );
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '\\' })));
    expect(result.current.on).toBe(true);
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(result.current.on).toBe(true);
    free = true;
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(result.current.on).toBe(false);
  });

  it('leaves real fullscreen when the board unmounts', () => {
    const exitFullscreen = vi.fn(async () => {});
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => document.documentElement,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exitFullscreen,
    });
    const { unmount } = renderHook(() =>
      useBoardFullWindow({ enabled: true, canExitOnEscape: () => true }),
    );
    unmount();
    expect(exitFullscreen).toHaveBeenCalledOnce();
    Reflect.deleteProperty(document, 'fullscreenElement');
    Reflect.deleteProperty(document, 'exitFullscreen');
  });

  it('ignores keys while disabled or typing', () => {
    const { result } = renderHook(() =>
      useBoardFullWindow({ enabled: false, canExitOnEscape: () => true }),
    );
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: '\\' })));
    expect(result.current.on).toBe(false);
    cleanup();
    const { result: live } = renderHook(() =>
      useBoardFullWindow({ enabled: true, canExitOnEscape: () => true }),
    );
    const input = document.createElement('textarea');
    document.body.append(input);
    act(() => void input.dispatchEvent(new KeyboardEvent('keydown', { key: '\\', bubbles: true })));
    expect(live.current.on).toBe(false);
    input.remove();
  });
});
