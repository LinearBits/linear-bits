/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { DashboardStudyInsightsWidget, bestStudySlot } from './DashboardStudyInsightsWidget';

const { useMlInsight } = vi.hoisted(() => ({ useMlInsight: vi.fn() }));
vi.mock('@/hooks/useMlInsight', () => ({ useMlInsight }));

describe('DashboardStudyInsightsWidget', () => {
  beforeEach(() => useMlInsight.mockReset());
  afterEach(cleanup);

  it('requests only study time and shows the strongest available slot', () => {
    useMlInsight.mockReturnValue({
      status: 'ready',
      data: { top_slots: [{ weekday: 1, hour: 15, score: 0.8 }] },
    });

    render(<DashboardStudyInsightsWidget />);

    expect(useMlInsight).toHaveBeenCalledTimes(1);
    expect(useMlInsight).toHaveBeenCalledWith('study_time', {
      tz_offset_minutes: -new Date().getTimezoneOffset(),
    });
    expect(screen.getByText('Best study time')).toBeTruthy();
    expect(screen.getByText('Tue')).toBeTruthy();
    expect(screen.getByText('3 PM')).toBeTruthy();
  });

  it('stays hidden without an available study slot', () => {
    useMlInsight.mockReturnValue({ status: 'unavailable', data: null });

    render(<DashboardStudyInsightsWidget />);

    expect(screen.queryByText('Study insights')).toBeNull();
    expect(bestStudySlot(null)).toBeNull();
  });
});
