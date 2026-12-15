// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DashboardStrip } from './DashboardStrip';

function baseProps() {
  return {
    readiness: 42,
    readinessLabel: 'Foundation in progress',
    coverage: 0.3,
    accuracy: 0.8,
    attemptedCount: 5,
    scopeLabel: 'Backend engineering · Senior / staff',
    phaseLabel: 'Foundation',
    phaseId: 'foundation' as const,
    daysToInterview: 14 as number | null,
    streak: 3,
    weekDone: 2,
    weeklyGoal: 5,
    onRequestPlanOpen: vi.fn(),
  };
}

describe('DashboardStrip', () => {
  it('exposes four distinct readings with a readiness meter', () => {
    render(<DashboardStrip {...baseProps()} />);

    const meter = screen.getByRole('meter', {
      name: 'Foundation in progress: 42 of 100 readiness',
    });
    expect(meter.getAttribute('aria-valuenow')).toBe('42');
    expect(meter.textContent).toBe('42/100Foundation in progress');
    expect(meter.querySelector('details')).toBeNull();
    expect(screen.getByText('30%')).toBeTruthy();
    expect(screen.getByText('80%')).toBeTruthy();
    expect(screen.getByText('Weekly pace').parentElement?.textContent).toContain('2/5');
    expect(screen.getByText('study actions this week')).toBeTruthy();
    expect(screen.getByText('How is this scored?')).toBeTruthy();
    expect(screen.getByText('14 days')).toBeTruthy();
    // The chip value stays visible text; the label is a hidden prefix rather
    // than an aria-label that would replace the value in the accessible name.
    const scope = screen.getByText('Backend engineering · Senior / staff');
    expect(scope.getAttribute('aria-label')).toBeNull();
    expect(scope.closest('.learn-strip__chip')?.textContent).toContain('Preparation context:');
  });

  it('shows an em dash for accuracy until a first attempt', () => {
    render(<DashboardStrip {...baseProps()} accuracy={null} attemptedCount={0} />);
    expect(screen.getByText('—')).toBeTruthy();
    expect(screen.getByText('No attempts yet')).toBeTruthy();
  });

  it('turns the phase chip into a set-date action without an interview date', () => {
    const props = baseProps();
    render(<DashboardStrip {...props} daysToInterview={null} />);

    fireEvent.click(
      screen.getByRole('button', { name: 'No interview date — set one to pace your plan' }),
    );
    expect(props.onRequestPlanOpen).toHaveBeenCalledTimes(1);
  });

  it('marks the sprint phase chip as a warning tone', () => {
    render(<DashboardStrip {...baseProps()} phaseId="sprint" phaseLabel="Sprint" />);
    const chip = screen.getByText('Sprint').closest('.learn-strip__chip');
    expect(chip?.getAttribute('data-tone')).toBe('warn');
  });

  it('never renders a zero-streak chip', () => {
    render(<DashboardStrip {...baseProps()} streak={0} />);
    expect(screen.queryByText(/in a row/)).toBeNull();

    render(<DashboardStrip {...baseProps()} streak={1} />);
    expect(screen.getByText('day in a row')).toBeTruthy();
  });
});
