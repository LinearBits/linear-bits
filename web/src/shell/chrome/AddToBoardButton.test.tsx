// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  addToIdeaBoard: vi.fn(() => 'placed' as const),
  push: vi.fn(),
  plan: { locked: false, prompt: vi.fn(), planName: 'Pro' },
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({ useFeatureFlag: () => true }));
vi.mock('@/lib/navigation/ideaBoardInbox', () => ({ addToIdeaBoard: mocks.addToIdeaBoard }));
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => ({ push: mocks.push }) }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', () => ({
  useFeaturePlanPrompt: (feature: string) => {
    expect(feature).toBe('canvas');
    return mocks.plan;
  },
}));

import { AddToBoardButton } from './AddToBoardButton';

const entity = { kind: 'problem', id: 'two-sum', title: 'Two Sum' } as never;

describe('AddToBoardButton', () => {
  beforeEach(() => {
    mocks.plan.locked = false;
    vi.clearAllMocks();
  });
  afterEach(cleanup);

  it('puts the entity on the board while the plan includes boards', () => {
    render(<AddToBoardButton entity={entity} />);
    const button = screen.getByTestId('add-to-board');
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(button);
    expect(mocks.addToIdeaBoard).toHaveBeenCalledWith(entity);
  });

  it('wears the Pro lock and asks for the plan instead of adding', () => {
    mocks.plan.locked = true;
    render(<AddToBoardButton entity={entity} compact />);
    const button = screen.getByRole('button', { name: 'Add to board (locked)' });
    expect(button.querySelector('.lucide-layout-dashboard')).toBeTruthy();
    expect(button.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    expect(button.getAttribute('title')).toBe('Boards come with Pro');
    fireEvent.click(button);
    expect(mocks.plan.prompt).toHaveBeenCalledTimes(1);
    expect(mocks.addToIdeaBoard).not.toHaveBeenCalled();
  });
});
