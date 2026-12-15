// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BookPagesFrame, ReadingProgressBar, calculateScrollProgress } from './BookPagesFrame';

describe('BookPagesFrame', () => {
  it('renders left and right pages with appropriate classes and attributes', () => {
    const { container } = render(
      <BookPagesFrame
        left={<div>Left Content</div>}
        right={<div>Right Content</div>}
        leftLabel="Chapter Left"
        rightLabel="Chapter Right"
        leftId="p1"
        rightId="p2"
      />,
    );

    expect(screen.getByText('Left Content')).toBeTruthy();
    expect(screen.getByText('Right Content')).toBeTruthy();
    expect(container.querySelector('.book-pages-frame__page--left')).toBeTruthy();
    expect(container.querySelector('.book-pages-frame__page--right')).toBeTruthy();
  });

  it('calculates scroll progress cleanly bound between 0 and 100 without overshooting', () => {
    // Zero scroll
    expect(calculateScrollProgress(0, 1000, 500)).toBe(0);
    // Halfway
    expect(calculateScrollProgress(250, 1000, 500)).toBe(50);
    // At bottom
    expect(calculateScrollProgress(500, 1000, 500)).toBe(100);
    // Overscroll / elastic bounce (Mac/iOS trackpad)
    expect(calculateScrollProgress(700, 1000, 500)).toBe(100);
    expect(calculateScrollProgress(-100, 1000, 500)).toBe(0);
    // Edge case: content smaller than viewport
    expect(calculateScrollProgress(0, 300, 500)).toBe(100);
    // NaN / Infinity safety
    expect(calculateScrollProgress(NaN, 1000, 500)).toBe(0);
  });

  it('renders ReadingProgressBar with progress and chapter ticks', () => {
    render(<ReadingProgressBar progress={45} chapterTicks={[25, 75]} />);

    const bar = screen.getByRole('progressbar', { name: 'Reading progress' });
    expect(bar.getAttribute('aria-valuenow')).toBe('45');
    expect(screen.getByTitle('Chapter marker at 25%')).toBeTruthy();
    expect(screen.getByTitle('Chapter marker at 75%')).toBeTruthy();
  });

  it('renders progress bar inside BookPagesFrame when progress prop is provided', () => {
    render(<BookPagesFrame left={<div>Page A</div>} right={<div>Page B</div>} progress={60} />);

    expect(screen.getByRole('progressbar', { name: 'Reading progress' })).toBeTruthy();
  });
});
