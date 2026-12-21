// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { clampSparkValue, SparkBar, sparkBarTone } from './SparkBar';

afterEach(cleanup);

describe('SparkBar', () => {
  it('exposes a meter with min/max/now/valuetext and an accessible name', () => {
    render(<SparkBar value={4.2} max={8} label="Memory" valueLabel="4.2 / 8 GB" />);
    const meter = screen.getByRole('meter', { name: 'Memory' });
    expect(meter.getAttribute('aria-valuemin')).toBe('0');
    expect(meter.getAttribute('aria-valuemax')).toBe('8');
    expect(meter.getAttribute('aria-valuenow')).toBe('4.2');
    expect(meter.getAttribute('aria-valuetext')).toBe('4.2 / 8 GB');
    expect(screen.getByText('4.2 / 8 GB').className).toContain('tabular-nums');
  });

  it('clamps out-of-range values and falls back to a percent valuetext', () => {
    const { rerender } = render(<SparkBar value={150} ariaLabel="Disk" />);
    let meter = screen.getByRole('meter', { name: 'Disk' });
    expect(meter.getAttribute('aria-valuenow')).toBe('100');
    expect(meter.getAttribute('aria-valuetext')).toBe('100%');
    rerender(<SparkBar value={-5} ariaLabel="Disk" />);
    meter = screen.getByRole('meter', { name: 'Disk' });
    expect(meter.getAttribute('aria-valuenow')).toBe('0');
    const fill = meter.querySelector<HTMLElement>('[data-slot="spark-bar-fill"]');
    expect(fill?.style.width).toBe('0%');
  });

  it('derives the tone from warnAt/badAt thresholds unless tone is explicit', () => {
    const { rerender } = render(<SparkBar value={50} ariaLabel="CPU" />);
    expect(screen.getByRole('meter').getAttribute('data-tone')).toBe('accent');
    rerender(<SparkBar value={80} ariaLabel="CPU" />);
    expect(screen.getByRole('meter').getAttribute('data-tone')).toBe('warn');
    rerender(<SparkBar value={95} ariaLabel="CPU" />);
    expect(screen.getByRole('meter').getAttribute('data-tone')).toBe('bad');
    rerender(<SparkBar value={40} warnAt={0.3} badAt={0.6} ariaLabel="CPU" />);
    expect(screen.getByRole('meter').getAttribute('data-tone')).toBe('warn');
    rerender(<SparkBar value={95} tone="good" ariaLabel="CPU" />);
    expect(screen.getByRole('meter').getAttribute('data-tone')).toBe('good');
  });

  it('orders labels by labelPosition and forwards the ref', () => {
    const ref = createRef<HTMLDivElement>();
    const { rerender } = render(
      <SparkBar ref={ref} value={1} label="Rows" labelPosition="bottom" />,
    );
    expect(ref.current?.dataset.labelPosition).toBe('bottom');
    expect(ref.current?.firstElementChild?.getAttribute('role')).toBe('meter');
    rerender(<SparkBar ref={ref} value={1} label="Rows" labelPosition="top" />);
    expect(ref.current?.lastElementChild?.getAttribute('role')).toBe('meter');
    rerender(<SparkBar ref={ref} value={1} label="Rows" labelPosition="inline" />);
    expect(ref.current?.className).toContain('flex-row');
  });

  it('helpers clamp and classify', () => {
    expect(clampSparkValue(Number.NaN, 10)).toBe(0);
    expect(clampSparkValue(12, 10)).toBe(10);
    expect(sparkBarTone(0.9)).toBe('bad');
    expect(sparkBarTone(0.75)).toBe('warn');
    expect(sparkBarTone(0.1)).toBe('accent');
  });

  it('guards against a zero max', () => {
    render(<SparkBar value={3} max={0} ariaLabel="Seats" />);
    expect(screen.getByRole('meter').getAttribute('aria-valuemax')).toBe('1');
  });
});
