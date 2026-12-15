/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WeeklyTimelineHeatmap } from './WeeklyTimelineHeatmap';

describe('WeeklyTimelineHeatmap', () => {
  it('renders days, active counts, and weekly total label', () => {
    const days = Array.from({ length: 7 }, (_, d) => ({
      enabled: d >= 1 && d <= 5,
      ranges: [{ start: 540, end: 1020 }],
    }));

    render(<WeeklyTimelineHeatmap days={days} weeklyTotal="40 hr/week" />);

    expect(screen.getByText('Weekly Timeline Heatmap')).toBeTruthy();
    expect(screen.getByText('5 active days')).toBeTruthy();
    expect(screen.getByText('40 hr/week')).toBeTruthy();
    expect(screen.getByText('Mon')).toBeTruthy();
    expect(screen.getByText('Fri')).toBeTruthy();
  });
});
