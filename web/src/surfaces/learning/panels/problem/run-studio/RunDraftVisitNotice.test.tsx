/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const access = vi.hoisted(() => ({
  canMark: false,
  canSave: true,
  savesToAccount: false,
  needsSignIn: true,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => false),
}));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

import { RunDraftVisitNotice } from './RunDraftVisitNotice';

describe('RunDraftVisitNotice', () => {
  beforeEach(() => {
    access.canMark = false;
    access.canSave = true;
    access.savesToAccount = false;
    access.needsSignIn = true;
    access.pending = false;
    access.planUnresolved = false;
    access.requireAccount.mockClear();
  });

  afterEach(cleanup);

  it('tells a guest the draft is kept in this browser and offers sign-in', () => {
    render(<RunDraftVisitNotice />);
    const notice = screen.getByRole('note');
    expect(notice.textContent).toContain('Saved in this browser, not in your account.');
    expect(notice.textContent).not.toContain('this visit');
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Sign in and get Pro to save code and custom input to your account',
      }),
    );
    expect(access.requireAccount).toHaveBeenCalledTimes(1);
  });

  it('offers Pro to a signed-in Free account', () => {
    access.needsSignIn = false;
    render(<RunDraftVisitNotice />);
    expect(screen.getByText('Keep it with Pro')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Get Pro to save code and custom input to your account' }),
    ).not.toBeNull();
  });

  it('tells a Pro learner keeping drafts on this device where to change it', () => {
    access.canMark = true;
    access.needsSignIn = false;
    render(<RunDraftVisitNotice />);
    expect(screen.getByRole('note').textContent).toContain('Kept on this device, as you chose.');
    expect(screen.getByRole('link', { name: 'Change' }).getAttribute('href')).toBe('/profile#data');
  });

  it('renders nothing once drafts reach the account', () => {
    access.canMark = true;
    access.savesToAccount = true;
    access.needsSignIn = false;
    const { container } = render(<RunDraftVisitNotice />);
    expect(container.innerHTML).toBe('');
  });

  it('stays quiet while the plan is still being resolved', () => {
    access.pending = true;
    access.planUnresolved = true;
    const { container } = render(<RunDraftVisitNotice />);
    expect(container.innerHTML).toBe('');
  });

  it('stays quiet while identity is unsettled or read-only', () => {
    access.canSave = false;
    const { container } = render(<RunDraftVisitNotice />);
    expect(container.innerHTML).toBe('');
  });

  it('stays quiet for a signed-in learner whose billing read failed', () => {
    access.needsSignIn = false;
    access.planUnresolved = true;
    const { container } = render(<RunDraftVisitNotice />);
    expect(container.innerHTML).toBe('');
  });
});
