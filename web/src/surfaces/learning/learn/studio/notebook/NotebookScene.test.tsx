/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { InkReveal } from './NotebookScene';

describe('InkReveal', () => {
  const observers: Array<{
    cb: IntersectionObserverCallback;
    observe: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  beforeEach(() => {
    observers.length = 0;
    class TrackingIO {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
      constructor(cb: IntersectionObserverCallback) {
        observers.push({ cb, observe: this.observe, disconnect: this.disconnect });
      }
    }
    vi.stubGlobal('IntersectionObserver', TrackingIO);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      bottom: 200,
      right: 200,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('inks on mount when the figure is already in the viewport', async () => {
    const { container } = render(
      <InkReveal className="nb-circles-reveal">
        <span>diagram</span>
      </InkReveal>,
    );

    await waitFor(() => {
      expect(container.firstElementChild?.getAttribute('data-inked')).toBe('true');
    });
    expect(observers).toHaveLength(1);
    expect(observers[0]?.disconnect).toHaveBeenCalled();
  });

  it('inks from IntersectionObserver when the figure starts off-screen', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 2000,
      top: 2000,
      left: 0,
      bottom: 2200,
      right: 200,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    });

    const { container } = render(
      <InkReveal>
        <span>diagram</span>
      </InkReveal>,
    );

    expect(container.firstElementChild?.getAttribute('data-inked')).toBe('false');
    expect(observers).toHaveLength(1);

    act(() => {
      observers[0]?.cb(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        observers[0] as unknown as IntersectionObserver,
      );
    });

    await waitFor(() => {
      expect(container.firstElementChild?.getAttribute('data-inked')).toBe('true');
    });
  });

  it('keeps a stable observer across parent re-renders (no disconnect thrash)', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 2000,
      top: 2000,
      left: 0,
      bottom: 2200,
      right: 200,
      width: 200,
      height: 200,
      toJSON: () => ({}),
    });

    function Host() {
      const [n, setN] = useState(0);
      return (
        <div>
          <button tabIndex={0} type="button" onClick={() => setN((v) => v + 1)}>
            bump {n}
          </button>
          <InkReveal>
            <span>diagram</span>
          </InkReveal>
        </div>
      );
    }

    const { getByRole } = render(<Host />);
    expect(observers).toHaveLength(1);
    const first = observers[0];

    act(() => {
      getByRole('button').click();
      getByRole('button').click();
    });

    // Stable callback ref + effect: parent re-renders must not rebuild the observer.
    expect(observers).toHaveLength(1);
    expect(first?.disconnect).not.toHaveBeenCalled();
  });
});
