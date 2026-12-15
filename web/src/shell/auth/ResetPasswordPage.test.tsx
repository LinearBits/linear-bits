/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';

const { mockResetPassword, mockForgotPassword, mockGoHome } = vi.hoisted(() => ({
  mockResetPassword: vi.fn(),
  mockForgotPassword: vi.fn(),
  mockGoHome: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    resetPassword: mockResetPassword,
    forgotPassword: mockForgotPassword,
  }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: mockGoHome }),
}));

import { ResetPasswordPage } from './ResetPasswordPage';

describe('ResetPasswordPage route synchronization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResetPassword.mockResolvedValue({});
    mockForgotPassword.mockResolvedValue({});
    window.history.replaceState({}, '', '/reset-password?token=first-token');
  });

  it('resets stale form state and submits the token selected by browser history', async () => {
    const { container } = render(<ResetPasswordPage />);
    const inputs = container.querySelectorAll<HTMLInputElement>(
      'input[autocomplete="new-password"]',
    );
    const password = inputs[0]!;
    const confirm = inputs[1]!;
    fireEvent.change(password, { target: { value: 'StrongPass1!' } });
    fireEvent.change(confirm, { target: { value: 'StrongPass1!' } });

    act(() => {
      window.history.pushState({}, '', '/reset-password?token=second-token');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await waitFor(() => expect((password as HTMLInputElement).value).toBe(''));

    fireEvent.change(password, { target: { value: 'NewStrongPass2!' } });
    fireEvent.change(confirm, { target: { value: 'NewStrongPass2!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    await waitFor(() =>
      expect(mockResetPassword).toHaveBeenCalledWith('second-token', 'NewStrongPass2!'),
    );
  });

  it('does not consume a token owned by a different route during navigation', () => {
    window.history.replaceState({}, '', '/reset-password');
    render(<ResetPasswordPage />);

    act(() => {
      window.history.pushState({}, '', '/redeem?token=gift-token');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(window.location.pathname).toBe('/redeem');
    expect(window.location.search).toBe('?token=gift-token');
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it('drops the held reset token on route leave and ignores its in-flight response', async () => {
    let resolveReset: ((value: object) => void) | undefined;
    mockResetPassword.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveReset = resolve;
      }),
    );
    const { container } = render(<ResetPasswordPage />);
    const inputs = container.querySelectorAll<HTMLInputElement>(
      'input[autocomplete="new-password"]',
    );
    fireEvent.change(inputs[0]!, { target: { value: 'StrongPass1!' } });
    fireEvent.change(inputs[1]!, { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    await act(async () => {
      history.pushState(null, '', '/redeem?token=gift-token');
      window.dispatchEvent(new PopStateEvent('popstate'));
      resolveReset?.({});
      await Promise.resolve();
    });

    expect(location.search).toBe('?token=gift-token');
    expect(screen.queryByText(/Password updated/i)).toBeNull();

    act(() => {
      history.pushState(null, '', '/reset-password');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByRole('button', { name: /Update password/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Send reset link/i })).toBeTruthy();
  });

  it('retains and removes the reset token during the StrictMode development remount', async () => {
    const { container } = render(
      <StrictMode>
        <ResetPasswordPage />
      </StrictMode>,
    );

    await waitFor(() => expect(window.location.search).toBe(''));
    expect(container.querySelectorAll('input[autocomplete="new-password"]')).toHaveLength(2);
  });

  it('says why the submit button is disabled when the passwords differ', () => {
    // The button is disabled until they match, so `onReset`'s mismatch guard
    // could never fire: the user was left with a dead button and no reason.
    const { container } = render(<ResetPasswordPage />);
    const inputs = container.querySelectorAll<HTMLInputElement>(
      'input[autocomplete="new-password"]',
    );
    const password = inputs[0]!;
    const confirm = inputs[1]!;

    expect(screen.queryByText(/do not match/i)).toBeNull();

    fireEvent.change(password, { target: { value: 'StrongPass1!' } });
    fireEvent.change(confirm, { target: { value: 'StrongPass2!' } });

    expect(screen.getByText(/do not match/i)).toBeTruthy();
    expect(confirm.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('button', { name: /Update password/i })).toHaveProperty(
      'disabled',
      true,
    );

    fireEvent.change(confirm, { target: { value: 'StrongPass1!' } });
    expect(screen.queryByText(/do not match/i)).toBeNull();
    expect(screen.getByRole('button', { name: /Update password/i })).toHaveProperty(
      'disabled',
      false,
    );
  });

  it('uses workspace navigation when leaving the reset route', () => {
    window.history.replaceState({}, '', '/reset-password');
    render(<ResetPasswordPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Back to LinearBits' }));

    expect(mockGoHome).toHaveBeenCalledOnce();
  });

  it('reports a completed reset as signed out', async () => {
    const { container } = render(<ResetPasswordPage />);
    const inputs = container.querySelectorAll<HTMLInputElement>(
      'input[autocomplete="new-password"]',
    );
    fireEvent.change(inputs[0]!, { target: { value: 'StrongPass1!' } });
    fireEvent.change(inputs[1]!, { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    await waitFor(() => expect(screen.getByText('Password updated')).toBeTruthy());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/Sign in with your new password/i)).toBeTruthy();
  });

  it('shows a failed password reset and lets the user retry', async () => {
    mockResetPassword.mockRejectedValueOnce(new Error('Network error — check your connection'));
    const { container } = render(<ResetPasswordPage />);
    const inputs = container.querySelectorAll<HTMLInputElement>(
      'input[autocomplete="new-password"]',
    );
    fireEvent.change(inputs[0]!, { target: { value: 'StrongPass1!' } });
    fireEvent.change(inputs[1]!, { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Network error — check your connection',
    );
    expect(
      (screen.getByRole('button', { name: /Update password/i }) as HTMLButtonElement).disabled,
    ).toBe(false);
    expect(screen.queryByText('Password updated')).toBeNull();
  });

  it('shows a failed reset-link request and lets the user retry', async () => {
    window.history.replaceState({}, '', '/reset-password');
    mockForgotPassword.mockRejectedValueOnce(new Error('Network error — check your connection'));
    render(<ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'sam@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Network error — check your connection',
    );
    expect(
      (screen.getByRole('button', { name: 'Send reset link' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('ignores a stale reset response after navigating to a different token', async () => {
    let resolveReset: ((value: object) => void) | undefined;
    mockResetPassword.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveReset = resolve;
      }),
    );
    const { container } = render(<ResetPasswordPage />);
    const inputs = container.querySelectorAll<HTMLInputElement>(
      'input[autocomplete="new-password"]',
    );
    fireEvent.change(inputs[0]!, { target: { value: 'StrongPass1!' } });
    fireEvent.change(inputs[1]!, { target: { value: 'StrongPass1!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    await act(async () => {
      window.history.pushState({}, '', '/reset-password?token=second-token');
      window.dispatchEvent(new PopStateEvent('popstate'));
      resolveReset?.({});
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(
        container.querySelector<HTMLInputElement>('input[autocomplete="new-password"]')?.value,
      ).toBe(''),
    );
    expect(screen.queryByText(/password updated/i)).toBeNull();
    expect(screen.getByText('Choose a new password')).toBeTruthy();
  });
});
