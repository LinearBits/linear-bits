/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { fetchBillingCatalog } from '@linearbits/shared/api/billingApi';
import { type Profile } from '@linearbits/shared/api/types';
import { getAdminUser, listAdminUsers } from '@linearbits/shared/api/adminUsersApi';
import { AdminNavigationGuard } from '@admin/shell/navigationGuard';
import { useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { BillingWorkbench } from './BillingWorkbench';
import { fetchCreditPacksResult } from './billingCatalogApi';
import { fetchAdminMetrics } from '@admin/modules/dashboard/metricsApi';

vi.mock('@admin/shell/console', async () => {
  const actual =
    await vi.importActual<typeof import('@admin/shell/console')>('@admin/shell/console');
  return {
    ...actual,
    // Like AdminPanelNode, a collapsed panel drops its body, so the toggle
    // unmounts whatever renderPanel returned.
    AdminConsoleCanvas: function MockConsoleCanvas({
      renderPanel,
      channels,
      barExtra,
    }: {
      renderPanel: (kind: string) => React.ReactNode;
      channels: { kind: string }[];
      barExtra?: React.ReactNode;
    }) {
      const [collapsed, setCollapsed] = useState<readonly string[]>([]);
      return (
        <div>
          <div data-testid="console-bar">{barExtra}</div>
          {channels.map((channel) => (
            <section key={channel.kind} data-testid={`panel-${channel.kind}`}>
              <button
                tabIndex={0}
                type="button"
                aria-label={`Toggle ${channel.kind} panel`}
                onClick={() =>
                  setCollapsed((kinds) =>
                    kinds.includes(channel.kind)
                      ? kinds.filter((kind) => kind !== channel.kind)
                      : [...kinds, channel.kind],
                  )
                }
              />
              {collapsed.includes(channel.kind) ? null : renderPanel(channel.kind)}
            </section>
          ))}
        </div>
      );
    },
  };
});

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock('@admin/shell/ToastProvider', () => ({ useToast: () => ({ toast: toastSpy }) }));

// The ledger panels own their requests and have their own suite; here they only
// need to receive the workbench's open-customer callback.
const openFromLedger = vi.hoisted(() => ({ current: null as null | ((id: string) => void) }));
vi.mock('./RevenueLedgerPanels', () => ({
  PayingTrend: () => <p data-testid="paying-trend" />,
  PastDueQueuePanel: () => <p data-testid="past-due-panel" />,
  SubscriptionEventsPanel: () => <p data-testid="events-panel" />,
  UnifiedRevenueLedgerPanel: () => <p data-testid="unified-ledger-panel" />,
  RefundsLedgerPanel: ({ onOpenCustomer }: { onOpenCustomer: (id: string) => void }) => {
    openFromLedger.current = onOpenCustomer;
    return <p data-testid="refunds-panel" />;
  },
}));
const fetchSubscriberExportMock = vi.hoisted(() => vi.fn());
vi.mock('./revenueLedgersApi', () => ({
  fetchSubscriberExport: fetchSubscriberExportMock,
  SUBSCRIBER_EXPORT_CAP: 5000,
}));
const downloadCsvMock = vi.hoisted(() => vi.fn());
vi.mock('@admin/lib/csv', () => ({ downloadCsv: downloadCsvMock }));
const recordExportMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: recordExportMock }));

const billingPanelRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('./UserBillingPanel', () => ({
  UserBillingPanel: ({
    user,
    assignablePlanIds,
  }: {
    user: Profile;
    assignablePlanIds: readonly string[];
  }) => {
    billingPanelRenders.count += 1;
    return (
      <p data-testid="billing-user" data-assignable={assignablePlanIds.join(',')}>
        {user.email}
      </p>
    );
  },
}));

const usePlanOptionsMock = vi.hoisted(() => vi.fn());
const canEditBilling = vi.hoisted(() => vi.fn());
const isOwner = vi.hoisted(() => vi.fn());
const canModule = vi.hoisted(() => vi.fn());

vi.mock('./usePlanOptions', () => ({ usePlanOptions: usePlanOptionsMock }));

vi.mock('./billingCatalogApi', () => ({
  fetchCreditPacksResult: vi.fn(),
  readSharedAdminBillingCatalog: vi.fn(async () => null),
}));

vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminPermission: canEditBilling,
  useAdminModulePermission: canModule,
  useAdminRole: () => 'admin',
  useIsPlatformOwner: isOwner,
}));

vi.mock('@admin/modules/dashboard/metricsApi', async () => ({
  ...(await vi.importActual<typeof import('@admin/modules/dashboard/metricsApi')>(
    '@admin/modules/dashboard/metricsApi',
  )),
  fetchAdminMetrics: vi.fn(async () => ({ ok: false, error: 'metrics unavailable in test' })),
}));

vi.mock('@linearbits/shared/api/billingApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/billingApi')>(
    '@linearbits/shared/api/billingApi',
  )),
  fetchBillingCatalog: vi.fn(),
}));
vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  getAdminUser: vi.fn(),
  listAdminUsers: vi.fn(),
}));

const ada = {
  id: 'u1',
  email: 'ada@example.com',
  display_name: 'Ada',
  avatar_seed: 'ada',
  is_admin: false,
  is_anonymous: false,
  xp: 10,
  level: 2,
  plan_id: 'pro',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
} satisfies Profile;

const grace = {
  ...ada,
  id: 'u2',
  email: 'grace@example.com',
  display_name: 'Grace',
} satisfies Profile;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Stands in for a dirty editor elsewhere in the console. */
function DirtyOwner({ dirty = true }: { dirty?: boolean }) {
  useUnsavedChangesWarning(dirty);
  return null;
}

function BillingSwitchHarness() {
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <button tabIndex={0} type="button" onClick={() => setDirty(true)}>
        Edit billing draft
      </button>
      <DirtyOwner dirty={dirty} />
      <BillingWorkbench />
    </>
  );
}

describe('BillingWorkbench', () => {
  beforeEach(() => {
    usePlanOptionsMock.mockReturnValue({
      planIds: ['free', 'starter', 'pro'],
      assignablePlanIds: ['free', 'starter', 'pro'],
      loading: false,
    });
    canEditBilling.mockReturnValue(true);
    canModule.mockReturnValue(true);
    isOwner.mockReturnValue(false);
    vi.mocked(getAdminUser).mockReset();
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [ada, grace], total: 2 });
    vi.mocked(fetchBillingCatalog).mockResolvedValue({
      enabled: true,
      plans: [],
      services: [],
      entitlements: [],
      offers: [],
    });
    vi.mocked(fetchCreditPacksResult).mockResolvedValue({ ok: true, status: 200, data: [] });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('recovers a failed subscriber list from the panel and from the console bar', async () => {
    // Prev/Next are both disabled at total 0, so without these the only way back
    // was to mutate a filter — which no operator reads as a retry.
    vi.mocked(listAdminUsers)
      .mockRejectedValueOnce(new Error('subscribers 503'))
      .mockResolvedValue({ rows: [ada, grace], total: 2 });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    const failure = (await screen.findByText('subscribers 503')).closest(
      '[role="alert"]',
    ) as HTMLElement;
    expect(failure).toBeTruthy();

    fireEvent.click(within(failure).getByRole('button', { name: /Retry/ }));
    expect(await screen.findByText('ada@example.com')).toBeTruthy();

    const bar = screen.getByTestId('console-bar');
    fireEvent.click(within(bar).getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(listAdminUsers).toHaveBeenCalledTimes(3));
  });

  it('opens a subscriber in Override and their record in the details sidebar', async () => {
    vi.mocked(getAdminUser).mockResolvedValue({ ...grace, subscription_status: 'active' });
    vi.mocked(listAdminUsers).mockResolvedValue({
      rows: [ada, { ...grace, subscription_status: 'active' }],
      total: 2,
    });
    render(
      <MemoryRouter>
        <AdminDetailHost resetKey="t">
          <BillingWorkbench />
        </AdminDetailHost>
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole('button', { name: 'Open billing for grace@example.com' }),
    );

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'grace@example.com' })).toBeTruthy();
    expect(
      within(sidebar)
        .getByRole('link', { name: /Open in Accounts/ })
        .getAttribute('href'),
    ).toBe('/admin/users?open=u2');
    expect(await screen.findByTestId('billing-user')).toBeTruthy();
    expect(getAdminUser).toHaveBeenCalledTimes(1);
  });

  it('names the missing Users grant instead of a bare "forbidden"', async () => {
    // The list is the Accounts module's route; Revenue alone is refused there.
    vi.mocked(listAdminUsers).mockRejectedValue(new Error('forbidden'));

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    const failure = (await screen.findByText(/needs the Users grant \(Accounts, view\)/)).closest(
      '[role="alert"]',
    ) as HTMLElement;
    expect(failure.textContent).toMatch(/Admin Access/);
    expect(screen.queryByText('forbidden')).toBeNull();
  });

  it('names the Users grant in place of the list without requesting it', async () => {
    // An admin holding Revenue without Users: the list route can only 403.
    canModule.mockImplementation((id: string) => id !== 'users');
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    const subscribers = screen.getByTestId('panel-subscribers');
    expect(within(subscribers).getByText(/needs the Users grant \(Accounts, view\)/)).toBeTruthy();
    expect(within(subscribers).queryByRole('button', { name: /Retry/ })).toBeNull();
    expect(listAdminUsers).not.toHaveBeenCalled();
  });

  it('steps back to the last page when a refresh finds the current one empty', async () => {
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [ada, grace], total: 52 });
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /ada@example\.com/i });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('button', { name: /ada@example\.com/i });

    // An override moved two subscribers off this filtered page.
    vi.mocked(listAdminUsers).mockImplementation(async ({ start = 0 } = {}) =>
      start >= 50 ? { rows: [], total: 50 } : { rows: [grace], total: 50 },
    );
    fireEvent.click(
      within(screen.getByTestId('console-bar')).getByRole('button', { name: /Refresh/ }),
    );

    expect(await screen.findByRole('button', { name: /grace@example\.com/i })).toBeTruthy();
    expect(screen.queryByText('No subscribers match.')).toBeNull();
    expect(listAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ start: 0 }));
  });

  it('says a revenue refresh failed instead of passing old figures off as current', async () => {
    const ops = {
      revenue: {
        mrrCents: 12_300,
        payingActive: 4,
        trialing: 1,
        comped: 0,
        pastDue: 0,
        canceled30d: 0,
        trialEndingIn3d: 0,
        trialsSettled: 0,
        trialsConverted: 0,
        trialConversionRate: null,
      },
      refunds: { count30d: 0, amountCents30d: 0, countAll: 0, amountCentsAll: 0 },
    };
    vi.mocked(fetchAdminMetrics)
      .mockResolvedValueOnce({ ok: true, data: { ops } as never })
      .mockResolvedValueOnce({ ok: false, error: 'metrics 503' });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    expect(await screen.findByText('4 paying · 0 comped')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh revenue' }));

    const alert = await screen.findByText(/Could not refresh revenue: metrics 503/);
    expect(alert.getAttribute('role')).toBe('alert');
    expect(screen.getByText('4 paying · 0 comped')).toBeTruthy();
  });

  it('shows an unreadable refund ledger as unavailable, not as $0', async () => {
    const ops = {
      revenue: {
        mrrCents: 12_300,
        payingActive: 4,
        trialing: 1,
        comped: 0,
        pastDue: 0,
        canceled30d: 2,
        trialEndingIn3d: 0,
        trialsSettled: 0,
        trialsConverted: 0,
        trialConversionRate: null,
      },
      refunds: { count30d: 0, amountCents30d: 0, countAll: 0, amountCentsAll: 0, available: false },
    };
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: true, data: { ops } as never });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Refund ledger unavailable · 2 canceled')).toBeTruthy();
    expect(screen.queryByText('0 refunds · 2 canceled')).toBeNull();
  });

  it('says how many refunds the USD-only total leaves out', async () => {
    const ops = {
      revenue: {
        mrrCents: 12_300,
        payingActive: 4,
        trialing: 1,
        comped: 0,
        pastDue: 0,
        canceled30d: 2,
        trialEndingIn3d: 0,
        trialsSettled: 0,
        trialsConverted: 0,
        trialConversionRate: null,
      },
      refunds: {
        count30d: 3,
        amountCents30d: 1_500,
        countAll: 9,
        amountCentsAll: 4_500,
        nonUsdCount30d: 1,
        nonUsdCountAll: 4,
      },
    };
    vi.mocked(fetchAdminMetrics).mockResolvedValue({ ok: true, data: { ops } as never });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    expect(await screen.findByText('3 refunds (1 non-USD not summed) · 2 canceled')).toBeTruthy();
  });

  it('labels absent and empty subscription statuses instead of rendering a trailing separator', async () => {
    vi.mocked(listAdminUsers).mockResolvedValue({
      rows: [
        { ...ada, id: 'missing-status', email: 'missing@example.com', plan_id: 'free' },
        {
          ...ada,
          id: 'empty-status',
          email: 'empty@example.com',
          plan_id: 'free',
          subscription_status: '',
        },
      ],
      total: 2,
    });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    const table = await screen.findByRole('table', { name: 'Subscriber directory' });
    const region = screen.getByRole('region', { name: 'Subscriber directory' });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.className).toContain('overflow-auto');
    const dataRows = within(table).getAllByRole('row').slice(1);
    expect(dataRows).toHaveLength(2);
    for (const row of dataRows) {
      expect(row.textContent).toContain('free');
      expect(row.textContent).toContain('none');
      expect(row.textContent).not.toContain('·');
    }
  });

  it('routes the Billing Catalog handoff through the unsaved-changes guard', async () => {
    // The Override panel one column over holds unsaved plan edits, and a plain
    // <Link> changed route with no prompt: `beforeunload` never fires in-app.
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <DirtyOwner />
          <BillingWorkbench />
        </AdminNavigationGuard>
      </MemoryRouter>,
    );

    const link = await screen.findByRole('link', { name: 'Edit in Billing Catalog' });
    fireEvent.click(link);

    expect(screen.getByRole('dialog').textContent).toContain('Discard unsaved changes?');
  });

  it('guards a subscriber switch before replacing a dirty billing editor', async () => {
    vi.mocked(getAdminUser).mockImplementation(async (id) => (id === ada.id ? ada : grace));
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <BillingSwitchHarness />
        </AdminNavigationGuard>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /ada@example\.com/i }));
    expect((await screen.findByTestId('billing-user')).textContent).toBe('ada@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Edit billing draft' }));
    fireEvent.click(screen.getByRole('button', { name: /ada@example\.com/i }));

    let dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Discard unsaved changes?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('billing-user').textContent).toBe('ada@example.com');

    fireEvent.click(screen.getByRole('button', { name: /grace@example\.com/i }));

    dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Discard unsaved changes?');
    expect(screen.getByTestId('billing-user').textContent).toBe('ada@example.com');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('billing-user').textContent).toBe('ada@example.com');

    fireEvent.click(screen.getByRole('button', { name: /grace@example\.com/i }));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect((await screen.findByTestId('billing-user')).textContent).toBe('grace@example.com');
  });

  // The panel remounts per subscriber; reading the plan catalog inside it cost a
  // full billing-catalog GET on every selection.
  it('hands every subscriber panel the plan ids the workbench read once', async () => {
    vi.mocked(getAdminUser).mockImplementation(async (id) => (id === ada.id ? ada : grace));
    usePlanOptionsMock.mockReturnValue({
      planIds: ['free', 'starter', 'pro', 'team'],
      assignablePlanIds: ['free', 'pro'],
      loading: false,
    });
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /ada@example\.com/i }));
    expect((await screen.findByTestId('billing-user')).getAttribute('data-assignable')).toBe(
      'free,pro',
    );
    fireEvent.click(screen.getByRole('button', { name: /grace@example\.com/i }));
    await waitFor(() =>
      expect(screen.getByTestId('billing-user').textContent).toBe('grace@example.com'),
    );
    expect(screen.getByTestId('billing-user').getAttribute('data-assignable')).toBe('free,pro');
  });

  it('renders the pack title the API sends and omits a credit count it does not', async () => {
    // `/api/billing/credits/packs` returns a title and a price; the panel used
    // to print the title-less id plus an undefined count (" credits · $9.00").
    vi.mocked(fetchCreditPacksResult).mockResolvedValue({
      ok: true,
      status: 200,
      data: [{ id: 'credits-50', title: 'Starter credits', price_cents: 900 }],
    });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Starter credits')).toBeTruthy();
    expect(screen.getByText('$9.00')).toBeTruthy();
    expect(screen.queryByText(/credits ·/)).toBeNull();
  });

  it('reads the plan catalog this admin is allowed to read', async () => {
    // GET /api/admin/billing/catalog is CanViewBillingCatalog, a grant separate
    // from billing: asking for the admin audience without it 403s and the plan
    // filter silently falls back to the hardcoded trio. Billing edit alone does
    // not grant it.
    canEditBilling.mockReturnValue(true);
    canModule.mockImplementation((id: string) => id !== 'billing-catalog');

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    await screen.findByRole('button', { name: /ada@example\.com/i });
    expect(canModule).toHaveBeenCalledWith('billing-catalog', 'view');
    expect(usePlanOptionsMock).toHaveBeenCalledWith('public');
    expect(usePlanOptionsMock).not.toHaveBeenCalledWith('admin');
  });

  it('gives a read-only operator the subscriber panel, which leaves the writes out itself', async () => {
    // The billing, credit and token reads are billing view access, so a view
    // grant mounts the same panel; UserBillingPanel hides every write.
    canEditBilling.mockReturnValue(false);
    vi.mocked(getAdminUser).mockResolvedValue(ada);

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /ada@example\.com/i }));

    expect((await screen.findByTestId('billing-user')).textContent).toBe('ada@example.com');
    expect(screen.queryByText(/require billing-manager access/)).toBeNull();
    // /billing-catalog is `config`, which support does not have: the route
    // guard would redirect with no message, so there is no link to click.
    expect(screen.queryByRole('link', { name: 'Edit in Billing Catalog' })).toBeNull();
    expect(screen.getByText(/Plans and offers are edited in Billing Catalog/)).toBeTruthy();
  });

  it('searches when the form is submitted, not on every keystroke', async () => {
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /ada@example\.com/i });
    expect(vi.mocked(listAdminUsers)).toHaveBeenCalledTimes(1);

    const email = screen.getByLabelText('Email');
    fireEvent.change(email, { target: { value: 'ada@' } });
    fireEvent.change(email, { target: { value: 'ada@example.com' } });
    expect(vi.mocked(listAdminUsers)).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminUsers)).toHaveBeenLastCalledWith(
        expect.objectContaining({ email: 'ada@example.com' }),
      ),
    );
  });

  it('keeps an unsubmitted email when the subscribers panel is collapsed and reopened', async () => {
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /ada@example\.com/i });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@' } });

    const toggle = screen.getByRole('button', { name: 'Toggle subscribers panel' });
    fireEvent.click(toggle);
    expect(screen.queryByLabelText('Email')).toBeNull();
    fireEvent.click(toggle);

    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('ada@');
    expect(vi.mocked(listAdminUsers)).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminUsers)).toHaveBeenLastCalledWith(
        expect.objectContaining({ email: 'ada@' }),
      ),
    );
  });

  it('types the subscriber email without re-rendering the billing editor', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(ada);
    render(
      <MemoryRouter>
        <AdminNavigationGuard>
          <BillingWorkbench />
        </AdminNavigationGuard>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /ada@example\.com/i }));
    expect((await screen.findByTestId('billing-user')).textContent).toBe('ada@example.com');
    const settled = billingPanelRenders.count;

    const email = screen.getByLabelText('Email');
    for (const value of ['a', 'ad', 'ada', 'ada@']) {
      fireEvent.change(email, { target: { value } });
    }
    expect((email as HTMLInputElement).value).toBe('ada@');
    expect(billingPanelRenders.count).toBe(settled);

    vi.mocked(listAdminUsers).mockResolvedValueOnce({ rows: [ada], total: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('1–1 of 1')).toBeTruthy();
  });

  it('reports a failed credit-packs read instead of calling it an empty catalog', async () => {
    vi.mocked(fetchCreditPacksResult).mockResolvedValue({
      ok: false,
      status: 502,
      error: 'credit packs unavailable',
    });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    expect(await screen.findByText('credit packs unavailable')).toBeTruthy();
    expect(screen.queryByText('No credit packs configured.')).toBeNull();
  });

  it('names the permission wall on a 403 rather than reporting a broken server', async () => {
    vi.mocked(fetchCreditPacksResult).mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
    });

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText('Credit packs unavailable: your role may not read them.'),
    ).toBeTruthy();
    // The server's bare "forbidden" is what made a 403 look like every other failure.
    expect(screen.queryByText('forbidden')).toBeNull();
    expect(screen.queryByText('No credit packs configured.')).toBeNull();
  });

  it('sends the subscription status filter, with past due one click away', async () => {
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /ada@example\.com/i });
    expect(vi.mocked(listAdminUsers).mock.calls[0]?.[0]).not.toHaveProperty('subscription_status');

    fireEvent.click(screen.getByRole('button', { name: 'Past due' }));

    await waitFor(() =>
      expect(vi.mocked(listAdminUsers)).toHaveBeenLastCalledWith(
        expect.objectContaining({ subscription_status: 'past_due' }),
      ),
    );
    expect((screen.getByLabelText('Status') as HTMLSelectElement).value).toBe('past_due');

    // The select drives the same request, so the two controls cannot disagree.
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'trialing' } });
    await waitFor(() =>
      expect(vi.mocked(listAdminUsers)).toHaveBeenLastCalledWith(
        expect.objectContaining({ subscription_status: 'trialing' }),
      ),
    );
  });

  it('changes a filter off page one with a single request for the first page', async () => {
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [ada, grace], total: 120 });
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByRole('button', { name: /ada@example\.com/i });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(vi.mocked(listAdminUsers)).toHaveBeenLastCalledWith(
        expect.objectContaining({ start: 50 }),
      ),
    );

    vi.mocked(listAdminUsers).mockClear();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'trialing' } });
    await waitFor(() => expect(vi.mocked(listAdminUsers)).toHaveBeenCalled());

    // The reset used to land an effect later, after a request for the old page.
    expect(vi.mocked(listAdminUsers)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(listAdminUsers)).toHaveBeenCalledWith(
      expect.objectContaining({ start: 0, subscription_status: 'trialing' }),
    );
  });

  it('retries a failed subscriber load from the override panel', async () => {
    vi.mocked(getAdminUser)
      .mockRejectedValueOnce(new Error('subscriber 503'))
      .mockImplementation(async () => ada);
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /ada@example\.com/i }));
    const failure = await screen.findByText(/subscriber 503/);

    fireEvent.click(within(failure.parentElement!).getByRole('button', { name: /Retry/ }));
    expect((await screen.findByTestId('billing-user')).textContent).toBe('ada@example.com');
    expect(getAdminUser).toHaveBeenCalledTimes(2);
  });

  it('offers the owner a guarded handoff to Comps', async () => {
    isOwner.mockReturnValue(true);
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: 'Comps' });
    expect(link.getAttribute('href')).toBe('/admin/comps');
    expect(screen.queryByText('Plans, comps, and credit packs')).toBeNull();
  });

  it('clears stale detail and ignores an older selection response', async () => {
    const initialAda = deferred<Profile>();
    const staleGrace = deferred<Profile>();
    const latestAda = deferred<Profile>();
    vi.mocked(getAdminUser)
      .mockImplementationOnce(() => initialAda.promise)
      .mockImplementationOnce(() => staleGrace.promise)
      .mockImplementationOnce(() => latestAda.promise);

    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    const adaButton = await screen.findByRole('button', { name: /ada@example\.com/i });
    const graceButton = screen.getByRole('button', { name: /grace@example\.com/i });

    fireEvent.click(adaButton);
    await act(async () => {
      initialAda.resolve(ada);
      await initialAda.promise;
    });
    expect((await screen.findByTestId('billing-user')).textContent).toBe('ada@example.com');

    fireEvent.click(graceButton);
    expect(screen.queryByTestId('billing-user')).toBeNull();
    expect(screen.getByText('Loading subscriber…')).toBeTruthy();

    fireEvent.click(adaButton);
    await act(async () => {
      latestAda.resolve(ada);
      await latestAda.promise;
    });
    expect((await screen.findByTestId('billing-user')).textContent).toBe('ada@example.com');

    await act(async () => {
      staleGrace.resolve(grace);
      await staleGrace.promise;
    });
    await waitFor(() => {
      expect(screen.getByTestId('billing-user').textContent).toBe('ada@example.com');
    });
  });

  it('opens a subscriber directly from the billing handoff query', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);

    render(
      <MemoryRouter initialEntries={['/billing?open=u2']}>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    await waitFor(() => expect(getAdminUser).toHaveBeenCalledWith('u2'));
    expect((await screen.findByTestId('billing-user')).textContent).toBe('grace@example.com');
  });

  it('keeps a manually selected subscriber after arriving via the handoff query', async () => {
    vi.mocked(getAdminUser).mockImplementation(async (id: string) => (id === 'u1' ? ada : grace));

    render(
      <MemoryRouter initialEntries={['/billing?open=u1']}>
        <BillingWorkbench />
      </MemoryRouter>,
    );

    // Deep link opens Ada.
    expect((await screen.findByTestId('billing-user')).textContent).toBe('ada@example.com');

    // Manually pick Grace; the never-cleared ?open=u1 must not revert the selection.
    fireEvent.click(await screen.findByRole('button', { name: /grace@example\.com/i }));
    expect((await screen.findByTestId('billing-user')).textContent).toBe('grace@example.com');

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('billing-user').textContent).toBe('grace@example.com');
  });
  it('exports the filtered subscriber list as CSV', async () => {
    fetchSubscriberExportMock.mockResolvedValue({ rows: [ada, grace], total: 2, capped: false });
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByText('ada@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Past due' }));
    await waitFor(() =>
      expect(listAdminUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ subscription_status: 'past_due' }),
      ),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Export subscribers CSV' }));
    await waitFor(() => expect(downloadCsvMock).toHaveBeenCalledTimes(1));
    expect(fetchSubscriberExportMock).toHaveBeenCalledWith({ subscription_status: 'past_due' });
    expect(recordExportMock).toHaveBeenCalledWith('revenue_subscribers', 2, {
      subscription_status: 'past_due',
    });
    const [name, columns, rows] = downloadCsvMock.mock.calls[0]!;
    expect(name).toBe('subscribers');
    expect(columns.map((c: { header: string }) => c.header)).toContain('subscription_status');
    expect(rows).toHaveLength(2);
    expect(toastSpy).toHaveBeenCalledWith('Exported 2 subscribers', 'good');
  });

  it('builds no subscriber file when the export cannot be audited', async () => {
    fetchSubscriberExportMock.mockResolvedValue({ rows: [ada], total: 1, capped: false });
    recordExportMock.mockRejectedValueOnce(new Error('audit failed'));
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Export subscribers CSV' }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith('audit failed', 'bad'));
    expect(downloadCsvMock).not.toHaveBeenCalled();
  });

  it('hides the subscriber export with the list when the Users grant is missing', async () => {
    canModule.mockImplementation((id: string) => id !== 'users');
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByTestId('refunds-panel');
    expect(screen.queryByRole('button', { name: 'Export subscribers CSV' })).toBeNull();
  });

  it('opens the customer a ledger row names in the override panel', async () => {
    vi.mocked(getAdminUser).mockResolvedValue({
      ...grace,
      admin_role: '',
      admin_modules: {},
    } as never);
    render(
      <MemoryRouter>
        <BillingWorkbench />
      </MemoryRouter>,
    );
    await screen.findByTestId('refunds-panel');
    act(() => openFromLedger.current?.('u2'));
    expect((await screen.findByTestId('billing-user')).textContent).toBe('grace@example.com');
    expect(getAdminUser).toHaveBeenCalledWith('u2');
  });
});
