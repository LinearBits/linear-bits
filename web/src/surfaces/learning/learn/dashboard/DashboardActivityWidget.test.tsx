// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { dayKey } from '@/store/persistence/activity';
import { DashboardActivityWidget } from './DashboardActivityWidget';

describe('DashboardActivityWidget', () => {
  it('teaches instead of instrumenting when there is no study activity yet', () => {
    render(<DashboardActivityWidget activityDays={{}} streak={0} />);
    expect(
      screen.getByText("No activity yet — solve or review a problem to light up today's square."),
    ).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Study activity for the last/ })).toBeNull();
  });

  it('paints the heatmap and the streak line once there is history', () => {
    render(<DashboardActivityWidget activityDays={{ [dayKey(new Date())]: 3 }} streak={4} />);
    expect(screen.getByRole('img', { name: /Study activity for the last/ })).toBeTruthy();
    expect(screen.getByText(/4 day streak/)).toBeTruthy();
  });
});
