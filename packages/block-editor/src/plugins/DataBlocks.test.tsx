/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MetricsBlock, ProgressBlock } from './DataBlocks';
import { RatingBlock } from './InteractiveBlocks';
import type { Block } from '../types';

afterEach(cleanup);

function Host() {
  const [block, setBlock] = useState<Block>({
    id: 'm1',
    type: 'metrics',
    content: '',
    props: { metrics: [{ label: 'Views', value: '1', change: '', icon: 'eye' }] },
  });
  return (
    <MetricsBlock block={block} onUpdate={(updates) => setBlock((b) => ({ ...b, ...updates }))} />
  );
}

describe('metrics block', () => {
  it('keeps the same label input, and its focus, while the label is typed', () => {
    render(<Host />);
    const label = screen.getByDisplayValue('Views');
    label.focus();
    fireEvent.change(label, { target: { value: 'Views today' } });
    expect(screen.getByDisplayValue('Views today')).toBe(label);
    expect(document.activeElement).toBe(label);
  });
});

describe('blocks drawn from stored numbers', () => {
  const block = (type: string, props: Record<string, unknown>): Block => ({
    id: `${type}-1`,
    type,
    content: '',
    props,
  });

  it('draws a rating with a bad stored maximum instead of crashing', () => {
    for (const maxRating of [-1, 2.5, 1e9, 'x']) {
      const { container, unmount } = render(
        <RatingBlock block={block('rating', { maxRating, rating: 99 })} onUpdate={vi.fn()} />,
      );
      const stars = container.querySelectorAll('button[aria-label^="Rate "]').length;
      expect(stars).toBeGreaterThanOrEqual(1);
      expect(stars).toBeLessThanOrEqual(10);
      expect(container.textContent).toContain(`${stars}/${stars}`);
      unmount();
    }
  });

  it('keeps a progress bar inside its track', () => {
    const { container } = render(
      <ProgressBlock block={block('progress', { value: 150, max: 100 })} onUpdate={vi.fn()} />,
    );
    expect(container.textContent).toContain('100%');
    expect(container.querySelector<HTMLElement>('[style*="width"]')?.style.width).toBe('100%');
  });
});

describe('ratings and progress', () => {
  it('clears a rating with the current star', () => {
    const onUpdate = vi.fn();
    const block = { id: 'r', type: 'rating', content: '', props: { rating: 3 } } as Block;
    render(<RatingBlock block={block} onUpdate={onUpdate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Rate 3 of 5, press to clear' }));
    expect(onUpdate).toHaveBeenCalledWith({ props: { rating: 0 } });
    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 of 5' }));
    expect(onUpdate).toHaveBeenLastCalledWith({ props: { rating: 4 } });
  });

  it('draws a progress bar whose stored color is unknown', () => {
    const block = { id: 'p', type: 'progress', content: '', props: { value: 40, color: 'teal' } };
    const { container } = render(<ProgressBlock block={block as Block} onUpdate={vi.fn()} />);
    expect(container.querySelector('.bg-blue-500')).toBeTruthy();
    expect(screen.getByRole('slider', { name: 'Progress' }).getAttribute('aria-valuetext')).toBe(
      '40%',
    );
  });
});
