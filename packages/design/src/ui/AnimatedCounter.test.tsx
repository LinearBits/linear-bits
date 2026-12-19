// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimatedCounter, easeOutCubic, interpolateCounter } from './AnimatedCounter';

function mockReducedMotion(reduce: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: reduce && query.includes('reduce'),
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

const visible = (c: HTMLElement) => c.querySelector('[aria-hidden="true"]')?.textContent;
const spoken = (c: HTMLElement) => c.querySelector('.sr-only')?.textContent;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('interpolateCounter / easeOutCubic', () => {
  it('interpolates linearly and clamps progress', () => {
    expect(interpolateCounter(0, 100, 0.25)).toBe(25);
    expect(interpolateCounter(10, 0, 0.5)).toBe(5);
    expect(interpolateCounter(0, 100, -1)).toBe(0);
    expect(interpolateCounter(0, 100, 2)).toBe(100);
    expect(interpolateCounter(0, 100, Number.NaN)).toBe(0);
  });

  it('eases out (ahead of linear mid-way) and hits the endpoints', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875);
  });
});

describe('AnimatedCounter', () => {
  it('renders the value immediately on mount with tabular numbers', () => {
    const { container } = render(<AnimatedCounter value={1234} locale="en-US" />);
    expect(visible(container)).toBe('1,234');
    expect(spoken(container)).toBe('1,234');
    expect((container.firstElementChild as HTMLElement).className).toContain('tabular-nums');
  });

  it('tweens to a new value while exposing only the final value to assistive tech', async () => {
    mockReducedMotion(false);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const { container, rerender } = render(
      <AnimatedCounter value={0} durationMs={400} locale="en-US" />,
    );
    rerender(<AnimatedCounter value={100} durationMs={400} locale="en-US" />);
    expect(spoken(container)).toBe('100');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    const mid = Number(visible(container));
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(100);
    expect((container.firstElementChild as HTMLElement).dataset.animating).toBe('true');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(visible(container)).toBe('100');
    expect((container.firstElementChild as HTMLElement).dataset.animating).toBeUndefined();
  });

  it('jumps immediately under reduced motion', () => {
    mockReducedMotion(true);
    const { container, rerender } = render(<AnimatedCounter value={5} />);
    rerender(<AnimatedCounter value={50} />);
    expect(visible(container)).toBe('50');
  });

  it('accepts Intl options and formatter functions', () => {
    const { container, rerender } = render(
      <AnimatedCounter
        value={0.5}
        locale="en-US"
        format={{ style: 'percent', maximumFractionDigits: 0 }}
      />,
    );
    expect(visible(container)).toBe('50%');
    rerender(<AnimatedCounter value={3} format={(n) => `${n.toFixed(1)} pts`} />);
    expect(spoken(container)).toBe('3.0 pts');
  });

  it('keeps decimals of a fractional target by default', () => {
    const { container } = render(<AnimatedCounter value={2.75} locale="en-US" durationMs={0} />);
    expect(visible(container)).toBe('2.75');
  });
});
