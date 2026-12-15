// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDojoDialogState, resetDojoDialogForTests } from '@/store/dojo/dojoDialogStore';

const flag = vi.hoisted(() => ({ enabled: true }));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => flag.enabled,
}));

const games = vi.hoisted(() => ({ locked: false }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanLock', () => ({
  useFeaturePlanAccess: () => ({
    open: !games.locked,
    locked: games.locked,
    minPlan: 'pro',
    sessionExpired: false,
  }),
}));

vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

import { OpenDojoButton } from './OpenDojoButton';

describe('OpenDojoButton', () => {
  beforeEach(() => {
    flag.enabled = true;
    games.locked = false;
    resetDojoDialogForTests();
  });

  it('keeps its own glyph, pins the Pro lock to it and still opens the dialog (which walls)', () => {
    games.locked = true;
    render(<OpenDojoButton patternId="two-pointers" />);
    const button = screen.getByRole('button', { name: 'Open Pincer (locked)' });
    expect(button.querySelector('svg:not([data-pro-lock])')).toBeTruthy();
    expect(button.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    fireEvent.click(button);
    expect(getDojoDialogState()).toMatchObject({ open: true, gameId: 'two-pointers' });
  });

  it('opens the pattern game for a pattern lesson', () => {
    render(<OpenDojoButton patternId="two-pointers" />);
    expect(screen.getByText('Game Dojo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Pincer' }));
    expect(getDojoDialogState()).toMatchObject({ open: true, gameId: 'two-pointers' });
  });

  it('fails closed with the Dojo feature flag disabled', () => {
    flag.enabled = false;
    render(<OpenDojoButton patternId="two-pointers" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(getDojoDialogState().open).toBe(false);
  });

  it('hides when the pattern maps to no game', () => {
    render(<OpenDojoButton patternId="not-a-pattern" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
