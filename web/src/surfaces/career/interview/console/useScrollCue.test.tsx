/**
 * @vitest-environment happy-dom
 */
import { useRef, type RefObject } from 'react';
import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useScrollCue } from './useScrollCue';

/** happy-dom reports 0 for every layout box, so the scroll geometry is stubbed. */
function sizeEl(el: HTMLElement, scrollHeight: number, clientHeight: number, scrollTop = 0) {
  Object.defineProperty(el, 'scrollHeight', { value: scrollHeight, configurable: true });
  Object.defineProperty(el, 'clientHeight', { value: clientHeight, configurable: true });
  Object.defineProperty(el, 'scrollTop', { value: scrollTop, writable: true, configurable: true });
}

function Harness({ scrollHeight, clientHeight }: { scrollHeight: number; clientHeight: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  return (
    <>
      {/* A callback ref sizes the node before useScrollCue's effect runs, so the
          mount-time measurement — the whole point of the hook — is what is
          asserted, not just the scroll handler. */}
      <div
        ref={(node) => {
          ref.current = node;
          if (node) sizeEl(node, scrollHeight, clientHeight);
        }}
        data-testid="scroller"
      >
        <p>body</p>
      </div>
      <Cue elRef={ref} />
    </>
  );
}

function Cue({ elRef }: { elRef: RefObject<HTMLDivElement | null> }) {
  useScrollCue(elRef);
  return null;
}

/** Mounts a scroller already sized, so the assertion covers the mount-time sync. */
function renderScroller(scrollHeight: number, clientHeight: number) {
  const view = render(<Harness scrollHeight={scrollHeight} clientHeight={clientHeight} />);
  return view.getByTestId('scroller');
}

async function flushFrame() {
  await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}

describe('useScrollCue', () => {
  it('marks the bottom edge on mount, before any scroll happens', async () => {
    const el = renderScroller(300, 150);
    await flushFrame();
    expect(el.dataset.scrollCue).toBe('bottom');
  });

  it('marks nothing when the content fits', async () => {
    const el = renderScroller(140, 150);
    await flushFrame();
    expect(el.dataset.scrollCue).toBe('none');
  });

  it('marks both edges mid-scroll and only the top at the end', async () => {
    const el = renderScroller(300, 150);
    el.scrollTop = 60;
    act(() => {
      el.dispatchEvent(new Event('scroll'));
    });
    await flushFrame();
    expect(el.dataset.scrollCue).toBe('both');

    el.scrollTop = 150;
    act(() => {
      el.dispatchEvent(new Event('scroll'));
    });
    await flushFrame();
    expect(el.dataset.scrollCue).toBe('top');
  });

  it('ignores a sub-pixel remainder on a container that is exactly full', async () => {
    const el = renderScroller(150.4, 150);
    await flushFrame();
    expect(el.dataset.scrollCue).toBe('none');
  });

  it('marks the edges of a sideways scroller on its own attribute', async () => {
    function Wide() {
      const ref = useRef<HTMLDivElement | null>(null);
      return (
        <>
          <div
            ref={(node) => {
              ref.current = node;
              if (!node) return;
              Object.defineProperty(node, 'scrollWidth', { value: 600, configurable: true });
              Object.defineProperty(node, 'clientWidth', { value: 375, configurable: true });
              Object.defineProperty(node, 'scrollLeft', {
                value: 0,
                writable: true,
                configurable: true,
              });
            }}
            data-testid="bar"
          >
            <p>controls</p>
          </div>
          <XCue elRef={ref} />
        </>
      );
    }
    const el = render(<Wide />).getByTestId('bar');
    await flushFrame();
    expect(el.dataset.scrollCueX).toBe('end');
    expect(el.dataset.scrollCue).toBeUndefined();

    el.scrollLeft = 100;
    act(() => {
      el.dispatchEvent(new Event('scroll'));
    });
    await flushFrame();
    expect(el.dataset.scrollCueX).toBe('both');

    el.scrollLeft = 225;
    act(() => {
      el.dispatchEvent(new Event('scroll'));
    });
    await flushFrame();
    expect(el.dataset.scrollCueX).toBe('start');
  });
});

function XCue({ elRef }: { elRef: RefObject<HTMLDivElement | null> }) {
  useScrollCue(elRef, 'x');
  return null;
}
