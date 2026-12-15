// @vitest-environment happy-dom

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logMistake, resetProgress } from '@/store/persistence';
import { DashboardMistakesPanel } from './DashboardMistakesPanel';

function seed(problemId: string, problemTitle: string, prompt: string) {
  logMistake({ problemId, problemTitle, prompt, picked: 'O(n²)', answer: 'O(n)' });
}

describe('DashboardMistakesPanel', () => {
  afterEach(() => vi.useRealTimers());

  beforeEach(() => {
    localStorage.clear();
    resetProgress();
  });

  it('renders nothing when the mistake log is empty', () => {
    const { container } = render(<DashboardMistakesPanel onOpenProblem={vi.fn()} />);
    expect(container.firstChild).toBeNull();
  });

  it('shows the total, groups by problem, and jumps to a problem', () => {
    seed('two-sum', 'Two Sum', 'Prompt A');
    seed('two-sum', 'Two Sum', 'Prompt B');
    seed('binary-search', 'Binary Search', 'Prompt C');
    const onOpenProblem = vi.fn();
    render(<DashboardMistakesPanel onOpenProblem={onOpenProblem} />);

    const panel = screen.getByLabelText('Fix your mistakes');
    expect(panel.classList.contains('ph-no-capture')).toBe(true);
    expect(panel.getAttribute('data-analytics-sensitive')).toBe('true');
    expect(screen.getByText(/3 wrong Checkpoint answers to revisit/i)).toBeTruthy();
    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.getByText('Binary Search')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open Binary Search' }));
    expect(onOpenProblem).toHaveBeenCalledWith('binary-search');
  });

  it('expands a group to show details and resolves mistakes one by one', () => {
    vi.useFakeTimers();
    seed('two-sum', 'Two Sum', 'Prompt A');
    seed('two-sum', 'Two Sum', 'Prompt B');
    const { container } = render(<DashboardMistakesPanel onOpenProblem={vi.fn()} />);

    expect(screen.queryByText('Prompt A')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Two Sum/, expanded: false }));

    expect(screen.getByText('Prompt A')).toBeTruthy();
    expect(screen.getByText('Prompt B')).toBeTruthy();
    expect(screen.getAllByText(/You picked: O\(n²\)/)).toHaveLength(2);

    const resolveButtons = screen.getAllByRole('button', { name: /Resolved/ });
    expect(resolveButtons[0]!.getAttribute('title')).toBeNull();
    fireEvent.mouseEnter(resolveButtons[0]!.closest('.design-tooltip')!);
    act(() => vi.advanceTimersByTime(300));
    // "on this device": there is no server tombstone for a resolved mistake, so
    // the copy must not promise the log is cleared everywhere.
    expect(screen.getByRole('tooltip', { hidden: true }).textContent).toBe(
      'Mark resolved on this device',
    );

    fireEvent.click(resolveButtons[0]!);
    expect(screen.queryByText('Prompt B')).toBeNull();
    expect(screen.getByText(/1 wrong Checkpoint answer to revisit/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Resolved/ }));
    expect(container.firstChild).toBeNull();
  });
});
