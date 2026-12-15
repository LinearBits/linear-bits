// @vitest-environment happy-dom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DashboardPlanPanel } from './DashboardPlanPanel';
import { DEFAULT_LEARNING_PROFILE, type PreparationPhase } from './learningInsights';

const phase: PreparationPhase = {
  id: 'foundation',
  label: 'Foundation',
  guidance: 'Build breadth first.',
};

function baseProps() {
  return {
    days: 12 as number | null,
    profile: DEFAULT_LEARNING_PROFILE,
    insights: { phase, coachBrief: 'brief', coachAgenda: ['a'], todayMinutes: 30 },
    weeklyGoal: 5,
    copyState: 'idle' as const,
    onUpdateProfile: vi.fn(),
    onWeeklyGoalChange: vi.fn(),
    onCopyCoachBrief: vi.fn(),
  };
}

describe('DashboardPlanPanel', () => {
  it('blocks profile settings and coach text from session replay', () => {
    const { container } = render(<DashboardPlanPanel {...baseProps()} />);
    const root = container.firstElementChild;
    expect(root?.classList.contains('ph-no-capture')).toBe(true);
    expect(root?.getAttribute('data-analytics-sensitive')).toBe('true');
  });

  it('commits daily minutes on blur, never per keystroke', () => {
    const props = baseProps();
    render(<DashboardPlanPanel {...props} />);
    const input = screen.getByLabelText('Daily minutes') as HTMLInputElement;

    // Typing "45" digit by digit must not commit the intermediate "4" — the
    // store clamp would snap it to 10 and corrupt the next keystroke.
    fireEvent.change(input, { target: { value: '4' } });
    expect(props.onUpdateProfile).not.toHaveBeenCalled();
    expect(input.value).toBe('4');

    fireEvent.change(input, { target: { value: '45' } });
    fireEvent.blur(input);
    expect(props.onUpdateProfile).toHaveBeenCalledTimes(1);
    expect(props.onUpdateProfile).toHaveBeenCalledWith({ dailyMinutes: 45 });
  });

  it('commits the target role on blur, never per keystroke', () => {
    const props = baseProps();
    render(<DashboardPlanPanel {...props} />);
    const input = screen.getByLabelText('Target role') as HTMLInputElement;

    // Every commit saves the profile and re-derives the dashboard from it — a
    // role typed letter by letter must not do that per letter.
    fireEvent.change(input, { target: { value: 'S' } });
    fireEvent.change(input, { target: { value: 'Staff engineer' } });
    expect(props.onUpdateProfile).not.toHaveBeenCalled();
    expect(input.value).toBe('Staff engineer');

    fireEvent.blur(input);
    expect(props.onUpdateProfile).toHaveBeenCalledTimes(1);
    expect(props.onUpdateProfile).toHaveBeenCalledWith({ targetRole: 'Staff engineer' });
  });

  it('commits a draft still being typed when the page is hidden or unloads', () => {
    const props = baseProps();
    render(<DashboardPlanPanel {...props} />);
    const input = screen.getByLabelText('Target role') as HTMLInputElement;
    input.focus();

    // Reload / tab close with the caret in the field: no blur, no unmount.
    fireEvent.change(input, { target: { value: 'Staff engineer' } });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(props.onUpdateProfile).toHaveBeenCalledTimes(1);
    expect(props.onUpdateProfile).toHaveBeenCalledWith({ targetRole: 'Staff engineer' });

    // Backgrounding the tab flushes too, and a committed draft is not re-sent.
    fireEvent.change(input, { target: { value: 'Principal engineer' } });
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
    } finally {
      visibility.mockRestore();
    }
    expect(props.onUpdateProfile).toHaveBeenCalledTimes(2);
    expect(props.onUpdateProfile).toHaveBeenLastCalledWith({ targetRole: 'Principal engineer' });
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(props.onUpdateProfile).toHaveBeenCalledTimes(2);
  });

  it('writes the target company from the preparation select', () => {
    const props = baseProps();
    render(<DashboardPlanPanel {...props} />);
    fireEvent.change(screen.getByLabelText('Target company'), { target: { value: 'google' } });
    expect(props.onUpdateProfile).toHaveBeenCalledWith({ targetCompanyId: 'google' });
    fireEvent.change(screen.getByLabelText('Target company'), { target: { value: '' } });
    expect(props.onUpdateProfile).toHaveBeenCalledWith({ targetCompanyId: '' });
  });

  it('commits the weekly goal on Enter', () => {
    const props = baseProps();
    render(<DashboardPlanPanel {...props} />);
    const input = screen.getByLabelText(
      // The counter behind it logs actions, not problems.
      'Weekly practice actions',
    ) as HTMLInputElement;

    fireEvent.change(input, { target: { value: '9' } });
    expect(props.onWeeklyGoalChange).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(props.onWeeklyGoalChange).toHaveBeenCalledWith(9);
  });

  it('restores the stored value instead of committing 0 for a cleared number field', () => {
    const props = baseProps();
    render(<DashboardPlanPanel {...props} />);
    const input = screen.getByLabelText('Weekly practice actions') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(props.onWeeklyGoalChange).not.toHaveBeenCalled();
    expect(input.value).toBe('5');
  });

  it('commits an uncommitted draft when the panel unmounts', () => {
    const props = baseProps();
    const { unmount } = render(<DashboardPlanPanel {...props} />);
    fireEvent.change(screen.getByLabelText('Daily minutes'), { target: { value: '60' } });
    unmount();
    expect(props.onUpdateProfile).toHaveBeenCalledWith({ dailyMinutes: 60 });
  });

  it('reflects the clamped store value once the edit is committed', () => {
    const props = baseProps();
    const { rerender } = render(<DashboardPlanPanel {...props} />);
    const input = screen.getByLabelText('Daily minutes') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '3' } });
    fireEvent.blur(input);
    rerender(
      <DashboardPlanPanel {...props} profile={{ ...DEFAULT_LEARNING_PROFILE, dailyMinutes: 10 }} />,
    );
    expect(input.value).toBe('10');
  });
});
