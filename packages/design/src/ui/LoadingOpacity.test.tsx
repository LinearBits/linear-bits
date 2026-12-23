// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { LoadingOpacity, ShimmerLine } from './LoadingOpacity';

afterEach(cleanup);

describe('LoadingOpacity', () => {
  it('dims and marks busy while loading, and restores afterwards', () => {
    const { rerender } = render(
      <LoadingOpacity loading data-testid="wrap">
        <button tabIndex={0} type="button">
          Row
        </button>
      </LoadingOpacity>,
    );
    const wrap = screen.getByTestId('wrap');
    expect(wrap.getAttribute('aria-busy')).toBe('true');
    expect(wrap.className).toContain('opacity-50');
    expect(wrap.className).toContain('motion-safe:transition-opacity');
    expect(wrap.hasAttribute('inert')).toBe(false);
    rerender(
      <LoadingOpacity loading={false} data-testid="wrap">
        <button tabIndex={0} type="button">
          Row
        </button>
      </LoadingOpacity>,
    );
    expect(wrap.getAttribute('aria-busy')).toBeNull();
    expect(wrap.className).toContain('opacity-100');
  });

  it('makes content inert only while loading when requested, and forwards the ref', () => {
    const ref = createRef<HTMLDivElement>();
    const { rerender } = render(
      <LoadingOpacity ref={ref} loading inert dimClassName="opacity-30">
        <span>Body</span>
      </LoadingOpacity>,
    );
    expect(ref.current?.hasAttribute('inert')).toBe(true);
    expect(ref.current?.className).toContain('opacity-30');
    expect(ref.current?.className).toContain('pointer-events-none');
    rerender(
      <LoadingOpacity ref={ref} loading={false} inert>
        <span>Body</span>
      </LoadingOpacity>,
    );
    expect(ref.current?.hasAttribute('inert')).toBe(false);
  });
});

describe('ShimmerLine', () => {
  it('is a labelled indeterminate progress bar with a motion-safe sweep', () => {
    const { container } = render(<ShimmerLine label="Refreshing logs" />);
    const bar = screen.getByRole('progressbar', { name: 'Refreshing logs' });
    expect(bar.getAttribute('aria-valuenow')).toBeNull();
    const sweep = container.querySelector('[data-part="bar"]') as HTMLElement;
    expect(sweep.className).toContain('motion-safe:animate-shimmer-x');
  });

  it('renders nothing when inactive unless reserving space', () => {
    const { container, rerender } = render(<ShimmerLine active={false} />);
    expect(container.firstChild).toBeNull();
    rerender(<ShimmerLine active={false} reserveSpace />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect((container.firstElementChild as HTMLElement).getAttribute('aria-hidden')).toBe('true');
  });
});
