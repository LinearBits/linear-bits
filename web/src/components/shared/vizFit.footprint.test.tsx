/**
 * @vitest-environment happy-dom
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { VizFitBox } from './vizFit';

// happy-dom has no layout: boards report the size they are told to, and the fit
// box is a fixed 1000×500 slot. rAF and ResizeObserver are driven by hand.
const SLOT_W = 1000;
const SLOT_H = 500;
const rafQueue = new Map<number, FrameRequestCallback>();
let rafId = 0;

function flushFrames() {
  for (let pass = 0; pass < 10 && rafQueue.size > 0; pass++) {
    const callbacks = [...rafQueue.values()];
    rafQueue.clear();
    for (const callback of callbacks) callback(0);
  }
}

const saved = new Map<string, PropertyDescriptor | undefined>();
const sized = (key: 'w' | 'h') =>
  function (this: HTMLElement) {
    return Number(this.dataset[key] ?? 0);
  };
const slot = (size: number) =>
  function (this: HTMLElement) {
    return this.classList.contains('viz-fit-box') ? size : 0;
  };

beforeAll(() => {
  const getters = {
    scrollWidth: sized('w'),
    scrollHeight: sized('h'),
    clientWidth: slot(SLOT_W),
    clientHeight: slot(SLOT_H),
  };
  for (const [name, get] of Object.entries(getters)) {
    saved.set(name, Object.getOwnPropertyDescriptor(HTMLElement.prototype, name));
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get });
  }
});

afterAll(() => {
  for (const [name, descriptor] of saved) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, name, descriptor);
    else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
  }
});

beforeEach(() => {
  rafQueue.clear();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    rafQueue.set(++rafId, callback);
    return rafId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => rafQueue.delete(id));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

function Board({ w, h = 50 }: { w: number; h?: number }) {
  return <div className="board-area" data-w={w} data-h={h} />;
}

const stageWidth = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('.viz-fit-box__stage')?.style.width;
const hiddenCopies = (container: HTMLElement) =>
  container.querySelector('.viz-fit-box__footprint')?.childElementCount;

describe('VizFitBox footprint fit', () => {
  it("sizes the board to the run's widest frame, not the live one", () => {
    const { container } = render(
      <VizFitBox
        remeasureKey="0"
        footprint={{ key: 'run-a', frames: [<Board key={0} w={100} />, <Board key={1} w={400} />] }}
      >
        <Board w={100} />
      </VizFitBox>,
    );
    act(() => flushFrames());
    // 401px measured (scrollWidth + 1) at the 1.125 upscale step.
    expect(stageWidth(container)).toBe('452px');
  });

  it('drops the hidden copies once measured and keeps the size', () => {
    const { container, rerender } = render(
      <VizFitBox
        remeasureKey="0"
        footprint={{ key: 'run-a', frames: [<Board key={0} w={100} />, <Board key={1} w={400} />] }}
      >
        <Board w={100} />
      </VizFitBox>,
    );
    expect(hiddenCopies(container)).toBe(2);
    act(() => flushFrames());
    expect(hiddenCopies(container)).toBe(0);

    rerender(
      <VizFitBox
        remeasureKey="1"
        footprint={{ key: 'run-a', frames: [<Board key={0} w={100} />, <Board key={1} w={400} />] }}
      >
        <Board w={200} />
      </VizFitBox>,
    );
    act(() => flushFrames());
    expect(stageWidth(container)).toBe('452px');
  });

  it('measures a new run again', () => {
    const { container, rerender } = render(
      <VizFitBox
        remeasureKey="0"
        footprint={{ key: 'run-a', frames: [<Board key={0} w={100} />, <Board key={1} w={400} />] }}
      >
        <Board w={100} />
      </VizFitBox>,
    );
    act(() => flushFrames());

    rerender(
      <VizFitBox
        remeasureKey="0"
        footprint={{ key: 'run-b', frames: [<Board key={0} w={100} />, <Board key={1} w={800} />] }}
      >
        <Board w={100} />
      </VizFitBox>,
    );
    expect(hiddenCopies(container)).toBe(2);
    act(() => flushFrames());
    expect(stageWidth(container)).toBe('902px');
    expect(hiddenCopies(container)).toBe(0);
  });
});
