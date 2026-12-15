/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, afterEach } from 'vitest';
import { act, render } from '@testing-library/react';
import { FlipFrame, MAX_FLIP_ELS } from './FlipFrame';

function FlipBoard({
  frameKey,
  resetKey,
  transition,
  count = 2,
  positions,
}: {
  frameKey: number | string;
  resetKey?: number | string;
  transition?: 'flip' | 'instant' | 'fade' | 'scale';
  count?: number;
  positions: Array<{ left: number; top: number }>;
}) {
  return (
    <FlipFrame
      frameKey={frameKey}
      {...(resetKey !== undefined ? { resetKey } : {})}
      {...(transition !== undefined ? { transition } : {})}
    >
      <div data-testid="root">
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            data-flip={`k${i}`}
            data-testid={`flip-${i}`}
            style={{
              position: 'absolute',
              left: positions[i]?.left ?? i * 10,
              top: positions[i]?.top ?? 0,
              width: 8,
              height: 8,
            }}
          />
        ))}
      </div>
    </FlipFrame>
  );
}

function mockRects(
  root: { left: number; top: number; width: number; height: number },
  els: Array<{ left: number; top: number }>,
) {
  const proto = HTMLElement.prototype as HTMLElement & {
    getBoundingClientRect: () => DOMRect;
  };
  const original = proto.getBoundingClientRect;
  const offsetLeftDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft');
  const offsetTopDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetTop');

  proto.getBoundingClientRect = function (this: HTMLElement) {
    if (!this.dataset?.flip) {
      return {
        x: root.left,
        y: root.top,
        left: root.left,
        top: root.top,
        right: root.left + root.width,
        bottom: root.top + root.height,
        width: root.width,
        height: root.height,
        toJSON() {
          return {};
        },
      } as DOMRect;
    }
    const idx = Number(String(this.dataset.flip).replace('k', ''));
    const p = els[idx] ?? { left: 0, top: 0 };
    return {
      x: root.left + p.left,
      y: root.top + p.top,
      left: root.left + p.left,
      top: root.top + p.top,
      right: root.left + p.left + 8,
      bottom: root.top + p.top + 8,
      width: 8,
      height: 8,
      toJSON() {
        return {};
      },
    } as DOMRect;
  };

  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
    configurable: true,
    get() {
      const element = this as HTMLElement;
      if (!element.dataset?.flip) return 0;
      const idx = Number(element.dataset.flip.replace('k', ''));
      return Number.isFinite(idx) ? (els[idx]?.left ?? 0) : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
    configurable: true,
    get() {
      const element = this as HTMLElement;
      if (!element.dataset?.flip) return 0;
      const idx = Number(element.dataset.flip.replace('k', ''));
      return Number.isFinite(idx) ? (els[idx]?.top ?? 0) : 0;
    },
  });

  return () => {
    proto.getBoundingClientRect = original;
    if (offsetLeftDesc) Object.defineProperty(HTMLElement.prototype, 'offsetLeft', offsetLeftDesc);
    if (offsetTopDesc) Object.defineProperty(HTMLElement.prototype, 'offsetTop', offsetTopDesc);
  };
}

describe('FlipFrame', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('skips morph when transition is instant', async () => {
    const restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 0, top: 0 },
      { left: 20, top: 0 },
    ]);
    const { rerender, container } = render(
      <FlipBoard
        frameKey={0}
        transition="instant"
        positions={[
          { left: 0, top: 0 },
          { left: 20, top: 0 },
        ]}
      />,
    );
    restore();
    const restore2 = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 40, top: 0 },
      { left: 60, top: 0 },
    ]);
    await act(async () => {
      rerender(
        <FlipBoard
          frameKey={1}
          transition="instant"
          positions={[
            { left: 40, top: 0 },
            { left: 60, top: 0 },
          ]}
        />,
      );
    });
    const movers = container.querySelectorAll<HTMLElement>('[data-flip]');
    for (const el of movers) {
      expect(el.style.transform).toBe('');
    }
    restore2();
  });

  it('skips morph when element count exceeds MAX_FLIP_ELS', async () => {
    const count = MAX_FLIP_ELS + 1;
    const positions = Array.from({ length: count }, (_, i) => ({ left: i, top: 0 }));
    const restore = mockRects({ left: 0, top: 0, width: 2000, height: 40 }, positions);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const before = window.__FLIP_SKIP_COUNT ?? 0;
    const { rerender, container } = render(
      <FlipBoard frameKey={0} count={count} positions={positions} />,
    );
    const moved = positions.map((p) => ({ left: p.left + 5, top: 0 }));
    restore();
    const restore2 = mockRects({ left: 0, top: 0, width: 2000, height: 40 }, moved);
    await act(async () => {
      rerender(<FlipBoard frameKey={1} count={count} positions={moved} />);
    });
    const movers = container.querySelectorAll<HTMLElement>('[data-flip]');
    expect(movers.length).toBe(count);
    for (const el of movers) {
      expect(el.style.transform).toBe('');
      expect(el.style.transition).toBe('');
    }
    expect((window.__FLIP_SKIP_COUNT ?? 0) >= before).toBe(true);
    restore2();
    warn.mockRestore();
  });

  it('measures natural layout offsets before applying the inverted transform', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
    const restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 0, top: 0 },
      { left: 20, top: 0 },
    ]);
    const { rerender, container } = render(
      <FlipBoard
        frameKey={0}
        positions={[
          { left: 0, top: 0 },
          { left: 20, top: 0 },
        ]}
      />,
    );
    restore();
    const restore2 = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 40, top: 0 },
      { left: 60, top: 0 },
    ]);
    await act(async () => {
      rerender(
        <FlipBoard
          frameKey={1}
          positions={[
            { left: 40, top: 0 },
            { left: 60, top: 0 },
          ]}
        />,
      );
      await Promise.resolve();
    });
    for (const el of container.querySelectorAll<HTMLElement>('[data-flip]')) {
      expect(el.style.transform).toBe('translate(-40px, 0px)');
    }
    restore2();
  });

  it('applies fade transition on the frame root instead of FLIP', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 0, top: 0 },
      { left: 20, top: 0 },
    ]);
    const { rerender, container } = render(
      <FlipBoard
        frameKey={0}
        transition="fade"
        positions={[
          { left: 0, top: 0 },
          { left: 20, top: 0 },
        ]}
      />,
    );
    restore();
    const restore2 = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 40, top: 0 },
      { left: 60, top: 0 },
    ]);
    await act(async () => {
      rerender(
        <FlipBoard
          frameKey={1}
          transition="fade"
          positions={[
            { left: 40, top: 0 },
            { left: 60, top: 0 },
          ]}
        />,
      );
      await Promise.resolve();
      vi.runAllTimers();
    });
    const frame = container.querySelector('.flip-frame') as HTMLElement;
    expect(frame.getAttribute('data-transition')).toBe('fade');
    expect(frame.style.opacity === '' || frame.style.opacity === '1').toBe(true);
    for (const el of container.querySelectorAll<HTMLElement>('[data-flip]')) {
      expect(el.style.transform).toBe('');
    }
    restore2();
  });

  it('clears position memory on resetKey so the next frame does not morph from stale coords', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
    let restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 0, top: 0 },
      { left: 20, top: 0 },
    ]);
    const { rerender, container } = render(
      <FlipBoard
        frameKey={0}
        resetKey="a"
        positions={[
          { left: 0, top: 0 },
          { left: 20, top: 0 },
        ]}
      />,
    );
    restore();

    restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 40, top: 0 },
      { left: 60, top: 0 },
    ]);
    await act(async () => {
      rerender(
        <FlipBoard
          frameKey={1}
          resetKey="a"
          positions={[
            { left: 40, top: 0 },
            { left: 60, top: 0 },
          ]}
        />,
      );
      await Promise.resolve();
      vi.runAllTimers();
    });
    restore();

    restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 0, top: 10 },
      { left: 20, top: 10 },
    ]);
    await act(async () => {
      rerender(
        <FlipBoard
          frameKey={2}
          resetKey="b"
          positions={[
            { left: 0, top: 10 },
            { left: 20, top: 10 },
          ]}
        />,
      );
      await Promise.resolve();
      vi.runAllTimers();
    });
    const movers = container.querySelectorAll<HTMLElement>('[data-flip]');
    for (const el of movers) {
      expect(el.style.transform === '' || el.style.transform === 'none').toBe(true);
    }
    restore();
  });

  it.each([
    ['a reset', { resetKey: 'b' }],
    ['a switch to instant', { transition: 'instant' as const }],
  ])('releases movers parked mid-morph on %s', async (_label, change) => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'],
    });
    const start = [
      { left: 0, top: 0 },
      { left: 20, top: 0 },
    ];
    const moved = [
      { left: 40, top: 0 },
      { left: 60, top: 0 },
    ];
    let restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, start);
    const { rerender, container } = render(
      <FlipBoard frameKey={0} resetKey="a" positions={start} />,
    );
    restore();

    restore = mockRects({ left: 0, top: 0, width: 100, height: 40 }, moved);
    // Sync act: an async act would let testing-library advance the fake timers
    // and run play() before the interruption this test is about.
    act(() => {
      rerender(<FlipBoard frameKey={1} resetKey="a" positions={moved} />);
    });
    // Inverted start transforms land in the microtask; play() has not run yet.
    await Promise.resolve();
    const mover = container.querySelector<HTMLElement>('[data-flip="k0"]')!;
    expect(mover.style.transform).toContain('translate');

    act(() => {
      rerender(<FlipBoard frameKey={1} resetKey="a" positions={moved} {...change} />);
    });
    await Promise.resolve();
    vi.runAllTimers();
    restore();
    expect(mover.style.transform).toBe('');
    expect(mover.style.transition).toBe('');
  });
});
