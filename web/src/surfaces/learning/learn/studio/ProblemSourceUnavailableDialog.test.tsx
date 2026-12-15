/** @vitest-environment happy-dom */

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navigation = vi.hoisted(() => ({
  problemSourceNotice: null as { itemId: string; itemTitle: string } | null,
  dismissProblemSourceNotice: vi.fn(),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => navigation,
}));

import { ProblemSourceUnavailableDialog } from './ProblemSourceUnavailableDialog';

describe('ProblemSourceUnavailableDialog', () => {
  beforeEach(() => {
    navigation.problemSourceNotice = {
      itemId: 'missing-source',
      itemTitle: 'Almost Ready Problem',
    };
    navigation.dismissProblemSourceNotice.mockReset();
  });

  it('explains that the page stayed closed and dismisses without navigation', () => {
    render(<ProblemSourceUnavailableDialog />);

    expect(screen.getByRole('dialog', { name: 'Problem not ready yet' })).toBeTruthy();
    expect(
      screen.getByText(/Practice code for Almost Ready Problem isn’t available right now/),
    ).toBeTruthy();
    const dismiss = screen.getByRole('button', { name: 'Got it' });
    expect(document.activeElement).toBe(dismiss);

    fireEvent.click(dismiss);
    expect(navigation.dismissProblemSourceNotice).toHaveBeenCalledOnce();
  });

  it('locks page scrolling while the notice is open', () => {
    const { unmount } = render(<ProblemSourceUnavailableDialog />);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});
