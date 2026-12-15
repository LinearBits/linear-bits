/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmptyState } from './EmptyState';
import { Meter } from './Meter';
import {
  MiniBarHistogramSvg,
  ProgressRingSvg,
  SegmentedBarSvg,
  SparklineSvg,
} from './MicroViz';
import { Pager } from './Pager';
import { SpotIllustration } from './SpotIllustration';

afterEach(cleanup);

describe('MicroViz SVGs', () => {
  it('renders SparklineSvg with line, area, and endpoint dot', () => {
    const { container } = render(<SparklineSvg values={[2, 5, 3, 9]} />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.querySelectorAll('path')).toHaveLength(2);
    expect(container.querySelector('circle')).toBeTruthy();
  });

  it('renders dashed fallback when SparklineSvg has fewer than 2 points', () => {
    const { container } = render(<SparklineSvg values={[4]} />);
    expect(container.querySelector('line')).toBeTruthy();
  });

  it('renders ProgressRingSvg with numeric label when requested', () => {
    const { container } = render(<ProgressRingSvg value={75} max={100} size={28} showLabel />);
    expect(container.querySelector('text')?.textContent).toBe('75');
  });

  it('renders SegmentedBarSvg segments proportional to positive values', () => {
    const { container } = render(
      <SegmentedBarSvg
        segments={[
          { value: 3, tone: 'good', label: 'Done' },
          { value: 1, tone: 'warn', label: 'Pending' },
          { value: 0, tone: 'bad', label: 'Ignored' },
        ]}
      />,
    );
    expect(container.querySelectorAll('rect')).toHaveLength(2);
  });

  it('renders MiniBarHistogramSvg bars', () => {
    const { container } = render(<MiniBarHistogramSvg values={[1, 4, 2, 6]} />);
    expect(container.querySelectorAll('rect')).toHaveLength(4);
  });

  it('fits dense SVG bars into the viewbox while preserving segment proportions', () => {
    const smallSegments = Array.from({ length: 29 }, () => ({ value: 1 }));
    const { container, rerender } = render(
      <SegmentedBarSvg width={56} segments={[...smallSegments, { value: 99 }]} />,
    );
    const [firstSegment, lastSegment] = [
      container.querySelector('rect:first-child'),
      container.querySelector('rect:last-child'),
    ];
    const lastWidth = Number(lastSegment?.getAttribute('width'));
    expect(lastWidth / Number(firstSegment?.getAttribute('width'))).toBeCloseTo(99);
    expect(Number(lastSegment?.getAttribute('x')) + lastWidth).toBeCloseTo(56);

    rerender(<MiniBarHistogramSvg values={Array.from({ length: 30 }, () => 1)} />);
    const lastBar = container.querySelector('rect:last-child');
    expect(Number(lastBar?.getAttribute('x')) + Number(lastBar?.getAttribute('width'))).toBeCloseTo(
      56,
    );
  });
});

describe('SpotIllustration & EmptyState', () => {
  it('renders a token-bound SVG illustration in inline layout', () => {
    const { container, getByText } = render(
      <EmptyState
        illustration="empty-table"
        layout="inline"
        title="No records yet"
        hint="Create your first row."
      />,
    );
    expect(container.querySelector('svg.design-empty-state__svg')).toBeTruthy();
    expect(getByText('No records yet')).toBeTruthy();
  });

  it('renders all named spot illustrations cleanly', () => {
    const names = [
      'empty-table',
      'empty-search',
      'empty-inbox',
      'empty-extensions',
      'empty-board',
      'empty-calendar',
      'not-found',
      'error-state',
    ] as const;
    for (const name of names) {
      const { container, unmount } = render(<SpotIllustration name={name} />);
      expect(container.querySelector('svg')).toBeTruthy();
      unmount();
    }
  });
});

describe('Meter ring & segmented modes + Pager jump', () => {
  it('renders ring variant with progressbar semantics', () => {
    const { getByRole, container } = render(
      <Meter variant="ring" value={3} max={4} label="Completion" showValue />,
    );
    const bar = getByRole('progressbar', { name: 'Completion' });
    expect(bar.getAttribute('aria-valuetext')).toBe('75%');
    expect(container.querySelector('svg')).toBeTruthy();
  });

  it('renders segmented variant with progressbar semantics', () => {
    const { getByRole, container } = render(
      <Meter
        value={5}
        max={10}
        label="Pipeline"
        segments={[
          { value: 3, tone: 'good' },
          { value: 2, tone: 'warn' },
        ]}
        showValue
      />,
    );
    expect(getByRole('progressbar', { name: 'Pipeline' })).toBeTruthy();
    expect(container.querySelectorAll('rect')).toHaveLength(2);
  });

  it('shows compact page jumper when pageCount > 5', () => {
    const onPageChange = vi.fn();
    const { getByLabelText } = render(
      <Pager page={0} pageCount={8} onPageChange={onPageChange} />,
    );
    const select = getByLabelText('Jump to page');
    expect(fireEvent.keyDown(select, { key: 'ArrowRight' })).toBe(true);
    expect(onPageChange).not.toHaveBeenCalled();
    fireEvent.keyDown(getByLabelText('Next page'), { key: 'ArrowRight' });
    expect(onPageChange).toHaveBeenCalledWith(1);
    fireEvent.change(select, { target: { value: '5' } });
    expect(onPageChange).toHaveBeenCalledWith(5);
  });
});
