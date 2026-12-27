/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const stopImpersonation = vi.hoisted(() => vi.fn());
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({
    impersonating: true,
    impersonatorEmail: 'admin@example.com',
    profile: { email: 'learner@example.com' },
    stopImpersonation,
  }),
}));

import { ImpersonationBanner } from './ImpersonationBanner';

describe('ImpersonationBanner', () => {
  it('lets the admin try again when leaving view-as throws', async () => {
    stopImpersonation.mockRejectedValueOnce(new Error('offline'));
    render(<ImpersonationBanner />);
    fireEvent.click(screen.getByRole('button', { name: 'Exit view-as' }));
    expect(await screen.findByText(/could not exit view-as/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Exit view-as' })).toHaveProperty('disabled', false);
  });
});
