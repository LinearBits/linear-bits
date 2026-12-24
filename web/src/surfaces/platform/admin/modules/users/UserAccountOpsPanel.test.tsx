/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@linearbits/shared/api/types';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { AdminNavigationGuard } from '@admin/shell/navigationGuard';
import { UserAccountOpsPanel } from './UserAccountOpsPanel';
import { fetchUserErpWorkspaces } from './erpWorkspacesApi';
import {
  addUserNote,
  adjustUserXp,
  anonymizeUser,
  fetchUserActivity,
  fetchUserSessions,
  forceLogoutUser,
  impersonateUser,
  reactivateUser,
  revokeUserSession,
  sendUserPasswordReset,
  suspendUser,
} from './usersApi';

const role = vi.hoisted(() => ({ value: 'admin' }));
const auth = vi.hoisted(() => ({
  profile: { id: 'admin-1' } as { id: string },
  refreshProfile: vi.fn(),
}));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminRole: () => role.value,
  useIsPlatformOwner: () => role.value === 'owner',
  // Mirrors the module model: the owner and support may edit users, editor may
  // not. Revenue is owner-only (migration 335). Impersonate and anonymize are a
  // second, narrower gate — owner only.
  useAdminPermission: (resource: string) =>
    resource === 'billing'
      ? role.value === 'owner'
      : role.value === 'owner' || role.value === 'support',
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => auth,
}));

// Rejections from a confirm action are what the real ConfirmDialog renders
// beside its button, so they are recorded rather than swallowed.
const confirmErrors = vi.hoisted(() => [] as string[]);

vi.mock('@admin/shell/overlays', () => ({
  ConfirmDialog: ({
    open,
    title,
    description,
    confirmLabel,
    confirmText,
    onConfirm,
  }: {
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    confirmText?: string;
    onConfirm: () => Promise<void>;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <p>{description}</p>
        {confirmText ? <p>Type {confirmText} to confirm</p> : null}
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            void onConfirm().catch((err: unknown) => {
              confirmErrors.push(err instanceof Error ? err.message : String(err));
            })
          }
        >
          {confirmLabel}
        </button>
      </div>
    ) : null,
}));

vi.mock('./usersApi', () => ({
  addUserNote: vi.fn(),
  adjustUserXp: vi.fn(),
  anonymizeUser: vi.fn(),
  fetchUserActivity: vi.fn(),
  fetchUserSessions: vi.fn(),
  forceLogoutUser: vi.fn(),
  impersonateUser: vi.fn(),
  reactivateUser: vi.fn(),
  revokeUserSession: vi.fn(),
  sendUserPasswordReset: vi.fn(),
  suspendUser: vi.fn(),
}));

vi.mock('./erpWorkspacesApi', () => ({ fetchUserErpWorkspaces: vi.fn() }));

const user: Profile = {
  id: 'user-2',
  email: 'grace@example.com',
  display_name: 'Grace',
  avatar_seed: 'grace',
  is_admin: false,
  admin_role: '',
  is_anonymous: false,
  xp: 10,
  level: 2,
  plan_id: 'pro',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  account_status: 'active',
};

function success<T>(data: T) {
  return { ok: true as const, status: 200, data };
}

/** Stands in for a dirty editor elsewhere in the console. */
function DirtyOwner() {
  useUnsavedChangesWarning(true);
  return null;
}

function renderPanel(onUpdated = vi.fn(), subject: Profile = user) {
  return {
    onUpdated,
    ...render(
      <MemoryRouter>
        <ToastProvider>
          <UserAccountOpsPanel user={subject} onUpdated={onUpdated} />
        </ToastProvider>
      </MemoryRouter>,
    ),
  };
}

beforeEach(() => {
  role.value = 'owner';
  auth.profile = { id: 'admin-1' };
  auth.refreshProfile.mockResolvedValue(undefined);
  vi.mocked(fetchUserActivity).mockResolvedValue({ ok: true, data: [] });
  vi.mocked(fetchUserSessions).mockResolvedValue({ ok: true, data: [] });
  vi.mocked(fetchUserErpWorkspaces).mockResolvedValue({
    ok: false,
    status: 404,
    error: 'Not found',
  });
  vi.mocked(addUserNote).mockResolvedValue(success({ ok: true }));
  vi.mocked(revokeUserSession).mockResolvedValue(success({ ok: true, current: false }));
  vi.mocked(sendUserPasswordReset).mockResolvedValue(success({ ok: true }));
  vi.mocked(adjustUserXp).mockResolvedValue(success({ xp: 35 }));
  vi.mocked(forceLogoutUser).mockResolvedValue(success({ ok: true }));
  vi.mocked(impersonateUser).mockResolvedValue(success({ ok: true }));
  vi.mocked(anonymizeUser).mockResolvedValue(success({ ok: true, subscription_ended: false }));
  vi.mocked(suspendUser).mockResolvedValue(
    success({ ok: true, account_status: 'suspended', subscription_ended: false }),
  );
  vi.mocked(reactivateUser).mockResolvedValue(
    success({ ok: true, account_status: 'active', subscription_ended: false }),
  );
});

afterEach(() => {
  cleanup();
  confirmErrors.length = 0;
  vi.clearAllMocks();
});

describe('UserAccountOpsPanel', () => {
  it('requires an audited reason before suspending access and cancels billing', async () => {
    const { onUpdated } = renderPanel();
    const suspend = screen.getByRole('button', { name: 'Suspend account' });
    expect((suspend as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/subscription is cancelled/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Account status reason'), {
      target: { value: 'Confirmed account takeover' },
    });
    fireEvent.click(suspend);
    const dialog = screen.getByRole('dialog', { name: 'Suspend grace@example.com?' });
    expect(within(dialog).getByText(/blocks every login and session/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend account' }));

    await waitFor(() =>
      expect(suspendUser).toHaveBeenCalledWith('user-2', 'Confirmed account takeover'),
    );
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('re-reads the activity trail after an operation writes to it', async () => {
    renderPanel();
    expect(await screen.findByText('No recorded activity.')).toBeTruthy();
    expect(fetchUserActivity).toHaveBeenCalledTimes(1);

    vi.mocked(fetchUserActivity).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 9,
          action: 'account_suspend',
          resource: 'profiles',
          record_id: 'user-2',
          summary: 'Suspended account grace@example.com: takeover',
          actor_email: 'owner@example.com',
          created_at: '2026-10-01T10:00:00Z',
        },
      ],
    });
    fireEvent.change(screen.getByLabelText('Account status reason'), {
      target: { value: 'takeover' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suspend account' }));
    const dialog = screen.getByRole('dialog', { name: 'Suspend grace@example.com?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend account' }));

    // The suspension's own audit row used to stay invisible until the operator
    // opened another account and came back.
    expect(await screen.findByText('account suspend')).toBeTruthy();
    expect(fetchUserActivity).toHaveBeenCalledTimes(2);
  });

  it('reactivates a suspended account without restoring old sessions', async () => {
    const suspended = {
      ...user,
      account_status: 'suspended' as const,
      suspension_reason: 'Chargeback review',
      suspended_at: '2026-08-15T00:00:00Z',
    };
    renderPanel(vi.fn(), suspended);

    expect(screen.getByText('Account suspended')).toBeTruthy();
    expect(screen.getByText(/Chargeback review/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Account status reason'), {
      target: { value: 'Identity verified' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reactivate account' }));
    const dialog = screen.getByRole('dialog', { name: 'Reactivate grace@example.com?' });
    expect(within(dialog).getByText(/old sessions stay revoked/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reactivate account' }));

    await waitFor(() => expect(reactivateUser).toHaveBeenCalledWith('user-2', 'Identity verified'));
  });
  it('routes the billing handoff through the unsaved-changes guard', async () => {
    // The XP and role editors sit in the panels either side of this one, and a
    // plain <Link> changed route with no prompt: `beforeunload` never fires on
    // an in-app navigation.
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <DirtyOwner />
          <ToastProvider>
            <UserAccountOpsPanel user={user} />
          </ToastProvider>
        </AdminNavigationGuard>
      </MemoryRouter>,
    );
    await act(async () => Promise.resolve());

    fireEvent.click(screen.getByRole('link', { name: 'Open billing' }));

    expect(screen.getByRole('dialog', { name: /unsaved changes/i })).toBeTruthy();
  });

  it('lets support change account status while reserving impersonation and erasure for owners', async () => {
    role.value = 'support';
    renderPanel();
    await act(async () => Promise.resolve());

    // Revenue is owner-only, so support gets no handoff into it.
    expect(screen.queryByRole('link', { name: 'Open billing' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Force logout' })).toBeTruthy();
    expect(screen.getByRole('spinbutton', { name: 'XP amount' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Account status reason'), {
      target: { value: 'Confirmed account takeover' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suspend account' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Suspend grace@example.com?' })).getByRole(
        'button',
        { name: 'Suspend account' },
      ),
    );
    await waitFor(() =>
      expect(suspendUser).toHaveBeenCalledWith('user-2', 'Confirmed account takeover'),
    );
    // Impersonate and anonymize really are full-admin only.
    expect(screen.queryByRole('button', { name: 'View as user' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Anonymize (GDPR)' })).toBeNull();
    expect(
      screen.getByText('View-as and GDPR anonymization are restricted to platform owners.'),
    ).toBeTruthy();
  });

  it('prevents lower-tier operators from changing or signing out higher-tier accounts', () => {
    role.value = 'support';
    renderPanel(vi.fn(), { ...user, is_admin: true, admin_role: 'owner' });
    fireEvent.change(screen.getByLabelText('Account status reason'), {
      target: { value: 'Security review' },
    });

    expect(
      (screen.getByRole('button', { name: 'Suspend account' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Force logout' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByRole('button', { name: 'Force logout' }).getAttribute('title')).toBe(
      'Target outranks your role',
    );
    expect(screen.getByRole('button', { name: 'Suspend account' }).getAttribute('title')).toBe(
      'Target outranks your role',
    );
    // The XP route applies the same rank rule, so it is not offered either.
    for (const name of ['+XP', '−XP']) {
      const button = screen.getByRole('button', { name }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      expect(button.getAttribute('title')).toBe('Target outranks your role');
    }
    expect(screen.getByText(/Target outranks your role:/)).toBeTruthy();
    expect(suspendUser).not.toHaveBeenCalled();
    expect(forceLogoutUser).not.toHaveBeenCalled();
    expect(adjustUserXp).not.toHaveBeenCalled();
  });

  it('asks for the email to be typed before a person is erased', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Anonymize (GDPR)' }));
    const dialog = screen.getByRole('dialog', { name: `Anonymize ${user.email}?` });
    // overlays.test.tsx proves the button stays locked until this text is typed.
    expect(within(dialog).getByText(`Type ${user.email} to confirm`)).toBeTruthy();
    expect(anonymizeUser).not.toHaveBeenCalled();
  });

  it('does not offer suspension or a second anonymization for an anonymous account', () => {
    renderPanel(vi.fn(), { ...user, is_anonymous: true });
    fireEvent.change(screen.getByLabelText('Account status reason'), {
      target: { value: 'Security review' },
    });

    const suspend = screen.getByRole('button', { name: 'Suspend account' }) as HTMLButtonElement;
    const anonymize = screen.getByRole('button', {
      name: 'Anonymize (GDPR)',
    }) as HTMLButtonElement;
    expect(suspend.disabled).toBe(true);
    expect(suspend.getAttribute('title')).toBe('Account is anonymized');
    expect(anonymize.disabled).toBe(true);
    expect(anonymize.getAttribute('title')).toBe('Account is anonymized');
    expect(screen.getByText(/Account is anonymized:/)).toBeTruthy();
  });

  it('hides every account operation from a role the server does not let edit users', async () => {
    role.value = 'editor';
    renderPanel();
    await act(async () => Promise.resolve());

    expect(screen.queryByRole('button', { name: 'Force logout' })).toBeNull();
    expect(screen.queryByRole('spinbutton', { name: 'XP amount' })).toBeNull();
    expect(screen.getByText('Your role cannot run account security operations.')).toBeTruthy();
  });

  it('reports whether anonymizing also ended a live subscription', async () => {
    vi.mocked(anonymizeUser).mockResolvedValue(success({ ok: true, subscription_ended: true }));
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Anonymize (GDPR)' }));
    const dialog = screen.getByRole('dialog', { name: 'Anonymize grace@example.com?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Anonymize' }));

    await waitFor(() =>
      expect(
        screen.getByText('Account anonymized — the active subscription was ended'),
      ).toBeTruthy(),
    );
  });

  it('updates XP with an integer delta and refreshes the selected account', async () => {
    const { onUpdated } = renderPanel();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'XP amount' }), {
      target: { value: '25' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+XP' }));

    await waitFor(() =>
      expect(adjustUserXp).toHaveBeenCalledWith('user-2', 25, expect.any(String)),
    );
    expect(onUpdated).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByText('XP updated → 35')).toBeTruthy());
  });

  it('reports a rejected XP grant without refreshing the selected account', async () => {
    vi.mocked(adjustUserXp).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'XP change refused',
    });
    const { onUpdated } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: '+XP' }));

    await waitFor(() => expect(screen.getByText('XP change refused')).toBeTruthy());
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it('retries an XP grant under one Idempotency-Key and mints a new one after success', async () => {
    vi.mocked(adjustUserXp)
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'Network error' })
      .mockResolvedValue({ ok: true, data: { xp: 35 } });
    renderPanel();
    const amount = screen.getByRole('spinbutton', { name: 'XP amount' });
    const grant = async (value: string, calls: number) => {
      fireEvent.change(amount, { target: { value } });
      fireEvent.click(screen.getByRole('button', { name: '+XP' }));
      await waitFor(() => expect(adjustUserXp).toHaveBeenCalledTimes(calls));
    };
    const keyOf = (call: number) => vi.mocked(adjustUserXp).mock.calls[call]![2];

    // The first response is lost; the server may already have applied it.
    await grant('25', 1);
    await waitFor(() => expect(screen.getByText('Network error')).toBeTruthy());
    await grant('25', 2);
    expect(keyOf(1)).toBe(keyOf(0));
    // A confirmed success settles the key; the same amount again is new.
    await waitFor(() => expect(screen.getByText('XP updated → 35')).toBeTruthy());
    await grant('25', 3);
    expect(keyOf(2)).not.toBe(keyOf(0));
    // A different amount is a different intent.
    await grant('30', 4);
    expect(keyOf(3)).not.toBe(keyOf(2));
  });

  it('does not submit an XP amount outside the profile column range', () => {
    renderPanel();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'XP amount' }), {
      target: { value: '2147483648' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+XP' }));

    expect(adjustUserXp).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a positive whole XP amount up to 2,147,483,647')).toBeTruthy();
  });

  it('does not round a fractional XP amount into a whole number', () => {
    renderPanel();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'XP amount' }), {
      target: { value: '1.0000000000000001' },
    });
    fireEvent.click(screen.getByRole('button', { name: '+XP' }));

    expect(adjustUserXp).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a positive whole XP amount up to 2,147,483,647')).toBeTruthy();
  });

  it('confirms an XP deduction and names the resulting total', async () => {
    const { onUpdated } = renderPanel();
    fireEvent.change(screen.getByRole('spinbutton', { name: 'XP amount' }), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: '−XP' }));

    expect(adjustUserXp).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Remove 4 XP from grace@example.com?' });
    expect(within(dialog).getByText(/drops from 10 to 6 XP/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove XP' }));
    await waitFor(() =>
      expect(adjustUserXp).toHaveBeenCalledWith('user-2', -4, expect.any(String)),
    );
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('keeps a rejected XP deduction in the confirmation dialog', async () => {
    vi.mocked(adjustUserXp).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'XP change refused',
    });
    const { onUpdated } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: '−XP' }));
    fireEvent.click(
      within(
        screen.getByRole('dialog', { name: 'Remove 100 XP from grace@example.com?' }),
      ).getByRole('button', { name: 'Remove XP' }),
    );

    await waitFor(() => expect(confirmErrors).toContain('XP change refused'));
    expect(onUpdated).not.toHaveBeenCalled();
  });

  it('surfaces a failed anonymize even when the panel moved to another account', async () => {
    let release!: (value: { ok: false; status: number; error: string }) => void;
    vi.mocked(anonymizeUser).mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }) as ReturnType<typeof anonymizeUser>,
    );
    const { rerender } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Anonymize (GDPR)' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Anonymize grace@example.com?' })).getByRole(
        'button',
        { name: 'Anonymize' },
      ),
    );

    // The panel is re-pointed at another account while the POST is in flight.
    rerender(
      <MemoryRouter>
        <ToastProvider>
          <UserAccountOpsPanel user={{ ...user, id: 'user-9' }} onUpdated={vi.fn()} />
        </ToastProvider>
      </MemoryRouter>,
    );
    await act(async () => {
      release({ ok: false, status: 500, error: 'Erasure failed' });
    });

    expect(confirmErrors).toContain('Erasure failed');
  });

  it('closes an unconfirmed account action when the target changes', async () => {
    const { rerender } = renderPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Force logout' }));
    expect(screen.getByRole('dialog', { name: 'Force logout grace@example.com?' })).toBeTruthy();

    rerender(
      <MemoryRouter>
        <ToastProvider>
          <UserAccountOpsPanel
            user={{ ...user, id: 'user-9', email: 'other@example.com' }}
            onUpdated={vi.fn()}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(forceLogoutUser).not.toHaveBeenCalled();
  });

  it('requires explicit confirmation for every privileged account action', async () => {
    const { onUpdated } = renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'Force logout' }));
    const logoutDialog = screen.getByRole('dialog', { name: 'Force logout grace@example.com?' });
    // Connected apps hold bearer tokens, not sessions; the copy says they go too.
    expect(
      within(logoutDialog).getByText(/disconnects every app they connected to Jobs/),
    ).toBeTruthy();
    expect(forceLogoutUser).not.toHaveBeenCalled();
    fireEvent.click(within(logoutDialog).getByRole('button', { name: 'Force logout' }));
    await waitFor(() => expect(forceLogoutUser).toHaveBeenCalledWith('user-2'));

    fireEvent.click(screen.getByRole('button', { name: 'View as user' }));
    const viewAsDialog = screen.getByRole('dialog', { name: 'View the app as grace@example.com?' });
    expect(impersonateUser).not.toHaveBeenCalled();
    fireEvent.click(within(viewAsDialog).getByRole('button', { name: 'Start view-as' }));
    await waitFor(() => expect(impersonateUser).toHaveBeenCalledWith('user-2'));

    fireEvent.click(screen.getByRole('button', { name: 'Anonymize (GDPR)' }));
    const anonymizeDialog = screen.getByRole('dialog', { name: 'Anonymize grace@example.com?' });
    expect(anonymizeUser).not.toHaveBeenCalled();
    fireEvent.click(within(anonymizeDialog).getByRole('button', { name: 'Anonymize' }));
    await waitFor(() => expect(anonymizeUser).toHaveBeenCalledWith('user-2'));
    expect(onUpdated).toHaveBeenCalledTimes(1);
  });

  it('re-reads the session after starting view-as so the exit path is reachable', async () => {
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'View as user' }));
    const viewAsDialog = screen.getByRole('dialog', { name: 'View the app as grace@example.com?' });
    fireEvent.click(within(viewAsDialog).getByRole('button', { name: 'Start view-as' }));

    await waitFor(() => expect(impersonateUser).toHaveBeenCalledWith('user-2'));
    await waitFor(() => expect(auth.refreshProfile).toHaveBeenCalledTimes(1));
  });

  it('does not re-read the session when starting view-as fails', async () => {
    vi.mocked(impersonateUser).mockResolvedValue({
      ok: false as const,
      status: 403,
      error: 'cannot impersonate an admin',
    });
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: 'View as user' }));
    const viewAsDialog = screen.getByRole('dialog', { name: 'View the app as grace@example.com?' });
    fireEvent.click(within(viewAsDialog).getByRole('button', { name: 'Start view-as' }));

    await waitFor(() => expect(impersonateUser).toHaveBeenCalledWith('user-2'));
    expect(auth.refreshProfile).not.toHaveBeenCalled();
  });

  it('does not offer view-as for staff or suspended accounts', () => {
    const staff = renderPanel(vi.fn(), { ...user, admin_role: 'support' });
    expect(screen.queryByRole('button', { name: 'View as user' })).toBeNull();
    staff.unmount();

    renderPanel(vi.fn(), { ...user, account_status: 'suspended' });
    expect(screen.queryByRole('button', { name: 'View as user' })).toBeNull();
    expect(impersonateUser).not.toHaveBeenCalled();
  });

  it('warns that force logout on your own account ends your own session', async () => {
    auth.profile = { id: user.id };
    renderPanel();
    await act(async () => Promise.resolve());

    expect(screen.getByText('This is your own account.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'View as user' })).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Anonymize (GDPR)' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText(/Another administrator must change your account status/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Force logout' }));

    const dialog = screen.getByRole('dialog', { name: 'Force logout your own account?' });
    // The server has no self guard here, so the copy is the whole safeguard.
    expect(dialog.textContent).toContain('This ends YOUR OWN session');
    expect(within(dialog).getByRole('button', { name: 'Sign myself out' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign myself out' }));
    await waitFor(() => expect(forceLogoutUser).toHaveBeenCalledWith(user.id));
    await waitFor(() => expect(auth.refreshProfile).toHaveBeenCalledTimes(1));
  });

  it('names the target account in every privileged confirmation', async () => {
    renderPanel();
    await act(async () => Promise.resolve());

    expect(screen.queryByText('This is your own account.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Force logout' }));
    expect(
      screen.getByRole('dialog', { name: 'Force logout grace@example.com?' }).textContent,
    ).toContain('grace@example.com');
  });

  it('distinguishes loading activity from an account with no audit trail', async () => {
    let releaseActivity!: (value: { ok: true; data: [] }) => void;
    vi.mocked(fetchUserActivity).mockReturnValueOnce(
      new Promise((resolve) => {
        releaseActivity = resolve;
      }),
    );
    renderPanel();

    expect(screen.getByText('Recent activity')).toBeTruthy();
    expect(screen.getByText('Loading activity…')).toBeTruthy();

    await act(async () => {
      releaseActivity({ ok: true, data: [] });
      await Promise.resolve();
    });

    await waitFor(() => expect(screen.getByText('No recorded activity.')).toBeTruthy());
    expect(screen.queryByText('Loading activity…')).toBeNull();
  });

  it('keeps the activity heading when the audit read fails', async () => {
    vi.mocked(fetchUserActivity).mockResolvedValue({
      ok: false as const,
      status: 500,
      error: 'audit log unavailable',
    });
    renderPanel();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Activity unavailable: audit log unavailable');
    expect(screen.getByText('Recent activity')).toBeTruthy();
  });
  it('renders staff notes apart from audit actions, with their author', async () => {
    vi.mocked(fetchUserActivity).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 2,
          action: 'note',
          resource: 'profiles',
          record_id: 'user-2',
          summary: 'Promised a refund on the call.\nFollow up Friday.',
          actor_email: 'ops@linearbits.com',
          created_at: '2026-10-20T10:00:00Z',
        },
        {
          id: 1,
          action: 'force_logout',
          resource: 'profiles',
          record_id: 'user-2',
          summary: 'Revoked all sessions for user-2',
          actor_email: 'ops@linearbits.com',
          created_at: '2026-10-19T10:00:00Z',
        },
      ],
    });
    renderPanel();
    const feed = await screen.findByRole('list', { name: 'Account activity' });
    const note = await within(feed).findByText('Staff note');
    const noteItem = note.closest('li')!;
    expect(noteItem.getAttribute('data-activity-kind')).toBe('note');
    expect(within(noteItem).getByText(/ops@linearbits.com/)).toBeTruthy();
    expect(within(noteItem).getByText(/Promised a refund/)).toBeTruthy();
    expect(within(feed).getByText('force logout')).toBeTruthy();
  });

  it('adds a trimmed staff note and re-reads the activity trail', async () => {
    renderPanel();
    await screen.findByText('No recorded activity.');
    expect(fetchUserActivity).toHaveBeenCalledTimes(1);
    const add = screen.getByRole('button', { name: 'Add note' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Staff note'), {
      target: { value: '  Called about billing  ' },
    });
    fireEvent.click(add);
    await waitFor(() => expect(addUserNote).toHaveBeenCalledWith('user-2', 'Called about billing'));
    await waitFor(() => expect(fetchUserActivity).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText('Staff note') as HTMLTextAreaElement).value).toBe('');
    expect(await screen.findByText('Note added')).toBeTruthy();
  });

  it('keeps the note draft when the server refuses it', async () => {
    vi.mocked(addUserNote).mockResolvedValue({ ok: false, status: 400, error: 'note is empty' });
    renderPanel();
    fireEvent.change(await screen.findByLabelText('Staff note'), { target: { value: 'x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    expect(await screen.findByText('note is empty')).toBeTruthy();
    expect((screen.getByLabelText('Staff note') as HTMLTextAreaElement).value).toBe('x');
  });

  it('does not offer the note composer without users edit access', async () => {
    role.value = 'editor';
    renderPanel();
    await screen.findByText('No recorded activity.');
    expect(screen.queryByLabelText('Staff note')).toBeNull();
  });

  it('lists live sessions and revokes one after confirmation', async () => {
    vi.mocked(fetchUserSessions).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'aaaaaaaabbbbbbbb',
          issued_at: '2026-10-01T00:00:00Z',
          expires_at: '2026-10-31T00:00:00Z',
          impersonated: false,
          current: false,
        },
        {
          id: 'ccccccccdddddddd',
          issued_at: '2026-10-02T00:00:00Z',
          expires_at: '2026-11-01T00:00:00Z',
          impersonated: true,
          current: false,
        },
      ],
    });
    renderPanel();
    const list = await screen.findByRole('list', { name: 'Active sessions' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByText('view-as')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Revoke session aaaaaaaa' }));
    const dialog = screen.getByRole('dialog', { name: 'Revoke session aaaaaaaa?' });
    expect(revokeUserSession).not.toHaveBeenCalled();
    // The revoke writes an audit row, so the panel re-reads the server's list.
    vi.mocked(fetchUserSessions).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'ccccccccdddddddd',
          issued_at: '2026-10-02T00:00:00Z',
          expires_at: '2026-11-01T00:00:00Z',
          impersonated: true,
          current: false,
        },
      ],
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke session' }));
    await waitFor(() =>
      expect(revokeUserSession).toHaveBeenCalledWith('user-2', 'aaaaaaaabbbbbbbb'),
    );
    await waitFor(() => expect(fetchUserSessions).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(list).queryByText('aaaaaaaa')).toBeNull());
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(await screen.findByText('Session revoked')).toBeTruthy();
    expect(auth.refreshProfile).not.toHaveBeenCalled();
  });

  it('re-reads the operator session after revoking the session they are using', async () => {
    vi.mocked(fetchUserSessions).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'aaaaaaaabbbbbbbb',
          issued_at: '2026-10-01T00:00:00Z',
          expires_at: '2026-10-31T00:00:00Z',
          impersonated: false,
          current: true,
        },
      ],
    });
    vi.mocked(revokeUserSession).mockResolvedValue(success({ ok: true, current: true }));
    renderPanel();
    expect(await screen.findByText('this browser')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke session aaaaaaaa' }));
    const dialog = screen.getByRole('dialog', { name: 'Revoke session aaaaaaaa?' });
    expect(dialog.textContent).toContain('signs you out immediately');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke session' }));
    await waitFor(() => expect(auth.refreshProfile).toHaveBeenCalled());
  });

  it('keeps a session in the list when the revoke is refused', async () => {
    vi.mocked(fetchUserSessions).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'aaaaaaaabbbbbbbb',
          issued_at: '2026-10-01T00:00:00Z',
          expires_at: '2026-10-31T00:00:00Z',
          impersonated: false,
          current: false,
        },
      ],
    });
    vi.mocked(revokeUserSession).mockResolvedValue({
      ok: false,
      status: 403,
      error: 'that account holds a higher admin role than yours',
    });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke session aaaaaaaa' }));
    const dialog = screen.getByRole('dialog', { name: 'Revoke session aaaaaaaa?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke session' }));
    await waitFor(() =>
      expect(confirmErrors).toContain('that account holds a higher admin role than yours'),
    );
    expect(screen.getByText('aaaaaaaa')).toBeTruthy();
  });

  it('disables per-session revoke for a higher-tier account', async () => {
    role.value = 'support';
    vi.mocked(fetchUserSessions).mockResolvedValue({
      ok: true,
      data: [
        {
          id: 'aaaaaaaabbbbbbbb',
          issued_at: '2026-10-01T00:00:00Z',
          expires_at: '2026-10-31T00:00:00Z',
          impersonated: false,
          current: false,
        },
      ],
    });
    renderPanel(vi.fn(), { ...user, admin_role: 'owner', is_admin: true });
    const revoke = (await screen.findByRole('button', {
      name: 'Revoke session aaaaaaaa',
    })) as HTMLButtonElement;
    expect(revoke.disabled).toBe(true);
    expect(revoke.getAttribute('title')).toBe('Target outranks your role');
  });

  it('confirms and sends a password reset, reserved from legacy support', async () => {
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Send password reset' }));
    const dialog = screen.getByRole('dialog', {
      name: 'Send a password reset to grace@example.com?',
    });
    expect(sendUserPasswordReset).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send reset link' }));
    await waitFor(() => expect(sendUserPasswordReset).toHaveBeenCalledWith('user-2'));
    expect(await screen.findByText('Password reset link sent')).toBeTruthy();

    cleanup();
    role.value = 'support';
    renderPanel();
    await screen.findByText('No recorded activity.');
    expect(screen.queryByRole('button', { name: 'Send password reset' })).toBeNull();
  });

  it('explains why a password reset is unavailable for a suspended account', async () => {
    renderPanel(vi.fn(), { ...user, account_status: 'suspended' });
    const reset = (await screen.findByRole('button', {
      name: 'Send password reset',
    })) as HTMLButtonElement;
    expect(reset.disabled).toBe(true);
    expect(reset.getAttribute('title')).toBe('Reactivate the account before sending a reset');
  });

  it('lists the account’s ERP workspaces beside the ERP Ops deep link', async () => {
    vi.mocked(fetchUserErpWorkspaces).mockResolvedValue({
      ok: true,
      data: {
        workspaces: [
          {
            tenantId: 't-1',
            tenantName: 'Acme Corp',
            role: 'tenant_admin',
            companies: [{ id: 'c-1', name: 'Acme US' }],
            lastLaunchedAt: '',
          },
        ],
        pendingInvitations: [
          {
            invitationId: 'inv-1',
            tenantName: 'Delta Bakery',
            companyName: 'Delta',
            role: 'manager',
            expiresAt: '',
          },
        ],
        emailVerified: true,
      },
    });
    renderPanel();
    const tenant = await screen.findByRole('link', { name: 'Acme Corp' });
    expect(fetchUserErpWorkspaces).toHaveBeenCalledWith('user-2');
    expect(tenant.getAttribute('href')).toBe('/admin/erp?tab=tenants&q=Acme%20Corp');
    expect(screen.getByRole('link', { name: 'Member record' }).getAttribute('href')).toBe(
      '/admin/erp?tab=users&q=grace%40example.com',
    );
    expect(screen.getByText(/Tenant admin/)).toBeTruthy();
    expect(screen.getByText('Delta Bakery · Delta')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open in ERP Ops/ })).toBeTruthy();
  });

  it('keeps only the ERP Ops sentence when the workspace read is refused or unavailable', async () => {
    vi.mocked(fetchUserErpWorkspaces).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'ERP is not mounted',
    });
    renderPanel();
    await waitFor(() => expect(fetchUserErpWorkspaces).toHaveBeenCalled());
    await screen.findByText('No recorded activity.');
    expect(screen.queryByText(/ERP workspaces/)).toBeNull();
    expect(screen.queryByText('ERP is not mounted')).toBeNull();
    expect(
      screen.getByText('Tenant memberships, company roles, and ERP MFA live in ERP Platform Ops.'),
    ).toBeTruthy();
  });
});
