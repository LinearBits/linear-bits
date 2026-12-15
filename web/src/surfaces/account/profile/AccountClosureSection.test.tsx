/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountClosureSection } from './AccountClosureSection';

const mocks = vi.hoisted(() => ({
  closeMyAccount: vi.fn(),
  exportMyData: vi.fn(),
  completeAccountClosure: vi.fn(),
  startPhoneOtp: vi.fn(),
  verifyPhoneOtp: vi.fn(),
  signInWithWallet: vi.fn(),
  signInPassword: vi.fn(),
  startGoogleSignIn: vi.fn(),
  startGitHubSignIn: vi.fn(),
  providers: {
    phone: { enabled: false, channels: [] as string[] },
    wallet: { enabled: false },
  } as {
    phone: { enabled: boolean; channels: string[] };
    wallet: { enabled: boolean };
    google?: { enabled: boolean };
    github?: { enabled: boolean };
  },
  profile: { id: 'profile-1', email: 'ada@example.com' } as {
    id: string;
    email: string;
    admin_role?: string;
    is_admin?: boolean;
  } | null,
}));

vi.mock('@/platform/api/profileApi', () => ({
  closeMyAccount: mocks.closeMyAccount,
  exportMyData: mocks.exportMyData,
}));
vi.mock('@/shell/auth', () => ({
  useAuth: () => ({
    profile: mocks.profile,
    completeAccountClosure: mocks.completeAccountClosure,
    providers: mocks.providers,
    startPhoneOtp: mocks.startPhoneOtp,
    verifyPhoneOtp: mocks.verifyPhoneOtp,
    signInWithWallet: mocks.signInWithWallet,
    signInPassword: mocks.signInPassword,
    startGoogleSignIn: mocks.startGoogleSignIn,
    startGitHubSignIn: mocks.startGitHubSignIn,
  }),
}));

beforeEach(() => {
  mocks.profile = { id: 'profile-1', email: 'ada@example.com' };
  mocks.closeMyAccount.mockReset();
  mocks.exportMyData.mockReset();
  mocks.closeMyAccount.mockResolvedValue({ ok: true, data: { subscription_ended: true } });
  mocks.exportMyData.mockResolvedValue({ ok: true, data: { account: {} } });
  mocks.completeAccountClosure.mockReset();
  mocks.providers = { phone: { enabled: false, channels: [] }, wallet: { enabled: false } };
  mocks.startPhoneOtp.mockReset();
  mocks.verifyPhoneOtp.mockReset();
  mocks.signInWithWallet.mockReset();
  mocks.startPhoneOtp.mockResolvedValue({ challengeId: 'challenge-1', expiresIn: 600 });
  mocks.verifyPhoneOtp.mockResolvedValue({});
  mocks.signInWithWallet.mockResolvedValue({});
  mocks.signInPassword.mockReset();
  mocks.signInPassword.mockResolvedValue({});
  mocks.startGoogleSignIn.mockReset();
  mocks.startGoogleSignIn.mockReturnValue({});
  mocks.startGitHubSignIn.mockReset();
  mocks.startGitHubSignIn.mockReturnValue({});
  // jsdom/happy-dom have no object URLs; the download helper needs both.
  URL.createObjectURL = vi.fn(() => 'blob:mock');
  URL.revokeObjectURL = vi.fn();
});

function openCloseFlow() {
  render(<AccountClosureSection />);
  fireEvent.click(screen.getByRole('button', { name: /Close my account/ }));
}

/** jest-dom matchers are not installed here; read the DOM property directly. */
function closeButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: /Permanently close/ }) as HTMLButtonElement;
}

function typeConfirmation(value: string) {
  fireEvent.change(screen.getByLabelText(/to confirm/), { target: { value } });
}

describe('AccountClosureSection', () => {
  it('will not close until the exact account email is typed', () => {
    openCloseFlow();
    expect(closeButton().disabled).toBe(true);

    // A near-miss must not arm it — this action is irreversible.
    typeConfirmation('ada@example');
    expect(closeButton().disabled).toBe(true);
    expect(mocks.closeMyAccount).not.toHaveBeenCalled();
  });

  it('closes the account once the email matches', async () => {
    openCloseFlow();
    typeConfirmation('ada@example.com');
    fireEvent.click(closeButton());

    await waitFor(() => expect(mocks.closeMyAccount).toHaveBeenCalledWith('ada@example.com', ''));
    await waitFor(() => expect(mocks.completeAccountClosure).toHaveBeenCalledWith('profile-1'));
  });

  it('tells the customer nothing was deleted when closure fails', async () => {
    // The server cancels billing first and aborts on failure, so a rejection
    // means the account survived. Leaving someone guessing right after they
    // asked to be forgotten is the worst possible moment for ambiguity.
    mocks.closeMyAccount.mockResolvedValue({
      ok: false,
      error: 'could not cancel your subscription, so nothing was deleted — please try again',
    });
    openCloseFlow();
    typeConfirmation('ada@example.com');
    fireEvent.click(closeButton());

    expect(await screen.findByText(/nothing was deleted/)).toBeTruthy();
    expect(mocks.completeAccountClosure).not.toHaveBeenCalled();
  });

  it('keeps the server reassurance on a failed closure and shows learner copy offline', async () => {
    // closeMyAccount reports no status, as the real wrapper does.
    mocks.closeMyAccount.mockResolvedValue({
      ok: false,
      error: 'could not cancel your subscription, so nothing was deleted — please try again',
    });
    openCloseFlow();
    typeConfirmation('ada@example.com');
    fireEvent.click(closeButton());
    expect(await screen.findByText(/nothing was deleted/)).toBeTruthy();

    mocks.exportMyData.mockResolvedValue({ ok: false, error: 'Failed to fetch' });
    fireEvent.click(screen.getByRole('button', { name: /Download my data/ }));
    expect(await screen.findByText(/couldn.t reach the server/i)).toBeTruthy();
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
  });

  it('does not promise a rollback when the closure response lacks details', async () => {
    mocks.closeMyAccount.mockResolvedValue({ ok: false, error: '' });
    openCloseFlow();
    typeConfirmation('ada@example.com');
    fireEvent.click(closeButton());

    expect(
      await screen.findByText('Could not finish closing your account. Please try again.'),
    ).toBeTruthy();
    expect(mocks.completeAccountClosure).not.toHaveBeenCalled();
  });

  it('lets someone back out of the flow', () => {
    openCloseFlow();
    fireEvent.click(screen.getByRole('button', { name: /Keep my account/ }));
    expect(screen.queryByRole('button', { name: /Permanently close/ })).toBeNull();
  });

  it('downloads the export', async () => {
    render(<AccountClosureSection />);
    fireEvent.click(screen.getByRole('button', { name: /Download my data/ }));

    await waitFor(() => expect(mocks.exportMyData).toHaveBeenCalledWith('profile-1'));
    await waitFor(() => expect(URL.createObjectURL).toHaveBeenCalled());
  });

  it('surfaces an export failure instead of downloading an empty file', async () => {
    mocks.exportMyData.mockResolvedValue({ ok: false, error: 'could not build your export' });
    render(<AccountClosureSection />);
    fireEvent.click(screen.getByRole('button', { name: /Download my data/ }));

    expect(await screen.findByText('could not build your export')).toBeTruthy();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('does not download an old account export after the account changes', async () => {
    let finishExport!: (result: { ok: true; data: { profile_id: string } }) => void;
    mocks.exportMyData.mockReturnValue(
      new Promise((resolve) => {
        finishExport = resolve;
      }),
    );
    const { rerender } = render(<AccountClosureSection />);
    fireEvent.click(screen.getByRole('button', { name: /Download my data/ }));
    await waitFor(() => expect(mocks.exportMyData).toHaveBeenCalledWith('profile-1'));

    mocks.profile = { id: 'profile-2', email: 'grace@example.com' };
    rerender(<AccountClosureSection />);
    await act(async () => finishExport({ ok: true, data: { profile_id: 'profile-1' } }));

    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('does not finish an old account closure after the account changes', async () => {
    let finishClose!: (result: { ok: true }) => void;
    mocks.closeMyAccount.mockReturnValue(
      new Promise((resolve) => {
        finishClose = resolve;
      }),
    );
    const { rerender } = render(<AccountClosureSection />);
    fireEvent.click(screen.getByRole('button', { name: /Close my account/ }));
    typeConfirmation('ada@example.com');
    fireEvent.click(closeButton());
    await waitFor(() => expect(mocks.closeMyAccount).toHaveBeenCalled());

    mocks.profile = { id: 'profile-2', email: 'grace@example.com' };
    rerender(<AccountClosureSection />);
    await act(async () => finishClose({ ok: true }));

    expect(mocks.completeAccountClosure).not.toHaveBeenCalled();
  });

  it('clears typed closure confirmation when another account becomes active', () => {
    const { rerender } = render(<AccountClosureSection />);
    fireEvent.click(screen.getByRole('button', { name: /Close my account/ }));
    typeConfirmation('ada@example.com');
    expect(closeButton().disabled).toBe(false);

    mocks.profile = { id: 'profile-2', email: 'ada@example.com' };
    rerender(<AccountClosureSection />);

    expect(screen.queryByRole('button', { name: /Permanently close/ })).toBeNull();
  });

  it('points an account with no email at support when it cannot sign in again here', () => {
    // Without phone or wallet sign-in there is no way to re-confirm in place,
    // so a prompt here would be an unfulfillable dead end.
    mocks.profile = { id: 'profile-1', email: '' };
    render(<AccountClosureSection />);
    expect(screen.queryByRole('button', { name: /Close my account/ })).toBeNull();
    expect(screen.getByText(/no email on file/)).toBeTruthy();
  });

  it('closes a phone account after a fresh phone code and the typed phrase', async () => {
    mocks.profile = { id: 'profile-1', email: '' };
    mocks.providers = { phone: { enabled: true, channels: ['sms'] }, wallet: { enabled: false } };
    openCloseFlow();
    typeConfirmation('close my account');
    // The phrase alone is not enough: the owner signs in again first.
    expect(closeButton().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '+1 (555) 010-4567' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await waitFor(() => expect(mocks.startPhoneOtp).toHaveBeenCalledWith('+15550104567', 'sms'));
    fireEvent.change(await screen.findByLabelText('Code from your phone'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    await waitFor(() => expect(mocks.verifyPhoneOtp).toHaveBeenCalledWith('challenge-1', '123456'));
    await screen.findByText(/Close the account within 10 minutes/);

    expect(closeButton().disabled).toBe(false);
    fireEvent.click(closeButton());
    await waitFor(() => expect(mocks.closeMyAccount).toHaveBeenCalledWith('close my account', ''));
    await waitFor(() => expect(mocks.completeAccountClosure).toHaveBeenCalledWith('profile-1'));
  });

  it('closes a wallet account after a fresh wallet signature', async () => {
    mocks.profile = { id: 'profile-1', email: '' };
    mocks.providers = { phone: { enabled: false, channels: [] }, wallet: { enabled: true } };
    openCloseFlow();
    expect(screen.queryByLabelText('Phone number')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign with my wallet' }));
    await waitFor(() => expect(mocks.signInWithWallet).toHaveBeenCalledTimes(1));
    typeConfirmation('Close my account');
    await waitFor(() => expect(closeButton().disabled).toBe(false));
    fireEvent.click(closeButton());
    await waitFor(() => expect(mocks.closeMyAccount).toHaveBeenCalledWith('Close my account', ''));
  });

  it('asks again when the server finds the sign-in too old', async () => {
    mocks.profile = { id: 'profile-1', email: '' };
    mocks.providers = { phone: { enabled: false, channels: [] }, wallet: { enabled: true } };
    mocks.closeMyAccount.mockResolvedValue({
      ok: false,
      status: 403,
      error: 'sign in again to confirm it is you, then close the account within 10 minutes',
    });
    openCloseFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Sign with my wallet' }));
    typeConfirmation('close my account');
    await waitFor(() => expect(closeButton().disabled).toBe(false));
    fireEvent.click(closeButton());

    expect((await screen.findByRole('alert')).textContent).toMatch(/sign in again/);
    expect(closeButton().disabled).toBe(true);
    expect(mocks.completeAccountClosure).not.toHaveBeenCalled();
  });

  it('asks an email account for its password when the server finds the sign-in too old', async () => {
    mocks.closeMyAccount
      .mockResolvedValueOnce({
        ok: false,
        error: 'sign in again to confirm it is you, then close the account within 10 minutes',
      })
      .mockResolvedValueOnce({ ok: true });
    openCloseFlow();
    // A fresh session closes in one step, so nothing asks for a password yet.
    expect(screen.queryByLabelText('Password')).toBeNull();
    typeConfirmation('ada@example.com');
    fireEvent.click(closeButton());

    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'hunter2' } });
    expect(closeButton().disabled).toBe(true);
    expect(mocks.completeAccountClosure).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm password' }));
    await waitFor(() =>
      expect(mocks.signInPassword).toHaveBeenCalledWith('ada@example.com', 'hunter2'),
    );
    await screen.findByText(/Close the account within 10 minutes/);
    expect(closeButton().disabled).toBe(false);
    fireEvent.click(closeButton());
    await waitFor(() => expect(mocks.closeMyAccount).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.completeAccountClosure).toHaveBeenCalledWith('profile-1'));
  });

  it('lets an OAuth email account sign in again instead of typing a password', async () => {
    mocks.providers = {
      phone: { enabled: false, channels: [] },
      wallet: { enabled: false },
      google: { enabled: true },
      github: { enabled: false },
    };
    mocks.closeMyAccount.mockResolvedValue({
      ok: false,
      error: 'sign in again to confirm it is you, then close the account within 10 minutes',
    });
    mocks.signInPassword.mockResolvedValue({ error: 'invalid credentials' });
    openCloseFlow();
    typeConfirmation('ada@example.com');
    fireEvent.click(closeButton());

    fireEvent.change(await screen.findByLabelText('Password'), { target: { value: 'guess' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm password' }));
    expect(await screen.findByText(/invalid credentials/)).toBeTruthy();
    expect(closeButton().disabled).toBe(true);

    expect(screen.queryByRole('button', { name: /with GitHub/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in again with Google' }));
    expect(mocks.startGoogleSignIn).toHaveBeenCalledTimes(1);
    expect(mocks.completeAccountClosure).not.toHaveBeenCalled();
  });

  it('keeps the close button off when the wallet signature fails', async () => {
    mocks.profile = { id: 'profile-1', email: '' };
    mocks.providers = { phone: { enabled: false, channels: [] }, wallet: { enabled: true } };
    mocks.signInWithWallet.mockResolvedValue({ error: 'signature rejected' });
    openCloseFlow();
    fireEvent.click(screen.getByRole('button', { name: 'Sign with my wallet' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/signature rejected/);
    typeConfirmation('close my account');
    expect(closeButton().disabled).toBe(true);
  });

  it('frees the form again when the wallet signature throws instead of answering', async () => {
    mocks.profile = { id: 'profile-1', email: '' };
    mocks.providers = { phone: { enabled: false, channels: [] }, wallet: { enabled: true } };
    mocks.signInWithWallet.mockRejectedValue(new Error('extension crashed'));
    openCloseFlow();
    const sign = screen.getByRole('button', { name: 'Sign with my wallet' }) as HTMLButtonElement;
    fireEvent.click(sign);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Could not confirm it is you/);
    expect(
      (screen.getByRole('button', { name: 'Sign with my wallet' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it.each(['owner', 'admin', 'support', 'editor'])(
    'hides self-serve closure for %s staff',
    (role) => {
      mocks.profile = { id: 'profile-1', email: 'ada@example.com', admin_role: role };
      render(<AccountClosureSection />);

      expect(screen.getByText(/requires help from another administrator/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Close my account/ })).toBeNull();
      expect(screen.getByRole('button', { name: /Download my data/ })).toBeTruthy();
      expect(mocks.closeMyAccount).not.toHaveBeenCalled();
    },
  );

  it('hides self-serve closure for a legacy administrator', () => {
    mocks.profile = { id: 'profile-1', email: 'ada@example.com', is_admin: true };
    render(<AccountClosureSection />);

    expect(screen.queryByRole('button', { name: /Close my account/ })).toBeNull();
    expect(screen.getByText(/requires help from another administrator/)).toBeTruthy();
  });
});
