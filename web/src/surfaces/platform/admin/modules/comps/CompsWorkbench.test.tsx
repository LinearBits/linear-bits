/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { CompsWorkbench, compWindow } from './CompsWorkbench';
import {
  createComp,
  fetchCompExport,
  listComps,
  resendComp,
  revokeComp,
  type CompRecord,
} from './compsApi';

vi.mock('@admin/shell/console', async () => {
  const actual =
    await vi.importActual<typeof import('@admin/shell/console')>('@admin/shell/console');
  return {
    ...actual,
    AdminConsoleCanvas: ({
      renderPanel,
      channels,
      barExtra,
    }: {
      renderPanel: (kind: string) => React.ReactNode;
      channels: { kind: string }[];
      barExtra?: React.ReactNode;
    }) => (
      <div>
        <div data-testid="bar-extra">{barExtra}</div>
        {channels.map((channel) => (
          <section key={channel.kind} data-testid={'panel-' + channel.kind}>
            {renderPanel(channel.kind)}
          </section>
        ))}
      </div>
    ),
  };
});

vi.mock('./compsApi', async () => {
  const actual = await vi.importActual<typeof import('./compsApi')>('./compsApi');
  return {
    ...actual,
    createComp: vi.fn(),
    fetchCompExport: vi.fn(),
    listComps: vi.fn(),
    resendComp: vi.fn(),
    revokeComp: vi.fn(),
  };
});

const activeGift: CompRecord = {
  id: 'comp-active',
  email: 'ada@example.com',
  plan_id: 'pro',
  duration: 'month',
  note: 'Thank you',
  status: 'active',
  created_at: '2026-08-01T00:00:00Z',
  expires_at: '2026-09-01T00:00:00Z',
  granted_until: '2026-09-01T00:00:00Z',
  redeemed_at: '2026-08-02T00:00:00Z',
  granted_by: 'owner@example.com',
};

const endedGift: CompRecord = {
  ...activeGift,
  id: 'comp-ended',
  email: 'grace@example.com',
  duration: 'week',
  status: 'expired',
};

const viewer = vi.hoisted(() => ({
  profile: {
    id: 'owner-1',
    email: 'admin@linearbits.com',
    admin_role: 'owner',
    admin_modules: {},
  } as unknown,
}));
vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: viewer.profile, isAdmin: true }),
}));

const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', () => ({ downloadCsv: downloadCsvMock }));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

function renderWorkbench(path = '/comps') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <CompsWorkbench />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('CompsWorkbench', () => {
  beforeEach(() => {
    vi.mocked(listComps).mockReset();
    vi.mocked(createComp).mockReset();
    vi.mocked(revokeComp).mockReset();
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: { comps: [activeGift, endedGift], total: 2, live: 1 },
    });
    vi.mocked(createComp).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        id: 'comp-new',
        status: 'pending',
        applied: false,
        message: 'Invitation sent',
      },
    });
    vi.mocked(revokeComp).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, message: 'Ended free access for ada@example.com', revoked_count: 2 },
    });
  });

  afterEach(() => {
    cleanup();
    viewer.profile = {
      id: 'owner-1',
      email: 'admin@linearbits.com',
      admin_role: 'owner',
      admin_modules: {},
    };
  });

  it('shows the gift source and links a referral to its referrer when Accounts is open to the viewer', async () => {
    const referral: CompRecord = {
      ...activeGift,
      id: 'comp-referral',
      email: 'ref@example.com',
      source: 'referral',
      referrer_profile_id: 'profile-ref-1',
    };
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: { comps: [activeGift, referral], total: 2, live: 2 },
    });
    renderWorkbench();
    const table = await screen.findByRole('table', { name: 'Free access gifts' });
    const adminRow = within(table).getByRole('row', { name: /ada@example\.com/i });
    expect(within(adminRow).getByText('Admin')).toBeTruthy();
    const referralRow = within(table).getByRole('row', { name: /ref@example\.com/i });
    expect(within(referralRow).getByText('Referral')).toBeTruthy();
    const link = within(referralRow).getByRole('link', { name: /Referrer/ });
    expect(link.getAttribute('href')).toBe('/admin/users?open=profile-ref-1');

    // The source filter narrows the loaded page in the browser.
    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'referral' } });
    expect(within(table).queryByRole('row', { name: /ada@example\.com/i })).toBeNull();
    expect(within(table).getByRole('row', { name: /ref@example\.com/i })).toBeTruthy();
    expect(vi.mocked(listComps).mock.lastCall?.[0]).not.toHaveProperty('source');
  });

  it('opens a gift in the details sidebar with its referrer and its actions', async () => {
    const invitedReferral: CompRecord = {
      ...activeGift,
      id: 'comp-referral',
      email: 'ref@example.com',
      status: 'pending',
      source: 'referral',
      referrer_profile_id: 'profile-ref-1',
    };
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: { comps: [activeGift, invitedReferral], total: 2, live: 2 },
    });
    render(
      <MemoryRouter initialEntries={['/comps']}>
        <ToastProvider>
          <AdminDetailHost resetKey="t">
            <CompsWorkbench />
          </AdminDetailHost>
        </ToastProvider>
      </MemoryRouter>,
    );
    const table = await screen.findByRole('table', { name: 'Free access gifts' });
    const row = within(table).getByRole('row', { name: /ref@example\.com/i });
    fireEvent.click(within(row).getByText('Invited'));

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'ref@example.com' })).toBeTruthy();
    expect(row.getAttribute('aria-selected')).toBe('true');
    expect(
      within(sidebar)
        .getByRole('link', { name: /Open referrer/ })
        .getAttribute('href'),
    ).toBe('/admin/users?open=profile-ref-1');
    expect(sidebar.textContent).toContain('Claim window');

    fireEvent.click(within(sidebar).getByRole('button', { name: /Resend/ }));
    expect(
      await screen.findByRole('dialog', { name: 'Resend the invitation to ref@example.com?' }),
    ).toBeTruthy();
  });

  it('shows the referrer id without a link when the viewer cannot open Accounts', async () => {
    viewer.profile = { id: 'staff-1', admin_role: 'admin', admin_modules: { comps: 'manage' } };
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        comps: [{ ...activeGift, source: 'referral', referrerProfileId: 'profile-ref-2' }],
        total: 1,
        live: 1,
      },
    });
    renderWorkbench();
    const table = await screen.findByRole('table', { name: 'Free access gifts' });
    expect(within(table).queryByRole('link', { name: /Referrer/ })).toBeNull();
    expect(within(table).getByText(/Referrer profile-/)).toBeTruthy();
  });

  it('revokes the checked gifts one by one and summarises the partial failure', async () => {
    const invited: CompRecord = {
      ...activeGift,
      id: 'comp-invited',
      email: 'bob@example.com',
      status: 'pending',
    };
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: { comps: [activeGift, invited, endedGift], total: 3, live: 2 },
    });
    vi.mocked(revokeComp).mockImplementation(async (id) =>
      id === 'comp-invited'
        ? { ok: false as const, status: 500, error: 'mailer down' }
        : {
            ok: true as const,
            status: 200,
            data: { ok: true, message: 'revoked', revoked_count: 1 },
          },
    );
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });

    const bulk = screen.getByRole('button', { name: /Revoke selected/ });
    expect(bulk.hasAttribute('disabled')).toBe(true);
    // Select all: the ended gift is checked too but is not withdrawable.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(screen.getByRole('button', { name: /Revoke selected \(2\)/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Revoke selected \(2\)/ }));
    expect(revokeComp).not.toHaveBeenCalled();

    const dialog = await screen.findByRole('dialog', { name: 'Revoke 2 gifts?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke selected' }));

    await waitFor(() => expect(revokeComp).toHaveBeenCalledTimes(2));
    expect(vi.mocked(revokeComp).mock.calls.map((call) => call[0])).toEqual([
      'comp-active',
      'comp-invited',
    ]);
    expect(await screen.findByText('1 revoked, 1 failed')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // The list reloads and the selection is cleared.
    await waitFor(() => expect(vi.mocked(listComps).mock.calls.length).toBeGreaterThan(1));
    expect(screen.getByRole('button', { name: /Revoke selected/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('keeps the bulk-revoke dialog open and preserves checked rows when every revocation fails, and clears selection on filter change', async () => {
    vi.mocked(revokeComp).mockResolvedValue({
      ok: false as const,
      status: 503,
      error: 'ledger locked',
    });
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
    fireEvent.click(screen.getByRole('button', { name: /Revoke selected \(1\)/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Revoke 1 gift?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke selected' }));

    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(within(dialog).getByRole('alert').textContent).toContain('ledger locked');
    expect(screen.getByRole('dialog', { name: 'Revoke 1 gift?' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'referral' } });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: /Revoke selected/ }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it('renders the ledger as a semantic table with explicit status and actions', async () => {
    renderWorkbench();

    const table = await screen.findByRole('table', { name: 'Free access gifts' });
    const region = screen.getByRole('region', { name: 'Free access gifts' });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.className).toContain('overflow-auto');
    expect(within(table).getByRole('columnheader', { name: 'Recipient' })).toBeTruthy();
    expect(within(table).getByRole('columnheader', { name: 'Deadline' })).toBeTruthy();
    expect(within(table).getByRole('row', { name: /ada@example\.com/i }).textContent).toContain(
      'Active',
    );
    expect(within(table).getByRole('row', { name: /grace@example\.com/i }).textContent).toContain(
      'Ended',
    );
    expect(within(table).getAllByRole('button', { name: 'Revoke' })).toHaveLength(1);
  });

  it('shows who gave each gift, when, and when it was claimed', async () => {
    renderWorkbench();

    const table = await screen.findByRole('table', { name: 'Free access gifts' });
    expect(within(table).getByRole('columnheader', { name: 'Given by / on' })).toBeTruthy();
    const row = within(table).getByRole('row', { name: /ada@example\.com/i });
    expect(row.textContent).toContain('owner@example.com');
    expect(row.textContent).toContain('Claimed');
  });

  it('reloads the ledger from the bar refresh control', async () => {
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });
    expect(listComps).toHaveBeenCalledTimes(1);

    const bar = within(screen.getByTestId('bar-extra'));
    fireEvent.click(bar.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(listComps).toHaveBeenCalledTimes(2));
  });

  it('keeps the loaded gifts on screen when a refresh fails', async () => {
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });
    vi.mocked(listComps).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'database unavailable',
    });

    fireEvent.click(
      within(screen.getByTestId('bar-extra')).getByRole('button', { name: 'Refresh' }),
    );

    // A failed refresh used to replace the whole ledger with the error.
    expect((await screen.findByRole('alert')).textContent).toContain('database unavailable');
    expect(screen.getByRole('table', { name: 'Free access gifts' })).toBeTruthy();
  });

  it('shows keyboard focus on the visually hidden duration radios', () => {
    renderWorkbench();
    for (const name of ['One week', 'Two weeks', 'One month', 'One year']) {
      const card = screen.getByRole('radio', { name }).closest('label');
      expect(card?.className).toContain('has-[:focus-visible]:ring-2');
    }
  });

  it('does not offer a gift to an address that ends at the @', async () => {
    renderWorkbench();
    fireEvent.change(screen.getByPlaceholderText('friend@example.com'), {
      target: { value: 'friend@' },
    });
    expect(
      (screen.getByRole('button', { name: 'Give free access' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('tells the operator when a confirmed gift was a replay, not a second gift', async () => {
    vi.mocked(createComp).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        id: 'comp-new',
        status: 'pending',
        applied: false,
        message: 'Invitation sent',
        replayed: true,
      },
    });
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });

    fireEvent.change(screen.getByPlaceholderText('friend@example.com'), {
      target: { value: 'ada@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Give free access' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Give free access to ada@example.com?',
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Give free access' }));

    expect(await screen.findByText('Already sent — no second gift created')).toBeTruthy();
    expect(screen.queryByText('Invitation sent')).toBeNull();
  });

  it('confirms the recipient and duration before creating free access', async () => {
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });

    fireEvent.change(screen.getByPlaceholderText('friend@example.com'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Give free access' }));

    expect(createComp).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Give free access to new@example.com?' });
    expect(dialog.textContent).toContain('two weeks of Pro');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Give free access' }));

    await waitFor(() =>
      expect(createComp).toHaveBeenCalledWith(
        {
          email: 'new@example.com',
          duration: 'two_week',
        },
        expect.any(String),
      ),
    );
  });

  it('retries a failed gift under the same key and starts a new one after it lands', async () => {
    vi.mocked(createComp).mockResolvedValueOnce({ ok: false, status: 0, error: 'Network error' });
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });

    const give = async (address: string, calls: number) => {
      fireEvent.change(screen.getByPlaceholderText('friend@example.com'), {
        target: { value: address },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Give free access' }));
      const dialog = await screen.findByRole('dialog', {
        name: `Give free access to ${address}?`,
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Give free access' }));
      await waitFor(() => expect(createComp).toHaveBeenCalledTimes(calls));
    };

    // The response was lost; the operator confirms the same gift again.
    await give('ada@example.com', 1);
    const dialog = await screen.findByRole('dialog', {
      name: 'Give free access to ada@example.com?',
    });
    await within(dialog).findByText('Network error');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Give free access' }));
    await waitFor(() => expect(createComp).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Give free access to ada@example.com?' }),
      ).toBeNull(),
    );

    // A second, deliberate gift to the same address is a new operation.
    await give('ada@example.com', 3);

    const keys = vi.mocked(createComp).mock.calls.map((call) => call[1]);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('keeps the key when only the note changes before a retry', async () => {
    vi.mocked(createComp).mockResolvedValueOnce({ ok: false, status: 0, error: 'Network error' });
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });
    const confirm = async (calls: number) => {
      fireEvent.click(screen.getByRole('button', { name: 'Give free access' }));
      const dialog = await screen.findByRole('dialog', {
        name: 'Give free access to ada@example.com?',
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Give free access' }));
      await waitFor(() => expect(createComp).toHaveBeenCalledTimes(calls));
      return dialog;
    };

    fireEvent.change(screen.getByPlaceholderText('friend@example.com'), {
      target: { value: 'ada@example.com' },
    });
    const dialog = await confirm(1);
    await within(dialog).findByText('Network error');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    // The server matches a replay on address, plan and length — not the note —
    // so a note fixed before the retry must not turn it into a second gift.
    fireEvent.change(screen.getByLabelText('Personal note (optional)'), {
      target: { value: 'Thanks for the report' },
    });
    await confirm(2);

    const keys = vi.mocked(createComp).mock.calls.map((call) => call[1]);
    expect(keys[1]).toBe(keys[0]);
  });

  it('keeps the existing revoke confirmation in front of the mutation', async () => {
    renderWorkbench();
    const table = await screen.findByRole('table', { name: 'Free access gifts' });
    fireEvent.click(within(table).getByRole('button', { name: 'Revoke' }));

    expect(revokeComp).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Revoke this gift?' });
    expect(dialog.textContent).toContain('Other gifts on the account keep running');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke' }));

    await waitFor(() => expect(revokeComp).toHaveBeenCalledWith('comp-active'));
    expect(await screen.findByText('Ended free access for ada@example.com')).toBeTruthy();
  });

  it('shows a list error instead of an empty ledger', async () => {
    vi.mocked(listComps).mockResolvedValue({
      ok: false,
      status: 200,
      error: 'Could not read the gifts list',
    });
    renderWorkbench();
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not read the gifts list',
    );
    expect(screen.queryByText('No free access has been given yet.')).toBeNull();
  });

  it('pages through a ledger longer than one page, newest first', async () => {
    const older: CompRecord = { ...endedGift, id: 'comp-older', email: 'old@example.com' };
    vi.mocked(listComps).mockImplementation(async ({ start = 0 } = {}) => ({
      ok: true as const,
      status: 200,
      data:
        start === 0
          ? { comps: [activeGift, endedGift], total: 52, live: 7 }
          : { comps: [older], total: 52, live: 7 },
    }));
    renderWorkbench();

    await screen.findByRole('table', { name: 'Free access gifts' });
    expect(listComps).toHaveBeenLastCalledWith({ start: 0, end: 50, q: '', status: 'all' });
    // Counts describe the whole ledger, not the page on screen.
    const statCard = (label: string) =>
      screen.getByText(label).closest('.admin-stat-card') as HTMLElement;
    expect(statCard('Live free access').textContent).toContain('7');
    expect(statCard('Gifts given').textContent).toContain('52');
    expect(screen.getByText('Page 1 of 2 · 50 per page')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(await screen.findByRole('row', { name: /old@example\.com/i })).toBeTruthy();
    expect(listComps).toHaveBeenLastCalledWith({ start: 50, end: 100, q: '', status: 'all' });
    expect(screen.queryByRole('row', { name: /ada@example\.com/i })).toBeNull();
    expect(screen.getByText('Page 2 of 2 · 50 per page')).toBeTruthy();
  });

  it('returns to the first page after giving a gift so the new one is visible', async () => {
    vi.mocked(listComps).mockImplementation(async ({ start = 0 } = {}) => ({
      ok: true as const,
      status: 200,
      data:
        start === 0
          ? { comps: [activeGift], total: 51, live: 1 }
          : { comps: [endedGift], total: 51, live: 1 },
    }));
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    await screen.findByRole('row', { name: /grace@example\.com/i });

    fireEvent.change(screen.getByPlaceholderText('friend@example.com'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Give free access' }));
    const dialog = screen.getByRole('dialog', { name: 'Give free access to new@example.com?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Give free access' }));

    await waitFor(() =>
      expect(listComps).toHaveBeenLastCalledWith({ start: 0, end: 50, q: '', status: 'all' }),
    );
    expect(await screen.findByRole('row', { name: /ada@example\.com/i })).toBeTruthy();
  });
  it('filters the ledger by recipient and status through the server', async () => {
    renderWorkbench('/comps?status=pending');
    await screen.findByRole('table', { name: 'Free access gifts' });
    expect(vi.mocked(listComps).mock.calls[0]?.[0]).toEqual({
      start: 0,
      end: 50,
      q: '',
      status: 'pending',
    });
    fireEvent.change(screen.getByLabelText('Search gifts'), { target: { value: ' ada ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(vi.mocked(listComps).mock.lastCall?.[0]).toEqual({
        start: 0,
        end: 50,
        q: 'ada',
        status: 'pending',
      }),
    );
    fireEvent.change(screen.getByLabelText('Gift status'), { target: { value: 'all' } });
    await waitFor(() =>
      expect(vi.mocked(listComps).mock.lastCall?.[0]).toEqual({
        start: 0,
        end: 50,
        q: 'ada',
        status: 'all',
      }),
    );
  });

  it('keeps the filter bar when nothing matches', async () => {
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: { comps: [], total: 0, live: 4 },
    });
    renderWorkbench('/comps?q=nobody');
    expect(await screen.findByText('No gifts match.')).toBeTruthy();
    expect((screen.getByLabelText('Search gifts') as HTMLInputElement).value).toBe('nobody');
  });

  it('resends a pending invitation once per confirmed intent', async () => {
    const pending: CompRecord = {
      ...activeGift,
      id: 'comp-pending',
      email: 'new@example.com',
      status: 'pending',
      redeemed_at: undefined as never,
    };
    vi.mocked(listComps).mockResolvedValue({
      ok: true,
      status: 200,
      data: { comps: [pending, endedGift], total: 2, live: 1 },
    });
    vi.mocked(resendComp)
      .mockResolvedValueOnce({
        ok: false,
        status: 502,
        error: 'could not send the invitation email',
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ok: true, id: 'comp-pending', status: 'pending', message: 'Invitation resent' },
      });
    renderWorkbench();
    const table = await screen.findByRole('table', { name: 'Free access gifts' });
    // Only a pending invitation offers a resend.
    expect(within(table).getAllByRole('button', { name: /Resend/ })).toHaveLength(1);
    fireEvent.click(within(table).getByRole('button', { name: /Resend/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resend invitation' }));
    expect(await within(dialog).findByText('could not send the invitation email')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Resend invitation' }));
    expect(await screen.findByText('Invitation resent')).toBeTruthy();
    const [firstId, firstKey] = vi.mocked(resendComp).mock.calls[0]!;
    const [secondId, secondKey] = vi.mocked(resendComp).mock.calls[1]!;
    expect(firstId).toBe('comp-pending');
    expect(secondId).toBe('comp-pending');
    // The retry after a failure is the same intent, so the same key.
    expect(secondKey).toBe(firstKey);
  });

  it('exports the filtered ledger as CSV', async () => {
    const referred = { ...activeGift, source: 'referral', referrerProfileId: 'profile-ref-2' };
    vi.mocked(fetchCompExport).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [activeGift, referred], total: 2, capped: false },
    });
    renderWorkbench('/comps?status=active');
    await screen.findByRole('table', { name: 'Free access gifts' });
    fireEvent.click(screen.getByRole('button', { name: 'Export gifts CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(fetchCompExport).toHaveBeenCalledWith({ q: '', status: 'active' });
    const [name, columns, rows] = downloadCsvMock.mock.calls[0]!;
    expect(name).toBe('free-access-gifts');
    type Column = { header: string; value: (row: unknown) => unknown };
    const headers = (columns as Column[]).map((c) => c.header);
    expect(headers).toContain('granted_until');
    const cells = (header: string) =>
      (rows as unknown[]).map((row) =>
        (columns as Column[]).find((c) => c.header === header)!.value(row),
      );
    // The ledger shows where each gift came from; the file carries the same.
    expect(cells('source')).toEqual(['admin', 'referral']);
    expect(cells('referrer')).toEqual(['', 'profile-ref-2']);
    expect(rows).toEqual([activeGift, referred]);
    expect(recordExportMock).toHaveBeenCalledWith('comps', 2, { q: '', status: 'active' });
    expect(recordExportMock.mock.invocationCallOrder[0]).toBeLessThan(
      downloadCsvMock.mock.invocationCallOrder[0]!,
    );
  });

  it('builds no gifts file when the export cannot be audited', async () => {
    vi.mocked(fetchCompExport).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [activeGift], total: 1, capped: false },
    });
    recordExportMock.mockRejectedValueOnce(new Error('audit failed'));
    renderWorkbench();
    await screen.findByRole('table', { name: 'Free access gifts' });
    fireEvent.click(screen.getByRole('button', { name: 'Export gifts CSV' }));
    expect(await screen.findByText('audit failed')).toBeTruthy();
    expect(downloadCsvMock).not.toHaveBeenCalled();
  });
});

describe('compWindow', () => {
  const now = Date.parse('2026-08-12T00:00:00Z');

  it('measures a running gift through its access period', () => {
    expect(compWindow(activeGift, now)).toEqual({
      label: 'Access period',
      used: 10,
      total: 30,
      left: 20,
    });
  });

  it('measures an invitation through its claim window and skips finished gifts', () => {
    const invited: CompRecord = {
      ...activeGift,
      status: 'pending',
      created_at: '2026-08-01T00:00:00Z',
      expires_at: '2026-08-31T00:00:00Z',
    };
    expect(compWindow(invited, now)?.label).toBe('Claim window');
    expect(compWindow(endedGift, now)).toBeNull();
  });
});
