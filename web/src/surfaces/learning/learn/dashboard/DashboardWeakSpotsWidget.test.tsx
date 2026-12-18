// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DashboardWeakSpotsWidget } from './DashboardWeakSpotsWidget';

const enterBlindspotTest = vi.fn();
vi.mock('@/store/workspace', () => ({
  useOptionalWorkspaceNavigation: () => ({ enterBlindspotTest }),
}));

const arrays = { id: 'arrays', title: 'Arrays', attempted: 4, mastered: 1, accuracy: 0.5 };
const stacks = { id: 'stacks', title: 'Stacks', attempted: 3, mastered: 2, accuracy: 0.9 };

describe('DashboardWeakSpotsWidget', () => {
  it('lists weak areas with the strongest anchor beneath them', () => {
    render(<DashboardWeakSpotsWidget focusAreas={[arrays]} strongest={stacks} />);
    expect(screen.getByText('Arrays')).toBeTruthy();
    expect(screen.getByText('Strongest area')).toBeTruthy();
    expect(screen.getByText('Stacks')).toBeTruthy();
  });

  it('teaches instead of instrumenting when there is no signal at all', () => {
    render(<DashboardWeakSpotsWidget focusAreas={[]} strongest={null} />);
    expect(screen.getByText('Weak spots')).toBeTruthy();
    expect(screen.getByText('Attempt a few quizzes to expose weak patterns.')).toBeTruthy();
  });

  it('keeps the strongest anchor when there is nothing weak enough to name', () => {
    // The anchor is not part of the weak list, so it must survive an empty one.
    render(<DashboardWeakSpotsWidget focusAreas={[]} strongest={stacks} />);
    expect(screen.getByText('Stacks')).toBeTruthy();
    expect(screen.getByText('Strongest area')).toBeTruthy();
  });

  it('caps the list at three so a heavy quiz user gets a bounded box', () => {
    const many = Array.from({ length: 7 }, (_, i) => ({
      id: `t${i}`,
      title: `Topic ${i}`,
      attempted: 4,
      mastered: 1,
      accuracy: 0.4,
    }));
    render(<DashboardWeakSpotsWidget focusAreas={many} strongest={null} />);
    expect(screen.getByText('Topic 0')).toBeTruthy();
    expect(screen.getByText('Topic 2')).toBeTruthy();
    expect(screen.queryByText('Topic 3')).toBeNull();
  });

  it('opens the blindspot test in-app instead of reloading the page', () => {
    enterBlindspotTest.mockClear();
    render(<DashboardWeakSpotsWidget focusAreas={[arrays]} strongest={null} />);
    const link = screen.getByRole('link', { name: /Check Algorithmic Blindspots/ });
    expect(link.getAttribute('href')).toMatch(/\/learn\/dojo\/quiz$/);
    fireEvent.click(link);
    expect(enterBlindspotTest).toHaveBeenCalledTimes(1);
    fireEvent.click(link, { metaKey: true });
    expect(enterBlindspotTest).toHaveBeenCalledTimes(1);
  });
});
