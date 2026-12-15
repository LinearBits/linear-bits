// @vitest-environment happy-dom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LearningVelocityWidget } from './LearningVelocityWidget';

describe('LearningVelocityWidget', () => {
  it('draws the gauge in theme colours, not a dark-only white', () => {
    const { container } = render(<LearningVelocityWidget weekDone={3} weeklyGoal={10} />);
    const markup = container.innerHTML;
    expect(markup).not.toMatch(/#f3f4f6|rgba\(255,\s*255,\s*255/i);
    expect(markup).not.toMatch(/neutral-\d/);
    expect(container.querySelector('.da-velocity-needle')?.getAttribute('stroke')).toBe(
      'var(--da-ink)',
    );
  });
});
