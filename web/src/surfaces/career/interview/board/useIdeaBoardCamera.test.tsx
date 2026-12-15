/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { useRef, useState } from 'react';
import type { Rect } from './ideaBoardGeometry';
import type { Viewport } from './ideaBoardCamera';
import { useIdeaBoardCamera, type BoardCamera } from './useIdeaBoardCamera';

afterEach(cleanup);

function setup({
  content = [{ x: 0, y: 0, width: 400, height: 200 }],
  selection = [] as Rect[],
  start = { x: 0, y: 0, zoom: 1 },
  reducedMotion = true,
}: { content?: Rect[]; selection?: Rect[]; start?: Viewport; reducedMotion?: boolean } = {}) {
  const seen: Viewport[] = [];
  let camera: BoardCamera | null = null;
  let current: () => Viewport = () => start;
  const abortGesture = vi.fn();
  function Harness() {
    const stageRef = useRef<HTMLDivElement>(null);
    const [view, setView] = useState<Viewport>(start);
    const viewportRef = useRef(view);
    viewportRef.current = view;
    current = () => viewportRef.current;
    camera = useIdeaBoardCamera({
      stageRef,
      viewportRef,
      setViewport: (next) => {
        seen.push(next);
        setView(next);
      },
      minZoom: 0.2,
      maxZoom: 1.8,
      farZoom: 0.55,
      enabled: true,
      reducedMotion,
      isPresenting: () => false,
      contentRects: () => content,
      selectionRects: () => selection,
      rectOfElement: (element) =>
        element.getAttribute('data-note-id') === 'n1'
          ? { x: 1000, y: 1000, width: 200, height: 100 }
          : null,
      abortGesture,
    });
    return (
      <div ref={stageRef} className="idea-board__stage" data-testid="stage">
        <div data-note-id="n1">card</div>
      </div>
    );
  }
  const utils = render(<Harness />);
  const stage = utils.getByTestId('stage');
  // happy-dom has no layout: give the stage a size.
  stage.getBoundingClientRect = () =>
    ({
      left: 0,
      top: 0,
      right: 1000,
      bottom: 600,
      width: 1000,
      height: 600,
      x: 0,
      y: 0,
    }) as DOMRect;
  return {
    stage,
    seen,
    camera: () => camera!,
    view: () => current(),
    abortGesture,
    unmount: utils.unmount,
  };
}

const wheel = (init: WheelEventInit) => {
  const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, ...init });
  // happy-dom drops modifier keys and coordinates from WheelEvent's init.
  for (const [key, value] of Object.entries(init)) Object.defineProperty(event, key, { value });
  return event;
};

describe('useIdeaBoardCamera', () => {
  it('stops a glide in flight when the board unmounts', async () => {
    const { camera, seen, unmount } = setup({ reducedMotion: false });
    act(() => camera().fly({ x: -800, y: -400, zoom: 1.4 }));
    const cancelFrame = vi.spyOn(window, 'cancelAnimationFrame');
    unmount();
    expect(cancelFrame).toHaveBeenCalled();
    const landed = seen.length;
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(seen.length).toBe(landed);
    cancelFrame.mockRestore();
  });

  it('pans on a two-finger scroll and stops the page from scrolling', () => {
    const { stage, view } = setup();
    const event = wheel({ deltaX: 30, deltaY: 50 });
    act(() => void stage.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(view()).toEqual({ x: -30, y: -50, zoom: 1 });
  });

  it('zooms at the cursor on a trackpad pinch and sticks at 100%', () => {
    const { stage, view } = setup({ start: { x: 0, y: 0, zoom: 0.9 } });
    act(
      () =>
        void stage.dispatchEvent(wheel({ deltaY: -12, ctrlKey: true, clientX: 200, clientY: 100 })),
    );
    // 0.9 × e^0.12 ≈ 1.01 crosses 100%: it lands exactly on 1.
    expect(view().zoom).toBe(1);
    // The world point under the cursor stayed put.
    expect((200 - view().x) / view().zoom).toBeCloseTo(200 / 0.9);
    act(
      () =>
        void stage.dispatchEvent(wheel({ deltaY: -2, ctrlKey: true, clientX: 200, clientY: 100 })),
    );
    expect(view().zoom).toBe(1);
    act(
      () =>
        void stage.dispatchEvent(wheel({ deltaY: -10, ctrlKey: true, clientX: 200, clientY: 100 })),
    );
    expect(view().zoom).toBeGreaterThan(1.05);
  });

  it('fits everything, zooms to the selection and steps zoom stops', () => {
    const selection = [{ x: 500, y: 500, width: 100, height: 100 }];
    const { camera, view } = setup({ selection });
    act(() => camera().fitAll());
    // 400×200 content in a 1000×600 stage (24px pad) is capped at 1.3.
    expect(view().zoom).toBeCloseTo(1.3);
    act(() => void camera().fitSelection());
    expect(view().zoom).toBe(1.5);
    act(() => camera().zoomToLevel(1));
    expect(view().zoom).toBe(1);
    act(() => camera().zoomStep(1));
    expect(view().zoom).toBe(1.25);
    act(() => camera().zoomStep(-1));
    expect(view().zoom).toBe(1);
  });

  it('goes back and forward between viewpoints, also from the keyboard', () => {
    const { camera, view } = setup();
    const start = view();
    act(() => camera().fitAll());
    const fitted = view();
    expect(camera().canBack).toBe(true);
    act(
      () =>
        void window.dispatchEvent(new KeyboardEvent('keydown', { key: '[', code: 'BracketLeft' })),
    );
    expect(view()).toEqual(start);
    expect(camera().canForward).toBe(true);
    act(
      () =>
        void window.dispatchEvent(new KeyboardEvent('keydown', { key: ']', code: 'BracketRight' })),
    );
    expect(view()).toEqual(fitted);
  });

  it('handles ⇧0 / ⇧1 / ⇧2, but not while typing', () => {
    const { view } = setup({ start: { x: 0, y: 0, zoom: 0.5 } });
    act(
      () =>
        void window.dispatchEvent(
          new KeyboardEvent('keydown', { key: ')', code: 'Digit0', shiftKey: true }),
        ),
    );
    expect(view().zoom).toBe(1);
    const input = document.createElement('input');
    document.body.append(input);
    act(
      () =>
        void input.dispatchEvent(
          new KeyboardEvent('keydown', { key: '!', code: 'Digit1', shiftKey: true, bubbles: true }),
        ),
    );
    expect(view().zoom).toBe(1);
    input.remove();
    // Nothing selected: ⇧2 leaves the view alone.
    act(
      () =>
        void window.dispatchEvent(
          new KeyboardEvent('keydown', { key: '@', code: 'Digit2', shiftKey: true }),
        ),
    );
    expect(view().zoom).toBe(1);
  });

  it('double-click on a far-out card zooms to it', () => {
    const { stage, view } = setup({ start: { x: 0, y: 0, zoom: 0.3 } });
    const card = stage.querySelector('[data-note-id="n1"]')!;
    act(
      () =>
        void card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true })),
    );
    expect(view().zoom).toBe(1);
    const centreX = (1000 + 100) * view().zoom + view().x;
    expect(centreX).toBeCloseTo(500);
  });

  it('a second finger turns a touch drag into a pinch', () => {
    const { stage, view, abortGesture } = setup();
    const touch = (type: string, id: number, x: number, y: number) =>
      new PointerEvent(type, {
        pointerId: id,
        pointerType: 'touch',
        clientX: x,
        clientY: y,
        bubbles: true,
      });
    act(() => void stage.dispatchEvent(touch('pointerdown', 1, 400, 300)));
    act(() => void stage.dispatchEvent(touch('pointerdown', 2, 600, 300)));
    expect(abortGesture).toHaveBeenCalledTimes(1);
    act(() => void window.dispatchEvent(touch('pointermove', 2, 800, 300)));
    // Fingers twice as far apart: twice the zoom, the midpoint's world point follows.
    expect(view().zoom).toBeCloseTo(1.8);
    act(() => void window.dispatchEvent(touch('pointerup', 2, 800, 300)));
    act(() => void window.dispatchEvent(touch('pointerup', 1, 400, 300)));
  });
});
