// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LearnDashboard } from './LearnDashboard';

const mockAuth = vi.hoisted(() => ({
  isAnonymous: false,
}));

const nav = vi.hoisted(() => ({
  enterBrowse: vi.fn(),
  enterCourseMap: vi.fn(),
  enterDojo: vi.fn(),
  enterPlans: vi.fn(),
}));

const access = vi.hoisted(() => ({
  canMark: true,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    canMark: access.canMark,
    pending: access.pending,
    planUnresolved: access.planUnresolved,
    needsSignIn: mockAuth.isAnonymous,
    requireAccount: access.requireAccount,
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));

vi.mock('./LearnDashboardContent', () => ({
  LearnDashboardContent: () => <div>Command center content</div>,
}));

vi.mock('@/shell/auth/AuthPopover', () => ({ AuthPopover: () => null }));

vi.mock('./arcade/LearnArcade', () => ({
  LearnArcade: ({ guest }: { guest: boolean }) => (
    <section data-testid="arcade" data-guest={guest ? 'true' : undefined}>
      <h1 id="learning-dashboard-title">Learn algorithms</h1>
    </section>
  ),
}));

vi.mock('@/surfaces/commerce/billing/usage/ProAllowanceHud', () => ({
  ProAllowanceHud: () => null,
}));
vi.mock('@/surfaces/commerce/billing/usage/QuotaWarningBanner', () => ({
  QuotaWarningBanner: () => null,
}));

describe('LearnDashboard', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn');
    mockAuth.isAnonymous = false;
    access.canMark = true;
    access.pending = false;
    access.planUnresolved = false;
    access.requireAccount.mockClear();
    Object.values(nav).forEach((fn) => fn.mockClear());
  });

  it('owns scrolling for the learning dashboard', async () => {
    const { container } = render(<LearnDashboard />);

    expect(await screen.findByText('Command center content')).toBeTruthy();
    const body = container.firstElementChild as HTMLElement;
    // Hub stage is absolute + overflow-clip (not flex); h-full makes this the scroller.
    expect(body.className).toContain('learning-dashboard-body');
    expect(body.className).toContain('h-full');
    expect(body.className).toContain('overflow-y-auto');
    expect(body.dataset.canvas).toBe('arcade');
    expect(body.getAttribute('aria-labelledby')).toBe('learning-dashboard-title');
  });

  it('sets the document title', () => {
    render(<LearnDashboard />);

    expect(document.title).toBe('My Learning Studio · LinearBits');
  });

  it('opens on the command center first, with the warm-up arcade tucked below for Pro', async () => {
    render(<LearnDashboard />);

    expect(await screen.findByText('Command center content')).toBeTruthy();
    const arcade = screen.getByTestId('arcade');
    const overview = document.getElementById('learn-panel-overview')!;
    expect(
      overview.compareDocumentPosition(arcade) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Unlock Pro|Sign in to save/i })).toBeNull();
  });

  it('shows guests the same arcade with a sign-in strip instead of a locked wall', () => {
    mockAuth.isAnonymous = true;
    access.canMark = false;
    render(<LearnDashboard />);

    expect(screen.getByTestId('arcade').dataset.guest).toBe('true');
    expect(screen.queryByText('Command center content')).toBeNull();
    expect(screen.queryByText('Locked')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to save' }));
    expect(access.requireAccount).toHaveBeenCalledOnce();
  });

  it('offers a Starter account a Pro upgrade under the arcade', () => {
    access.canMark = false;
    render(<LearnDashboard />);

    expect(screen.getByTestId('arcade').dataset.guest).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock Pro' }));
    expect(access.requireAccount).toHaveBeenCalledOnce();
  });

  it('keeps saved insights hidden while personalization entitlement settles', () => {
    access.canMark = false;
    access.pending = true;
    render(<LearnDashboard />);

    expect(screen.getByTestId('arcade')).toBeTruthy();
    expect(screen.queryByText('Command center content')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Preparing your workspace');
    expect(screen.queryByRole('button', { name: /Unlock Pro/i })).toBeNull();
  });

  it('keeps saved insights hidden when the plan read failed', () => {
    access.canMark = false;
    access.planUnresolved = true;
    render(<LearnDashboard />);

    expect(screen.queryByText('Command center content')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Checking your saved learning access');
    expect(screen.queryByRole('button', { name: /Unlock Pro/i })).toBeNull();
  });
});
