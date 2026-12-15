/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fetchAdminBillingGrants,
  revokeAdminBillingGrant,
} from '@linearbits/shared/billing/adminApi';
import { type AdminBillingGrant } from '@linearbits/shared/billing/types';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { BillingGrantLifecycle } from './BillingGrantLifecycle';

vi.mock('@linearbits/shared/billing/adminApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  )),
  fetchAdminBillingGrants: vi.fn(),
  revokeAdminBillingGrant: vi.fn(),
}));

const grant: AdminBillingGrant = {
  id: '11111111-1111-4111-8111-111111111111',
  profile_id: '22222222-2222-4222-8222-222222222222',
  profile_label: 'ada@example.com',
  source_kind: 'admin',
  reason: 'Support exception',
  entitlement_key: 'ai_requests',
  entitlement_kind: 'meter',
  content_ref_type: '',
  content_ref_id: '',
  meter_amount: 10,
  starts_at: '2026-08-16T00:00:00Z',
  expires_at: null,
  revoked_at: null,
  created_at: '2026-08-16T00:00:00Z',
  state: 'active',
  revocable: true,
};

describe('BillingGrantLifecycle', () => {
  beforeEach(() => {
    vi.mocked(fetchAdminBillingGrants).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [grant], total: 1 },
    });
    vi.mocked(revokeAdminBillingGrant).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        id: grant.id,
        revoked_at: '2026-08-16T01:00:00Z',
        reversed_meter_amount: 7,
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('requires a reason and confirmation before revoking an active manual grant', async () => {
    render(
      <ToastProvider>
        <BillingGrantLifecycle />
      </ToastProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke' }));
    expect(
      (screen.getByRole('button', { name: 'Review revocation' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Revocation reason' }), {
      target: { value: 'Customer request' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Review revocation' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke grant' }));
    await waitFor(() =>
      expect(revokeAdminBillingGrant).toHaveBeenCalledWith(grant.id, 'Customer request'),
    );
    expect(fetchAdminBillingGrants).toHaveBeenCalledWith({
      state: 'active',
      q: '',
      source_kind: 'admin',
      start: 0,
      end: 50,
    });
  });

  it('loads the next grant page without dropping the first one', async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      ...grant,
      id: `grant-${index}`,
      profile_label: index === 0 ? grant.profile_label : `person-${index}@example.com`,
    }));
    const nextGrant = {
      ...grant,
      id: '33333333-3333-4333-8333-333333333333',
      profile_label: 'next@example.com',
    };
    vi.mocked(fetchAdminBillingGrants)
      .mockResolvedValueOnce({ ok: true, status: 200, data: { rows: firstPage, total: 51 } })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { rows: [nextGrant], total: 51 } });
    render(
      <ToastProvider>
        <BillingGrantLifecycle />
      </ToastProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Show more grants' }));
    expect(await screen.findByText('next@example.com')).toBeTruthy();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(fetchAdminBillingGrants).toHaveBeenLastCalledWith({
      state: 'active',
      q: '',
      source_kind: 'admin',
      start: 50,
      end: 100,
    });
  });

  it('keeps the loaded grants on screen while the next page loads', async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      ...grant,
      id: `grant-${index}`,
      profile_label: index === 0 ? grant.profile_label : `person-${index}@example.com`,
    }));
    type GrantsResult = Awaited<ReturnType<typeof fetchAdminBillingGrants>>;
    let resolveNext: (value: GrantsResult) => void = () => {};
    vi.mocked(fetchAdminBillingGrants)
      .mockResolvedValueOnce({ ok: true, status: 200, data: { rows: firstPage, total: 51 } })
      .mockImplementationOnce(
        () =>
          new Promise<GrantsResult>((resolve) => {
            resolveNext = resolve;
          }),
      );
    render(
      <ToastProvider>
        <BillingGrantLifecycle />
      </ToastProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Show more grants' }));
    // "Show more" used to replace all fifty rows with a spinner until it landed.
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(screen.queryByText('Loading grants…')).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Show more grants' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    await act(async () => {
      resolveNext({ ok: true, status: 200, data: { rows: [], total: 50 } });
    });
  });

  it('defaults to admin grants and refetches when the source filter changes', async () => {
    const tokenGrant: AdminBillingGrant = {
      ...grant,
      id: '55555555-5555-4555-8555-555555555555',
      profile_label: 'token@example.com',
      source_kind: 'token',
      revocable: false,
    };
    vi.mocked(fetchAdminBillingGrants)
      .mockResolvedValueOnce({ ok: true, status: 200, data: { rows: [grant], total: 1 } })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { rows: [grant, tokenGrant], total: 2 },
      });
    render(
      <ToastProvider>
        <BillingGrantLifecycle />
      </ToastProvider>,
    );
    expect(await screen.findByText('ada@example.com')).toBeTruthy();
    const select = screen.getByRole('combobox', { name: 'Grant source' }) as HTMLSelectElement;
    expect(select.value).toBe('admin');
    expect(screen.getByText('1 active manual grant')).toBeTruthy();
    const adaRow = screen.getByText('ada@example.com').closest('article');
    expect(adaRow && within(adaRow).getByText('Admin')).toBeTruthy();

    fireEvent.change(select, { target: { value: 'all' } });
    expect(await screen.findByText('token@example.com')).toBeTruthy();
    expect(fetchAdminBillingGrants).toHaveBeenLastCalledWith({
      state: 'active',
      q: '',
      source_kind: 'all',
      start: 0,
      end: 50,
    });
    const tokenRow = screen.getByText('token@example.com').closest('article');
    expect(tokenRow && within(tokenRow).getByText('Token unlock')).toBeTruthy();
    expect(screen.getByText('2 active grants')).toBeTruthy();
  });

  it('shows a loading failure without claiming there are no grants', async () => {
    vi.mocked(fetchAdminBillingGrants).mockRejectedValueOnce(new Error('Network unavailable'));
    render(
      <ToastProvider>
        <BillingGrantLifecycle />
      </ToastProvider>,
    );
    expect((await screen.findByRole('alert')).textContent).toContain('Network unavailable');
    expect(screen.queryByText('No active manual grants.')).toBeNull();
  });

  it('ignores a slow earlier response that lands after a newer one', async () => {
    const activeGrant: AdminBillingGrant = {
      ...grant,
      id: '33333333-3333-4333-8333-333333333333',
      profile_label: 'slow@example.com',
    };
    const historyGrant: AdminBillingGrant = {
      ...grant,
      id: '44444444-4444-4444-8444-444444444444',
      profile_label: 'fast@example.com',
      state: 'revoked',
      revocable: false,
    };
    type GrantsResult = Awaited<ReturnType<typeof fetchAdminBillingGrants>>;
    let resolveActive: (value: GrantsResult) => void = () => {};
    vi.mocked(fetchAdminBillingGrants)
      .mockImplementationOnce(
        () =>
          new Promise<GrantsResult>((resolve) => {
            resolveActive = resolve;
          }),
      )
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { rows: [historyGrant], total: 1 },
      });
    render(
      <ToastProvider>
        <BillingGrantLifecycle />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'history' }));
    expect(await screen.findByText('fast@example.com')).toBeTruthy();
    await act(async () => {
      resolveActive({ ok: true, status: 200, data: { rows: [activeGrant], total: 1 } });
    });
    expect(screen.queryByText('slow@example.com')).toBeNull();
    expect(screen.getByText('fast@example.com')).toBeTruthy();
    expect(screen.getByText('1 history manual grant')).toBeTruthy();
  });

  it('opens a grant card in the details sidebar and revokes from there', async () => {
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <BillingGrantLifecycle />
        </AdminDetailHost>
      </ToastProvider>,
    );
    const card = await screen.findByRole('article', { name: /ada@example\.com/ });
    fireEvent.click(card);

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'ada@example.com' })).toBeTruthy();
    expect(within(sidebar).getByText(grant.id)).toBeTruthy();
    expect(within(sidebar).getByText('Support exception')).toBeTruthy();
    expect(card.getAttribute('aria-current')).toBe('true');

    // The sidebar's Revoke opens the same reason-first flow on the card.
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Revoke' }));
    expect(screen.getByRole('textbox', { name: 'Revocation reason' })).toBeTruthy();
    expect(revokeAdminBillingGrant).not.toHaveBeenCalled();
  });

  it('opens a grant card from the keyboard', async () => {
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <BillingGrantLifecycle />
        </AdminDetailHost>
      </ToastProvider>,
    );
    const card = await screen.findByRole('article', { name: /ada@example\.com/ });
    expect(card.getAttribute('tabindex')).toBe('0');
    fireEvent.keyDown(card, { key: 'Enter' });
    expect(await screen.findByTestId('admin-detail-sidebar')).toBeTruthy();
  });
});
