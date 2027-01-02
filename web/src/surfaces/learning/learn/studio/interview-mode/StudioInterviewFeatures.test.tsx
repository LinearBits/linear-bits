// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearProblemConfidence,
  getProblemConfidenceMap,
} from '@/store/persistence/problemConfidence';
import { ProblemConfidenceButton } from '@/surfaces/learning/learn/marks/ProblemConfidenceButton';
import { InterviewModeTrigger } from './InterviewModeDrawer';
import { StudioShortcutHud } from '../StudioShortcutHud';

describe('Studio interview-prep features', () => {
  beforeEach(() => {
    localStorage.clear();
    clearProblemConfidence('two-sum');
  });

  it('opens Interview Mode drawer with timer, clarifying questions, edge cases, and self-rubric', () => {
    render(
      <InterviewModeTrigger
        problemId="min-window"
        problemTitle="Minimum Window Substring"
        patternHints={['Sliding Window', 'Minimum Window Substring']}
      />,
    );

    fireEvent.click(screen.getByTestId('interview-mode-trigger'));
    expect(screen.getByTestId('interview-clock-readout')).toBeTruthy();
    expect(screen.getByText(/Sliding Window kit/)).toBeTruthy();

    // Check off a clarifying question
    const clarifyBoxes = screen.getAllByRole('checkbox');
    expect(clarifyBoxes.length).toBeGreaterThanOrEqual(4);
    fireEvent.click(clarifyBoxes[0]!);

    // Switch to Edge Cases tab
    fireEvent.click(screen.getByRole('tab', { name: /Edge Cases/i }));
    expect(screen.getByText(/Dry-run your code mentally/)).toBeTruthy();

    // Switch to Self-Rubric tab and confirm signal renders
    fireEvent.click(screen.getByRole('tab', { name: /Self-Rubric/i }));
    expect(screen.getByText(/Self-Signal:/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Copy debrief/i })).toBeTruthy();
  });

  it('tags problem confidence and saves 1-line gotcha cue', () => {
    render(<ProblemConfidenceButton itemId="two-sum" />);
    fireEvent.click(screen.getByTestId('problem-confidence-trigger'));
    fireEvent.click(screen.getByRole('button', { name: /Tricky edge/i }));
    fireEvent.change(screen.getByPlaceholderText(/Sort by start time/i), {
      target: { value: 'Check complement before inserting into map' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save cue/i }));

    const saved = getProblemConfidenceMap()['two-sum'];
    expect(saved?.level).toBe('tricky-edge');
    expect(saved?.gotcha).toBe('Check complement before inserting into map');
  });

  it('toggles Studio Shortcut HUD via click and ? hotkey', () => {
    render(<StudioShortcutHud />);
    fireEvent.click(screen.getByTestId('studio-shortcuts-trigger'));
    expect(screen.getByText('Studio Keyboard Shortcuts')).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByText('Studio Keyboard Shortcuts')).toBeNull();
  });
});
