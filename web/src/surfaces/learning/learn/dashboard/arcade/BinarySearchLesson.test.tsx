// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BinarySearchLesson } from './BinarySearchLesson';

describe('Binary search lesson', () => {
  it.each([
    [23, [16, 31, 23], 'index 5'],
    [8, [16, 5, 8], 'index 2'],
    [44, [16, 31, 38, 44], 'index 8'],
    [19, [16, 31, 23], 'return −1'],
  ] as const)('traces a search for %i', (target, probes, outcome) => {
    const onPractice = vi.fn();
    render(<BinarySearchLesson onPractice={onPractice} />);
    fireEvent.change(screen.getByLabelText('Target value'), { target: { value: String(target) } });
    for (const n of probes) {
      expect(screen.getByRole('status').textContent).toMatch(new RegExp('^' + n + ' '));
      if (n !== target) fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    }
    expect(screen.getByRole('status').textContent).toContain(outcome);
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
    expect(onPractice).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Restart lesson' }));
    expect(screen.getByText(/^Step 1 of/)).toBeTruthy();
  });

  it('supports backtracking and starts a new target with the full array', () => {
    render(<BinarySearchLesson onPractice={vi.fn()} />);
    const next = screen.getByRole('button', { name: 'Next step' });
    fireEvent.click(next);
    fireEvent.click(screen.getByRole('button', { name: 'Previous step' }));
    expect(screen.getByRole('status').textContent).toContain('16 < 23');
    fireEvent.click(next);
    fireEvent.change(screen.getByLabelText('Target value'), { target: { value: '8' } });
    expect(screen.getByRole('status').textContent).toContain('16 > 8');
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
  });
});
