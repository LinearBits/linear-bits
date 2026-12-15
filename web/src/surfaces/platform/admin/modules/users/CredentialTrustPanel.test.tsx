/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminNavigationGuard } from '@admin/shell/navigationGuard';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { CredentialTrustPanel } from './CredentialTrustPanel';
import {
  listAdminCredentials,
  revokeAdminCredential,
  type AdminCredential,
} from './credentialTrustApi';

vi.mock('./credentialTrustApi', () => ({
  listAdminCredentials: vi.fn(),
  revokeAdminCredential: vi.fn(),
}));
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: downloadCsvMock,
}));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

const credential: AdminCredential = {
  id: 'credential-1',
  profile_id: 'profile-1',
  holder_email: 'grace@example.com',
  holder_name: 'Grace',
  subject_kind: 'certification',
  subject_id: 'dsa-foundations',
  content_version: 'v1',
  status: 'issued',
  public_slug: 'verify-grace',
  signing_key_id: 'key-1',
  issued_at: '2026-08-15T00:00:00Z',
};

function renderPanel(selectedProfileId: string | null = null, initiallySelectedOnly = false) {
  return render(
    <MemoryRouter>
      <AdminNavigationGuard>
        <ToastProvider>
          <CredentialTrustPanel
            selectedProfileId={selectedProfileId}
            initiallySelectedOnly={initiallySelectedOnly}
          />
        </ToastProvider>
      </AdminNavigationGuard>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.mocked(listAdminCredentials).mockResolvedValue({ rows: [credential], total: 1 });
  vi.mocked(revokeAdminCredential).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      ...credential,
      status: 'revoked',
      revoked_at: '2026-08-16T00:00:00Z',
      revocation_reason: 'Signing key compromise',
    },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  recordExportMock.mockResolvedValue(undefined);
});

describe('CredentialTrustPanel', () => {
  it('requires a reason and confirms an audited revocation', async () => {
    renderPanel();
    expect(await screen.findByText(/dsa-foundations/)).toBeTruthy();
    const revoke = screen.getByRole('button', { name: 'Revoke' }) as HTMLButtonElement;
    expect(revoke.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText('Revocation reason'), {
      target: { value: 'Signing key compromise' },
    });
    fireEvent.click(revoke);
    const dialog = screen.getByRole('dialog', { name: 'Revoke certification credential?' });
    expect(within(dialog).getByText(/withholds its signed proof/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke credential' }));

    await waitFor(() =>
      expect(revokeAdminCredential).toHaveBeenCalledWith('credential-1', 'Signing key compromise'),
    );
    await waitFor(() => expect(screen.getAllByText('revoked')).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Revoke' })).toBeNull();
  });

  it('opens a credential in the details sidebar and revokes from there once a reason is in', async () => {
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <ToastProvider>
            <AdminDetailHost resetKey="t">
              <CredentialTrustPanel selectedProfileId={null} />
            </AdminDetailHost>
          </ToastProvider>
        </AdminNavigationGuard>
      </MemoryRouter>,
    );
    const card = (await screen.findByText('certification · dsa-foundations')).closest('li')!;
    fireEvent.keyDown(card, { key: 'Enter' });

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(
      within(sidebar).getByRole('heading', { name: 'certification · dsa-foundations' }),
    ).toBeTruthy();
    expect(sidebar.textContent).toContain('key-1');
    expect(card.getAttribute('aria-current')).toBe('true');
    const revoke = within(sidebar).getByRole('button', { name: 'Revoke' }) as HTMLButtonElement;
    expect(revoke.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/Revocation reason/), {
      target: { value: 'Signing key compromise' },
    });
    const ready = within(screen.getByTestId('admin-detail-sidebar')).getByRole('button', {
      name: 'Revoke',
    }) as HTMLButtonElement;
    expect(ready.disabled).toBe(false);
    fireEvent.click(ready);
    expect(screen.getByRole('dialog', { name: 'Revoke certification credential?' })).toBeTruthy();
  });

  it('explains why the scope and revoke controls are disabled', async () => {
    renderPanel(null);
    const scope = await screen.findByLabelText('Selected account only');
    expect((scope as HTMLInputElement).disabled).toBe(true);
    expect(scope.closest('label')?.getAttribute('title')).toBe(
      'Select an account on the Accounts tab first',
    );
    const revoke = (await screen.findByRole('button', { name: 'Revoke' })) as HTMLButtonElement;
    expect(revoke.disabled).toBe(true);
    expect(revoke.getAttribute('title')).toBe('Enter a revocation reason above');

    fireEvent.change(screen.getByLabelText(/Revocation reason/), {
      target: { value: 'Signing key compromise' },
    });
    expect(revoke.disabled).toBe(false);
    expect(revoke.getAttribute('title')).toBeNull();
  });

  it('offers a retry when the credential search fails', async () => {
    vi.mocked(listAdminCredentials).mockRejectedValueOnce(new Error('Search backend down'));
    renderPanel(null);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Search backend down');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    await screen.findByText('certification · dsa-foundations');
    expect(listAdminCredentials).toHaveBeenCalledTimes(2);
  });

  it('can scope trust investigations to the selected account', async () => {
    renderPanel('profile-1');
    await screen.findByText(/dsa-foundations/);
    fireEvent.click(screen.getByLabelText('Selected account only'));

    await waitFor(() =>
      expect(listAdminCredentials).toHaveBeenLastCalledWith(
        expect.objectContaining({ profileId: 'profile-1' }),
      ),
    );
  });

  it('starts the selected-account list at page one when the account changes', async () => {
    vi.mocked(listAdminCredentials).mockResolvedValue({ rows: [credential], total: 120 });
    const view = renderPanel('profile-1', true);
    await screen.findByText(/dsa-foundations/);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(listAdminCredentials).toHaveBeenLastCalledWith(
        expect.objectContaining({ profileId: 'profile-1', start: 50 }),
      ),
    );

    view.rerender(
      <MemoryRouter>
        <AdminNavigationGuard>
          <ToastProvider>
            <CredentialTrustPanel selectedProfileId="profile-2" initiallySelectedOnly />
          </ToastProvider>
        </AdminNavigationGuard>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(listAdminCredentials).toHaveBeenLastCalledWith(
        expect.objectContaining({ profileId: 'profile-2', start: 0 }),
      ),
    );
    // The new account's list was never asked for the old account's page.
    expect(listAdminCredentials).not.toHaveBeenCalledWith(
      expect.objectContaining({ profileId: 'profile-2', start: 50 }),
    );
  });

  it('opens directly in the selected account scope from a row action', async () => {
    renderPanel('profile-1', true);

    await screen.findByText(/dsa-foundations/);
    expect((screen.getByLabelText('Selected account only') as HTMLInputElement).checked).toBe(true);
    expect(listAdminCredentials).toHaveBeenLastCalledWith(
      expect.objectContaining({ profileId: 'profile-1' }),
    );
  });

  it('ignores an older credential search response', async () => {
    let release!: (value: { rows: AdminCredential[]; total: number }) => void;
    vi.mocked(listAdminCredentials)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          release = resolve;
        }),
      )
      .mockResolvedValueOnce({ rows: [], total: 0 });
    renderPanel();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'revoked' } });
    expect(await screen.findByText('No credentials match these filters.')).toBeTruthy();

    await act(async () => {
      release({ rows: [credential], total: 1 });
    });
    expect(screen.queryByText(/dsa-foundations/)).toBeNull();
  });

  it('exports the filtered credentials after the audit row, in server-sized pages', async () => {
    renderPanel('profile-1', true);
    await screen.findByText(/dsa-foundations/);
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'revoked' } });
    await waitFor(() =>
      expect(listAdminCredentials).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'revoked', profileId: 'profile-1' }),
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(listAdminCredentials).toHaveBeenLastCalledWith({
      status: 'revoked',
      profileId: 'profile-1',
      start: 0,
      end: 200,
    });
    expect(recordExportMock).toHaveBeenCalledWith('credential_trust', 1, {
      q: undefined,
      status: 'revoked',
      profile_id: 'profile-1',
    });
    expect(recordExportMock.mock.invocationCallOrder[0]!).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
    expect(downloadCsvMock.mock.calls[0]![0]).toBe('credentials');
    expect(downloadCsvMock.mock.calls[0]![2]).toEqual([credential]);
  });

  it('builds no credentials file when the export cannot be audited', async () => {
    recordExportMock.mockRejectedValueOnce(new Error('audit down'));
    renderPanel();
    await screen.findByText(/dsa-foundations/);
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(recordExportMock).toHaveBeenCalledTimes(1));
    expect(downloadCsvMock).not.toHaveBeenCalled();
    expect(await screen.findByText('audit down')).toBeTruthy();
  });
});
