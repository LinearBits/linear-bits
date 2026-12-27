/** @vitest-environment happy-dom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  token: 'invite-token',
  invite: undefined as unknown,
  profile: null as unknown,
  company: null as unknown,
  billing: null as unknown,
}));
const fns = vi.hoisted(() => ({
  acceptCompanyInvite: vi.fn(),
  forgetHeldToken: vi.fn(),
  openAuthDialog: vi.fn(),
  refreshCompanyPage: vi.fn(async () => undefined),
  refreshEntitlements: vi.fn(async () => undefined),
  refreshProfile: vi.fn(async () => undefined),
}));

vi.mock('@/platform/api/enterpriseApi', () => ({ acceptCompanyInvite: fns.acceptCompanyInvite }));
vi.mock('@/platform/api/queries/enterpriseQueries', () => ({
  useCompanyInvite: () => state.invite,
  useCompanyPage: () => ({ data: state.company, isPending: false }),
  refreshCompanyPage: fns.refreshCompanyPage,
}));
vi.mock('@/hooks/useDocumentTitle', () => ({ useDocumentTitle: vi.fn() }));
vi.mock('@/store/workspace', () => ({ useWorkspaceNavigation: () => ({ goHome: vi.fn() }) }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({ refresh: fns.refreshEntitlements, me: state.billing }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    profile: state.profile,
    identityEpoch: 1,
    refreshProfile: fns.refreshProfile,
  }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: fns.openAuthDialog }));
vi.mock('@/store/billing/tokensStore', () => ({ refreshTokens: vi.fn(async () => undefined) }));
vi.mock('./oneTimeToken', () => ({
  useOneTimeToken: () => [state.token, vi.fn()],
  forgetHeldToken: fns.forgetHeldToken,
}));

import { PlatformQueryError } from '@/platform/api/query/accountQuery';
import { JoinCompanyPage } from './JoinCompanyPage';

function spentInvite() {
  return {
    data: undefined,
    isPending: false,
    error: new PlatformQueryError({
      ok: false,
      status: 404,
      error: 'this invitation is no longer valid',
    }),
  };
}

describe('JoinCompanyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.token = 'invite-token';
    state.company = null;
    state.billing = null;
    state.invite = { data: { company_name: 'Acme' }, isPending: false, error: null };
    state.profile = { id: 'me', email: 'pat@acme.com', is_anonymous: false };
  });

  it('joins only on the button, then refreshes the new access', async () => {
    fns.acceptCompanyInvite.mockResolvedValue({
      ok: true,
      status: 200,
      data: { company_name: 'Acme' },
    });
    render(<JoinCompanyPage />);
    expect(fns.acceptCompanyInvite).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Join as pat@acme.com' }));
    expect(await screen.findByText('You joined Acme')).toBeTruthy();
    expect(fns.acceptCompanyInvite).toHaveBeenCalledWith('invite-token');
    expect(fns.forgetHeldToken).toHaveBeenCalledWith('enterprise/join');
    await waitFor(() => expect(fns.refreshEntitlements).toHaveBeenCalled());
    expect(fns.refreshProfile).toHaveBeenCalled();
  });

  it('shows a guest who is inviting them, and signs them in first', () => {
    state.profile = null;
    render(<JoinCompanyPage />);
    expect(screen.getByText('Join Acme')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to join' }));
    expect(fns.openAuthDialog).toHaveBeenCalled();
  });

  it('keeps the invitation when joining is refused', async () => {
    fns.acceptCompanyInvite.mockResolvedValue({
      ok: false,
      status: 409,
      error: 'every seat is taken — add seats first',
    });
    render(<JoinCompanyPage />);
    fireEvent.click(screen.getByRole('button', { name: /Join as/ }));
    expect(await screen.findByText('Every seat is taken — add seats first.')).toBeTruthy();
    expect(fns.forgetHeldToken).not.toHaveBeenCalled();
  });

  it('welcomes someone whose sign-in already took the seat and spent the link', () => {
    state.invite = spentInvite();
    state.company = { company_name: 'Acme', has_seat: true };
    state.billing = { company_access_until: '2099-01-25T12:00:00Z' };
    render(<JoinCompanyPage />);
    expect(screen.getByText('You are in Acme')).toBeTruthy();
    expect(screen.getByText(/Your company pays for Pro/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers a retry, not a new invitation, when the server could not be reached', () => {
    const refetch = vi.fn();
    state.invite = {
      data: undefined,
      isPending: false,
      error: new PlatformQueryError({ ok: false, status: 503, error: 'Request failed (503)' }),
      refetch,
    };
    render(<JoinCompanyPage />);
    expect(screen.queryByText(/send a new one/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('explains a link that stopped working', () => {
    state.invite = spentInvite();
    render(<JoinCompanyPage />);
    expect(screen.getByRole('alert').textContent).toBe(
      'This invitation is no longer valid. Ask the person who invited you to send a new one.',
    );
  });
});
