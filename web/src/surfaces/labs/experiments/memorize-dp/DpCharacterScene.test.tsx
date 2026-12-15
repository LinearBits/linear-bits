/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DP_MEMORY_PROBLEMS } from '@/lib/memory/memorizeDpData';
import { DpCharacterScene } from './DpCharacterScene';

describe('DpCharacterScene', () => {
  it('gives every canonical problem its own interactive animal scene', () => {
    const firstProblem = DP_MEMORY_PROBLEMS[0];
    if (!firstProblem) throw new Error('Expected canonical DP problems');

    const { container, rerender } = render(
      <DpCharacterScene problemId={firstProblem.id} title={firstProblem.title} />,
    );

    expect(screen.getByText('Super animal')).toBeTruthy();

    for (const problem of DP_MEMORY_PROBLEMS) {
      rerender(<DpCharacterScene problemId={problem.id} title={problem.title} />);

      const scene = screen.getByRole('button');
      expect(scene.getAttribute('data-story-id')).toBe(problem.id);
      expect(scene.getAttribute('aria-pressed')).toBe('false');
      const artwork = container.querySelector('[data-dp-character-scene]');
      expect(artwork?.getAttribute('data-dp-character-scene')).toBe(problem.id);
      expect(artwork?.getAttribute('aria-hidden')).toBe('true');

      fireEvent.click(scene);
      expect(scene.getAttribute('aria-pressed')).toBe('true');
    }
  });
});
