/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ProSolutionLanguageGate } from './ProSolutionLanguageGate';

const state = vi.hoisted(() => ({
  resolved: true,
  minPlan: 'pro',
  sessionExpired: false,
  ask: 'plan' as 'plan' | 'sign-in',
  prompt: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  EXTRA_SOLUTIONS: 'extra_solutions',
  usePremiumFeature: () => ({
    resolved: state.resolved,
    minPlan: state.minPlan,
    sessionExpired: state.sessionExpired,
  }),
}));
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({
    offer: { ask: state.ask },
    promptLockedAccess: state.prompt,
  }),
}));

describe('ProSolutionLanguageGate', () => {
  beforeEach(() => {
    state.resolved = true;
    state.minPlan = 'pro';
    state.sessionExpired = false;
    state.ask = 'plan';
    state.prompt.mockReset();
  });

  it('offers the withheld ports without rendering their source', () => {
    render(<ProSolutionLanguageGate languages={['java', 'python']} />);
    const button = screen.getByRole('button', {
      name: 'Java / Python solutions and animation — locked',
    });
    expect(button.textContent).toBe('Java / Python');
    fireEvent.click(button);
    expect(state.prompt).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'plan',
        source: 'pro-solution-languages',
        title: 'Java / Python solutions come with Pro',
      }),
    );
    expect(state.prompt.mock.calls[0]?.[0]?.title).not.toBe('More solution languages with Pro');
  });

  it('names the plan to a guest when an account alone does not open the ports', () => {
    state.ask = 'sign-in';
    render(<ProSolutionLanguageGate languages={['java']} />);
    fireEvent.click(screen.getByRole('button', { name: /Java solutions and animation/ }));
    expect(state.prompt).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'plan', title: 'Java solutions come with Pro' }),
    );
  });

  it('asks a subscriber whose session lapsed to sign in', () => {
    state.ask = 'sign-in';
    state.sessionExpired = true;
    render(<ProSolutionLanguageGate languages={['java']} />);
    fireEvent.click(screen.getByRole('button', { name: /Java solutions and animation/ }));
    expect(state.prompt).toHaveBeenCalledWith(expect.objectContaining({ reason: 'sign-in' }));
  });

  it('asks a guest to sign in when the ports are free, and waits for a trustworthy plan read', () => {
    state.ask = 'sign-in';
    state.minPlan = 'free';
    const view = render(<ProSolutionLanguageGate languages={['java']} />);
    fireEvent.click(screen.getByRole('button', { name: /Java solutions and animation/ }));
    expect(state.prompt).toHaveBeenCalledWith(
      expect.objectContaining({
        reason: 'sign-in',
        title: 'Sign in free for Java solutions',
      }),
    );

    state.resolved = false;
    view.rerender(<ProSolutionLanguageGate languages={['java']} />);
    const pending = screen.getByRole('button', { name: /Java solutions and animation/ });
    expect(pending.hasAttribute('disabled')).toBe(true);
  });
});
