// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DashboardActivityTrend, recentActivity } from './DashboardActivityTrend';

describe('DashboardActivityTrend', () => {
  it('counts local calendar days across a daylight-saving change', () => {
    const result = recentActivity(
      { '2026-03-07': 2, '2026-03-08': 3, '2026-03-14': 1 },
      new Date(2026, 2, 14),
    );
    expect(result.current.map((day) => day.date)).toEqual([
      '2026-03-08',
      '2026-03-09',
      '2026-03-10',
      '2026-03-11',
      '2026-03-12',
      '2026-03-13',
      '2026-03-14',
    ]);
    expect(result.total).toBe(4);
    expect(result.previousTotal).toBe(2);
    expect(result.activeDays).toBe(2);
  });

  it('shows actual daily counts and the previous-week comparison', () => {
    render(
      <DashboardActivityTrend
        activityDays={{ '2026-10-08': 2, '2026-10-14': 3, '2026-10-15': 1 }}
        now={new Date(2026, 9, 15)}
      />,
    );
    expect(screen.getByText('4 actions · 7 days')).toBeTruthy();
    expect(screen.getByText('2 active days · 2 more than the previous 7 days')).toBeTruthy();
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Thu 1');
  });
});
