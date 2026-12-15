/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MEMORY_GUIDE_STEPS, MemoryGuideRail, type MemoryGuideStepId } from './MemoryGuideRail';

function ControlledGuide({ initialStep = 'cue' }: { initialStep?: MemoryGuideStepId }) {
  const [enabled, setEnabled] = useState(true);
  const [step, setStep] = useState<MemoryGuideStepId>(initialStep);
  return (
    <MemoryGuideRail
      enabled={enabled}
      step={step}
      accent="#72e6b4"
      onEnabledChange={setEnabled}
      onStepChange={setStep}
    />
  );
}

describe('MemoryGuideRail', () => {
  it('exposes all four recall landmarks and their current progress', () => {
    render(<ControlledGuide />);

    const guide = screen.getByRole('region', { name: 'Memory recall guide' });
    expect(guide.getAttribute('data-memory-guide-step')).toBe('cue');
    expect(guide.getAttribute('style')).toContain('--memory-guide-accent: #72e6b4');
    expect(
      within(guide)
        .getByRole('button', { name: /Guided mode/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');

    const stepList = within(guide).getByRole('list', { name: 'Guided recall steps' });
    for (const [index, step] of MEMORY_GUIDE_STEPS.entries()) {
      expect(
        within(stepList).getByRole('button', {
          name: `${step.label}, step ${index + 1}: ${step.description}`,
        }),
      ).toBeTruthy();
    }

    expect(
      within(stepList)
        .getByRole('button', { name: /Cue, step 1/ })
        .getAttribute('aria-current'),
    ).toBe('step');
    expect(screen.getByRole('status').textContent).toContain('Guided focus: Cue, step 1 of 4');
    expect(
      (
        screen.getByRole('button', {
          name: 'Previous guided focus',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('supports direct and previous/next focus while reporting complete and upcoming steps', () => {
    render(<ControlledGuide />);
    const guide = screen.getByRole('region', { name: 'Memory recall guide' });

    fireEvent.click(within(guide).getByRole('button', { name: /Invariant, step 2/ }));
    expect(guide.getAttribute('data-memory-guide-step')).toBe('invariant');
    expect(screen.getByRole('status').textContent).toContain(
      'Guided focus: Invariant, step 2 of 4',
    );

    const items = within(guide).getAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('data-state'))).toEqual([
      'complete',
      'current',
      'upcoming',
      'upcoming',
    ]);

    fireEvent.click(within(guide).getByRole('button', { name: 'Next guided focus' }));
    expect(guide.getAttribute('data-memory-guide-step')).toBe('moves');
    fireEvent.click(within(guide).getByRole('button', { name: 'Previous guided focus' }));
    expect(guide.getAttribute('data-memory-guide-step')).toBe('invariant');

    fireEvent.click(within(guide).getByRole('button', { name: /Anchor, step 4/ }));
    expect(
      (
        within(guide).getByRole('button', {
          name: 'Next guided focus',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it('turns guidance off without removing its visible learning sequence', () => {
    render(<ControlledGuide initialStep="moves" />);
    const guide = screen.getByRole('region', { name: 'Memory recall guide' });
    const toggle = within(guide).getByRole('button', { name: /Guided mode/ });

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(guide.getAttribute('data-memory-guide-enabled')).toBe('false');
    expect(screen.getByRole('status').textContent).toContain('Guided mode is off');
    expect(
      within(guide)
        .getAllByRole('button')
        .filter((button) => button !== toggle)
        .every((button) => (button as HTMLButtonElement).disabled),
    ).toBe(true);
    expect(within(guide).getByText('Cue')).toBeTruthy();
    expect(within(guide).getByText('Anchor')).toBeTruthy();
  });
});
