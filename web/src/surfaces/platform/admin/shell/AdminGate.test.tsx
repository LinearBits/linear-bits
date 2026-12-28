/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  profile: null as Record<string, unknown> | null,
  isAdmin: false,
  authUnavailable: false,
  signInPassword: vi.fn(),
  startPhoneOtp: vi.fn(),
  verifyPhoneOtp: vi.fn(),
  signOut: vi.fn(),
  clearAuthCallbackError: vi.fn(),
  refreshProfile: vi.fn(),
  impersonating: false,
  impersonatorEmail: null as string | null,
  stopImpersonation: vi.fn(),
  phoneEnabled: true,
  providersLoading: false,
}));

vi.mock('./adminAuth', () => ({
  useAuth: () => ({
    configured: true,
    loading: false,
    providers: {
      phone: { enabled: auth.phoneEnabled, channels: ['sms', 'whatsapp'] },
    },
    authCallbackError: null,
    ...auth,
  }),
}));

const env = vi.hoisted(() => ({ identifier: '' }));

vi.mock('@/lib/adminAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/adminAccess')>()),
  configuredAdminIdentifier: () => env.identifier,
}));

const openAuthDialog = vi.hoisted(() => vi.fn());
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));

import { AdminGate } from './AdminGate';

function openPasswordOrPhone() {
  fireEvent.click(screen.getByRole('button', { name: 'Use password or phone' }));
}

describe('AdminGate login entry', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    auth.profile = null;
    auth.isAdmin = false;
    auth.authUnavailable = false;
    auth.signInPassword.mockResolvedValue({});
    auth.startPhoneOtp.mockResolvedValue({ challengeId: 'challenge-1', expiresIn: 300 });
    auth.verifyPhoneOtp.mockResolvedValue({});
    auth.signOut.mockResolvedValue(undefined);
    auth.refreshProfile.mockResolvedValue(undefined);
    auth.impersonating = false;
    auth.impersonatorEmail = null;
    auth.stopImpersonation.mockResolvedValue({});
    auth.phoneEnabled = true;
    auth.providersLoading = false;
    env.identifier = '';
  });

  it('opens the shared LinearBits sign-in as the primary way in', () => {
    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'LinearBits Admin' })).toBeTruthy();
    expect(screen.queryByLabelText('Email or username')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with LinearBits' }));
    expect(openAuthDialog).toHaveBeenCalledWith({ tab: 'login', source: 'admin' });
    expect(screen.queryByText('Admin content')).toBeNull();
  });

  it('keeps password sign-in with a username behind the fallback toggle', async () => {
    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );

    const toggle = screen.getByRole('button', { name: 'Use password or phone' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    openPasswordOrPhone();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-controls')).toBe('admin-signin-fallback');

    const form = screen.getByLabelText('Email or username').closest('form')!;
    fireEvent.change(screen.getByLabelText('Email or username'), { target: { value: 'admin' } });
    fireEvent.change(form.querySelector('input[type="password"]')!, {
      target: { value: 'secret' },
    });
    fireEvent.submit(form);

    await waitFor(() => expect(auth.signInPassword).toHaveBeenCalledWith('admin', 'secret'));
    expect(screen.queryByText('Admin content')).toBeNull();
  });

  it('uses one roving tab stop and arrow keys for sign-in methods', () => {
    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );
    openPasswordOrPhone();

    const password = screen.getByRole('tab', { name: 'Password' });
    const phone = screen.getByRole('tab', { name: 'Phone' });
    expect(password.getAttribute('tabindex')).toBe('0');
    expect(phone.getAttribute('tabindex')).toBe('-1');

    password.focus();
    fireEvent.keyDown(password, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(phone);
    expect(phone.getAttribute('aria-selected')).toBe('true');
    expect(phone.getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(
      'admin-signin-tab-phone',
    );

    fireEvent.keyDown(phone, { key: 'Home' });
    expect(document.activeElement).toBe(password);
    expect(password.getAttribute('aria-selected')).toBe('true');
  });

  it('does not expose tabpanel semantics without a matching sign-in tab', () => {
    auth.phoneEnabled = false;
    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );
    openPasswordOrPhone();

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('tabpanel')).toBeNull();
    const passwordPanel = screen.getByLabelText('Password').closest('.space-y-4');
    expect(passwordPanel?.getAttribute('id')).toBeNull();
    expect(passwordPanel?.getAttribute('aria-labelledby')).toBeNull();
  });

  it('keeps every sign-in control at least one touch target tall', () => {
    const { container } = render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );

    const expectTouchHeight = () => {
      for (const control of container.querySelectorAll<HTMLElement>('button, input, a')) {
        expect(control.className).toContain('min-h-11');
      }
    };
    expectTouchHeight();
    openPasswordOrPhone();
    expectTouchHeight();
    fireEvent.click(screen.getByRole('tab', { name: 'Phone' }));
    expectTouchHeight();
  });

  it('requests and verifies a WhatsApp admin sign-in code', async () => {
    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );
    openPasswordOrPhone();

    fireEvent.click(screen.getByRole('tab', { name: 'Phone' }));
    fireEvent.change(screen.getByLabelText(/Phone number/i), {
      target: { value: '+1.555.123.4567' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }));

    // Wait on the rendered code step, not on the mock call. `startPhoneOtp` is
    // invoked synchronously by the click, so a `waitFor` on the spy can resolve
    // a scheduler tick before React commits the `challenge` state — RTL turns
    // act() off for the duration of `waitFor` and drains with `setTimeout(0)`,
    // which under a saturated worker can beat the MessageChannel task carrying
    // the re-render. The code field and the relabelled submit button are the
    // only proof that commit landed, so query for them and let `findBy*` retry.
    const codeField = await screen.findByLabelText(/Verification code/i);
    expect(auth.startPhoneOtp).toHaveBeenCalledWith('+15551234567', 'whatsapp');

    fireEvent.change(codeField, { target: { value: '1234567890' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Verify and sign in' }));

    await waitFor(() =>
      expect(auth.verifyPhoneOtp).toHaveBeenCalledWith('challenge-1', '1234567890'),
    );
  });

  it('preserves the deep-link path after a newly authenticated admin signs in', async () => {
    const childRender = vi.fn();

    function LocationProbe() {
      return <output data-testid="location">{useLocation().pathname}</output>;
    }

    function ProtectedContent() {
      childRender();
      return <div>Admin content</div>;
    }

    const view = () => (
      <MemoryRouter initialEntries={['/content']}>
        <LocationProbe />
        <AdminGate>
          <ProtectedContent />
        </AdminGate>
      </MemoryRouter>
    );
    const { rerender } = render(view());
    expect(screen.getByTestId('location').textContent).toBe('/content');

    auth.profile = { id: 'admin-1', email: 'admin@example.com', admin_role: 'admin' };
    auth.isAdmin = true;
    rerender(view());

    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/content'));
    expect(screen.getByText('Admin content')).toBeTruthy();
    expect(childRender).toHaveBeenCalledTimes(1);
  });

  // A 5xx or a network failure leaves `profile` null while `configured` stays
  // true, so the gate used to answer an outage with a sign-in form whose every
  // submit came back as a generic credential error.
  it('says the API is unreachable instead of asking for credentials it cannot check', async () => {
    auth.authUnavailable = true;

    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: 'Admin API unreachable' })).toBeTruthy();
    expect(screen.queryByLabelText('Email or username')).toBeNull();

    expect(screen.getByRole('button', { name: 'Retry connection' }).className).toContain(
      'min-h-11',
    );
    expect(screen.getByRole('link', { name: 'Back to LinearBits' }).className).toContain(
      'min-h-11',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry connection' }));
    await waitFor(() => expect(auth.refreshProfile).toHaveBeenCalledTimes(1));
  });

  // The field used to drop keystrokes past 72 bytes, which both truncated a
  // pasted passphrase in silence and made this error unreachable.
  it('accepts an over-long password and explains why it is refused', async () => {
    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );
    openPasswordOrPhone();

    const form = screen.getByLabelText('Email or username').closest('form')!;
    const password = form.querySelector('input[type="password"]') as HTMLInputElement;
    const tooLong = 'x'.repeat(90);
    fireEvent.change(screen.getByLabelText('Email or username'), { target: { value: 'admin' } });
    fireEvent.change(password, { target: { value: tooLong } });
    expect(password.value).toBe(tooLong);

    fireEvent.submit(form);

    await waitFor(() => expect(screen.getByRole('alert').textContent).toBeTruthy());
    expect(auth.signInPassword).not.toHaveBeenCalled();
  });

  it('offers an exit from an impersonated session instead of locking the operator out', async () => {
    auth.profile = { id: 'user-9', email: 'grace@example.com', admin_role: '' };
    auth.isAdmin = false;
    auth.impersonating = true;
    auth.impersonatorEmail = 'admin@example.com';

    render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );

    expect(screen.getByText(/admin@example.com/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Stop viewing as user' }).className).toContain(
      'min-h-11',
    );
    expect(screen.getByRole('link', { name: 'Go to LinearBits' }).className).toContain('min-h-11');
    fireEvent.click(screen.getByRole('button', { name: 'Stop viewing as user' }));

    await waitFor(() => expect(auth.stopImpersonation).toHaveBeenCalledTimes(1));
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});

describe('AdminGate configured sign-in prefill', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    auth.profile = null;
    auth.isAdmin = false;
    auth.signInPassword.mockResolvedValue({});
    auth.signOut.mockResolvedValue(undefined);
    auth.impersonating = false;
    auth.impersonatorEmail = null;
    auth.phoneEnabled = true;
    auth.providersLoading = false;
    env.identifier = 'ops@linearbits.com';
  });

  function renderGate() {
    return render(
      <MemoryRouter>
        <AdminGate>
          <div>Admin content</div>
        </AdminGate>
      </MemoryRouter>,
    );
  }

  it('opens the password form pre-filled with the configured identity', () => {
    renderGate();
    expect(
      screen.getByRole('button', { name: 'Use password or phone' }).getAttribute('aria-expanded'),
    ).toBe('true');
    expect((screen.getByLabelText('Email or username') as HTMLInputElement).value).toBe(
      'ops@linearbits.com',
    );
    expect(screen.queryByText(/only opens for/i)).toBeNull();
  });

  it('admits a granted admin with a different address', () => {
    auth.profile = { id: 'a-2', email: 'someone-else@linearbits.com', admin_role: 'admin' };
    auth.isAdmin = true;

    renderGate();

    expect(screen.getByText('Admin content')).toBeTruthy();
    expect(screen.queryByText('Access denied')).toBeNull();
  });

  it('still refuses a non-admin who happens to be the configured identity', () => {
    auth.profile = { id: 'a-3', email: 'ops@linearbits.com', admin_role: '' };
    auth.isAdmin = false;

    renderGate();

    expect(screen.getByText(/does not have admin access/i)).toBeTruthy();
    expect(screen.queryByText('Admin content')).toBeNull();
  });

  it('does not reject admin access when the prefill is a username', () => {
    env.identifier = 'ops';
    auth.profile = { id: 'a-2', email: 'ops@linearbits.com', admin_role: 'admin' };
    auth.isAdmin = true;

    renderGate();

    expect(screen.getByText('Admin content')).toBeTruthy();
  });
});
