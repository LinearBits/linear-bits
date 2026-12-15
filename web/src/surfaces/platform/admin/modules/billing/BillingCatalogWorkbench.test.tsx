/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  createAdminBillingGrant,
  createAdminGrantRule,
  deleteAdminBillingPlanPrice,
  deleteAdminGrantRule,
  deleteAdminPaywall,
  fetchAdminBillingGrants,
  revokeAdminBillingGrant,
  upsertAdminBillingEntitlement,
  upsertAdminBillingOffer,
  upsertAdminBillingPlan,
  upsertAdminBillingPlanPrice,
  upsertAdminBillingService,
  upsertAdminPaywall,
} from '@linearbits/shared/billing/adminApi';
import { type AdminBillingCatalog } from '@linearbits/shared/billing/types';
import { type Profile } from '@linearbits/shared/api/types';
import { getAdminUser } from '@linearbits/shared/api/adminUsersApi';
import { getAdminUserBillingResult } from './billingUserApi';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { BillingCatalogWorkbench } from './BillingCatalogWorkbench';
import { fetchAdminBillingCatalogResult } from './billingCatalogApi';

const moduleAccess = vi.hoisted(() => ({ catalogManage: true, billingManage: true }));

vi.mock('@admin/shell/useAdminPermission', async () => {
  const actual = await vi.importActual<typeof import('@admin/shell/useAdminPermission')>(
    '@admin/shell/useAdminPermission',
  );
  return {
    ...actual,
    useAdminModulePermission: (id: string, level: string) =>
      level === 'manage' &&
      (id === 'billing-catalog' ? moduleAccess.catalogManage : moduleAccess.billingManage),
  };
});

vi.mock('@admin/shell/console', async () => {
  const actual =
    await vi.importActual<typeof import('@admin/shell/console')>('@admin/shell/console');
  return {
    ...actual,
    AdminConsoleCanvas: ({
      channels,
      renderPanel,
      barExtra,
    }: {
      channels: { kind: string }[];
      renderPanel: (kind: string) => ReactNode;
      barExtra?: ReactNode;
    }) => (
      <div>
        {barExtra}
        {channels.map((channel) => (
          <section key={channel.kind} data-testid={`panel-${channel.kind}`}>
            {renderPanel(channel.kind)}
          </section>
        ))}
      </div>
    ),
  };
});

vi.mock('./billingCatalogApi', () => ({
  fetchAdminBillingCatalogResult: vi.fn(),
  invalidateSharedAdminBillingCatalog: vi.fn(),
}));

// Own route, own tests (TokenPricesPanel.test.tsx); here it only needs to mount.
vi.mock('./TokenPricesPanel', () => ({ TokenPricesPanel: () => <p>Token prices</p> }));
vi.mock('./UsageLimitsPanel', () => ({ UsageLimitsPanel: () => <p>Usage limits</p> }));
vi.mock('./ContentAccessPanel', () => ({
  ContentAccessPanel: () => <p>Content access</p>,
}));
vi.mock('./PlanFeaturesPanel', () => ({
  PlanFeaturesPanel: () => <p>Pro features</p>,
}));

vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  getAdminUser: vi.fn(),
}));

vi.mock('./billingUserApi', async () => ({
  ...(await vi.importActual<typeof import('./billingUserApi')>('./billingUserApi')),
  getAdminUserBillingResult: vi.fn(),
}));

vi.mock('@linearbits/shared/billing/adminApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/billing/adminApi')>(
    '@linearbits/shared/billing/adminApi',
  )),
  upsertAdminBillingService: vi.fn(),
  upsertAdminBillingEntitlement: vi.fn(),
  upsertAdminBillingPlan: vi.fn(),
  upsertAdminBillingPlanPrice: vi.fn(),
  deleteAdminBillingPlanPrice: vi.fn(),
  upsertAdminBillingOffer: vi.fn(),
  createAdminGrantRule: vi.fn(),
  deleteAdminGrantRule: vi.fn(),
  upsertAdminPaywall: vi.fn(),
  deleteAdminPaywall: vi.fn(),
  createAdminBillingGrant: vi.fn(),
  fetchAdminBillingGrants: vi.fn(),
  revokeAdminBillingGrant: vi.fn(),
}));

const catalog: AdminBillingCatalog = {
  // Cycle rows, not billing.plans.price_cents, are what checkout charges.
  plan_prices: [
    {
      plan_id: 'pro',
      interval: 'month',
      price_book: 'standard',
      price_cents: 1900,
      currency: 'usd',
      stripe_price_id: 'price_pro_month',
      trial_days: 7,
      sort_order: 1,
      visible: true,
      active: true,
    },
    {
      plan_id: 'pro',
      interval: 'week',
      price_book: 'standard',
      price_cents: 900,
      currency: 'usd',
      stripe_price_id: '',
      trial_days: 0,
      sort_order: 0,
      visible: true,
      active: false,
    },
    ...(
      [
        ['week', 200, 'price_access_week'],
        ['month', 600, 'price_access_month'],
        ['year', 3000, 'price_access_year'],
      ] as const
    ).map(([interval, price_cents, stripe_price_id], sort_order) => ({
      plan_id: 'pro',
      interval,
      price_book: 'access' as const,
      price_cents,
      currency: 'usd',
      stripe_price_id,
      trial_days: 0,
      sort_order: sort_order + 100,
      visible: true,
      active: false,
    })),
  ],
  services: [
    {
      id: 'learn',
      name: 'Learn',
      description: 'Learning tools',
      sort_order: 7,
      active: false,
    },
  ],
  entitlements: [
    {
      key: 'unlimited_ai',
      service_id: 'learn',
      kind: 'meter',
      unit: 'runs',
      reset_period: 'billing_cycle',
      rollover: true,
      display_name: 'Unlimited AI',
      description: 'AI run allowance',
      active: false,
    },
  ],
  plans: [
    {
      id: 'pro',
      name: 'Pro',
      price_cents: 2400,
      currency: 'USD',
      interval: 'year',
      description: 'Professional plan',
      features: ['unlimited_ai'],
      highlight: true,
      trial_days: 14,
      sort_order: 3,
      visible: false,
      active: false,
    },
  ],
  offers: [
    {
      id: 'ai-pack',
      kind: 'pack_one_time',
      title: 'AI Pack',
      description: 'Extra AI runs',
      price_cents: 900,
      currency: 'CAD',
      stripe_price_id: 'price_pack',
      ref_type: 'course',
      ref_id: 'arrays',
      max_quantity: 3,
      sort_order: 4,
      visible: false,
      active: false,
    },
  ],
  grant_rules: [
    {
      id: 11,
      source_kind: 'plan',
      source_id: 'pro',
      entitlement_key: 'unlimited_ai',
      amount: 50,
      content_ref_type: 'course',
      content_ref_id: 'arrays',
    },
  ],
  paywalls: [
    {
      id: 12,
      ref_type: 'course',
      ref_id: 'arrays',
      required_entitlement: 'unlimited_ai',
      required_offer_id: 'ai-pack',
      preview: true,
    },
  ],
};

function renderWorkbench() {
  return render(
    <ToastProvider>
      <BillingCatalogWorkbench />
    </ToastProvider>,
  );
}

// Every admin mutation now resolves the whole FetchResult so the console can
// print the server's own message instead of a generic "could not save".
const written: Awaited<ReturnType<typeof upsertAdminBillingPlan>> = {
  ok: true,
  status: 200,
  data: null,
};

function loaded(
  rows: AdminBillingCatalog,
): Awaited<ReturnType<typeof fetchAdminBillingCatalogResult>> {
  return { ok: true, status: 200, data: rows };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe('BillingCatalogWorkbench', () => {
  beforeEach(() => {
    moduleAccess.catalogManage = true;
    moduleAccess.billingManage = true;
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(loaded(catalog));
    vi.mocked(upsertAdminBillingService).mockResolvedValue(written);
    vi.mocked(upsertAdminBillingEntitlement).mockResolvedValue(written);
    vi.mocked(upsertAdminBillingPlan).mockResolvedValue(written);
    vi.mocked(upsertAdminBillingPlanPrice).mockResolvedValue(written);
    vi.mocked(deleteAdminBillingPlanPrice).mockResolvedValue(written);
    vi.mocked(upsertAdminBillingOffer).mockResolvedValue(written);
    vi.mocked(createAdminGrantRule).mockResolvedValue(written);
    vi.mocked(deleteAdminGrantRule).mockResolvedValue(written);
    vi.mocked(upsertAdminPaywall).mockResolvedValue(written);
    vi.mocked(deleteAdminPaywall).mockResolvedValue(written);
    vi.mocked(createAdminBillingGrant).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, id: 'grant-1', replayed: false },
    });
    vi.mocked(fetchAdminBillingGrants).mockResolvedValue({
      ok: true,
      status: 200,
      data: { rows: [], total: 0 },
    });
    vi.mocked(revokeAdminBillingGrant).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        id: 'grant-1',
        revoked_at: '2026-08-16T00:00:00Z',
        reversed_meter_amount: 0,
      },
    });
    vi.mocked(getAdminUser).mockResolvedValue({
      id: 'profile-1',
      email: 'ada@example.com',
      display_name: 'Ada',
    } as Profile);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders every catalog registry as a responsive semantic selectable table', async () => {
    renderWorkbench();
    const registries = [
      ['services', 'Services'],
      ['entitlements', 'Entitlements'],
      ['plans', 'Plans'],
      ['offers', 'Offers'],
      ['grant-rules', 'Grant rules'],
      ['paywalls', 'Paywalls'],
    ] as const;

    for (const [kind, label] of registries) {
      const panel = await screen.findByTestId(`panel-${kind}`);
      const table = await within(panel).findByRole('table', { name: `${label} catalog` });
      expect(within(table).getByRole('columnheader', { name: 'Catalog record' })).toBeTruthy();
      const region = within(panel).getByRole('region', { name: `${label} catalog` });
      expect(region.getAttribute('tabindex')).toBe('0');
      expect(region.className).toContain('overflow-auto');
    }

    const plans = screen.getByTestId('panel-plans');
    const edit = within(plans).getByRole('button', { name: 'Edit Pro' });
    expect(edit.closest('tr')?.getAttribute('aria-selected')).toBe('false');
    fireEvent.click(edit);
    expect(edit.closest('tr')?.getAttribute('aria-selected')).toBe('true');
  });

  it('opens the edited catalog record in the details sidebar', async () => {
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <BillingCatalogWorkbench />
        </AdminDetailHost>
      </ToastProvider>,
    );
    const plans = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(plans).findByRole('button', { name: 'Edit Pro' }));

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'Pro' })).toBeTruthy();
    // Every scalar the API sent, with the raw record one click away.
    expect(within(sidebar).getByText('pro')).toBeTruthy();
    fireEvent.click(within(sidebar).getByRole('button', { name: /Raw record/ }));
    expect(within(sidebar).getByText(/"id": "pro"/)).toBeTruthy();
    // The editor still opened beside it.
    expect((within(plans).getByLabelText('ID') as HTMLInputElement).value).toBe('pro');
  });

  it('lets a view-only operator open a catalog record in the details sidebar', async () => {
    moduleAccess.catalogManage = false;
    moduleAccess.billingManage = false;
    render(
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <BillingCatalogWorkbench />
        </AdminDetailHost>
      </ToastProvider>,
    );
    const plans = await screen.findByTestId('panel-plans');
    const table = await within(plans).findByRole('table', { name: 'Plans (read-only)' });
    fireEvent.click(within(table).getByText('Pro'));

    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { name: 'Pro' })).toBeTruthy();
    expect(within(sidebar).getByText('Read-only')).toBeTruthy();
  });

  it('shows catalog data without editor controls to a view-only operator', async () => {
    moduleAccess.catalogManage = false;
    moduleAccess.billingManage = false;
    renderWorkbench();

    const plans = await screen.findByTestId('panel-plans');
    expect(await within(plans).findByText('Pro')).toBeTruthy();
    expect(within(plans).getByText(/standard month: 19.00 usd/)).toBeTruthy();
    expect(within(plans).queryByRole('button', { name: 'Save plan' })).toBeNull();
    expect(within(plans).queryByRole('button', { name: 'Edit Pro' })).toBeNull();
    expect(screen.getByText('Manual grants require Revenue manage access.')).toBeTruthy();
    expect(fetchAdminBillingGrants).not.toHaveBeenCalled();
  });

  it('keeps manual grants behind Revenue manage for a Catalog manager', async () => {
    moduleAccess.billingManage = false;
    renderWorkbench();

    expect(await screen.findByText('Manual grants require Revenue manage access.')).toBeTruthy();
    expect(fetchAdminBillingGrants).not.toHaveBeenCalled();
  });

  it('hydrates plan metadata and never exposes compatibility price fields', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));

    expect((within(panel).getByLabelText('ID') as HTMLInputElement).value).toBe('pro');
    expect((within(panel).getByLabelText('Currency') as HTMLInputElement).value).toBe('USD');
    expect((within(panel).getByLabelText('Interval') as HTMLInputElement).value).toBe('year');
    expect(within(panel).queryByText(/Legacy price/)).toBeNull();
    expect(within(panel).queryByText(/Legacy Stripe/)).toBeNull();
    expect((within(panel).getByLabelText('Sort order') as HTMLInputElement).value).toBe('3');
    expect((within(panel).getByLabelText('Description') as HTMLTextAreaElement).value).toBe(
      'Professional plan',
    );
    expect((within(panel).getByLabelText('Highlight') as HTMLInputElement).checked).toBe(true);
    expect((within(panel).getByLabelText('Visible') as HTMLInputElement).checked).toBe(false);
    expect((within(panel).getByLabelText('Active') as HTMLInputElement).checked).toBe(false);

    fireEvent.click(within(panel).getByRole('button', { name: 'Save plan' }));
    await waitFor(() =>
      expect(upsertAdminBillingPlan).toHaveBeenCalledWith('pro', {
        id: 'pro',
        name: 'Pro',
        currency: 'USD',
        interval: 'year',
        description: 'Professional plan',
        features: ['unlimited_ai'],
        highlight: true,
        sort_order: 3,
        visible: false,
        active: false,
      }),
    );
  });

  // billing.plan_prices rows are the only source for display and checkout.
  it('edits the cycle rows that checkout actually charges', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));

    expect((within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement).value).toBe(
      '1900',
    );
    expect((within(panel).getByLabelText('Weekly price (cents)') as HTMLInputElement).value).toBe(
      '900',
    );
    // No yearly row in the catalog: the editor offers to start selling it
    // rather than hiding the cycle.
    expect((within(panel).getByLabelText('Yearly price (cents)') as HTMLInputElement).value).toBe(
      '0',
    );

    fireEvent.change(within(panel).getByLabelText('Monthly price (cents)'), {
      target: { value: '2400' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Save monthly' }));

    await waitFor(() =>
      expect(upsertAdminBillingPlanPrice).toHaveBeenCalledWith(
        'pro',
        'month',
        expect.objectContaining({
          price_book: 'standard',
          price_cents: 2400,
          stripe_price_id: 'price_pro_month',
        }),
        'standard',
      ),
    );
    await waitFor(() => expect(within(panel).queryByText('Unsaved changes')).toBeNull());
    expect((within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement).value).toBe(
      '2400',
    );
  });

  it('keeps Standard and Access cycle drafts scoped to their own price book', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    const priceBook = within(panel).getByLabelText('Price book');

    fireEvent.change(priceBook, { target: { value: 'access' } });
    expect((within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement).value).toBe(
      '600',
    );
    expect(
      within(panel).getByText(/Stage all three cycles with distinct Stripe Price IDs/),
    ).toBeTruthy();
    fireEvent.change(within(panel).getByLabelText('Monthly price (cents)'), {
      target: { value: '650' },
    });

    fireEvent.change(priceBook, { target: { value: 'standard' } });
    expect((within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement).value).toBe(
      '1900',
    );
    fireEvent.change(priceBook, { target: { value: 'access' } });
    expect((within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement).value).toBe(
      '650',
    );

    fireEvent.click(within(panel).getByRole('button', { name: 'Save monthly' }));
    await waitFor(() =>
      expect(upsertAdminBillingPlanPrice).toHaveBeenCalledWith(
        'pro',
        'month',
        expect.objectContaining({ price_book: 'access', price_cents: 650 }),
        'access',
      ),
    );
  });

  it('names every cycle toggle with its plan, price book, and interval', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));

    for (const interval of ['week', 'month', 'year']) {
      expect(
        within(panel).getByRole('checkbox', {
          name: `pro standard ${interval} visible on pricing`,
        }),
      ).toBeTruthy();
      expect(
        within(panel).getByRole('checkbox', {
          name: `pro standard ${interval} active and sellable`,
        }),
      ).toBeTruthy();
    }

    fireEvent.change(within(panel).getByLabelText('Price book'), {
      target: { value: 'access' },
    });
    for (const interval of ['week', 'month', 'year']) {
      expect(
        within(panel).getByRole('checkbox', {
          name: `pro access ${interval} visible on pricing`,
        }),
      ).toBeTruthy();
      expect(
        within(panel).getByRole('checkbox', {
          name: `pro access ${interval} active and sellable`,
        }),
      ).toBeTruthy();
    }
  });

  it('fixes Access trials at zero while Standard trial days remain editable', async () => {
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({
        ...catalog,
        plan_prices: catalog.plan_prices.map((price) =>
          price.price_book === 'access' && price.interval === 'month'
            ? { ...price, trial_days: 9 }
            : price,
        ),
      }),
    );
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));

    const standardTrial = within(panel).getByLabelText('Monthly trial days') as HTMLInputElement;
    expect(standardTrial.readOnly).toBe(false);
    fireEvent.change(standardTrial, { target: { value: '8' } });
    expect(standardTrial.value).toBe('8');

    fireEvent.change(within(panel).getByLabelText('Price book'), {
      target: { value: 'access' },
    });
    const accessTrial = within(panel).getByLabelText('Monthly trial days') as HTMLInputElement;
    expect(accessTrial.readOnly).toBe(true);
    expect(accessTrial.value).toBe('0');
    expect(within(panel).getAllByText('Regional Access pricing has no trial.')).toHaveLength(3);

    fireEvent.change(within(panel).getByLabelText('Monthly price (cents)'), {
      target: { value: '650' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Save monthly' }));
    await waitFor(() =>
      expect(upsertAdminBillingPlanPrice).toHaveBeenCalledWith(
        'pro',
        'month',
        expect.objectContaining({ price_book: 'access', trial_days: 0 }),
        'access',
      ),
    );
  });

  it('seeds a missing Access cycle in the reserved Access sort range', async () => {
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({
        ...catalog,
        plan_prices: catalog.plan_prices.filter(
          (price) => !(price.price_book === 'access' && price.interval === 'year'),
        ),
      }),
    );
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    fireEvent.change(within(panel).getByLabelText('Price book'), {
      target: { value: 'access' },
    });
    fireEvent.change(within(panel).getByLabelText('Yearly price (cents)'), {
      target: { value: '3000' },
    });
    fireEvent.change(within(panel).getByLabelText('Yearly Stripe price ID'), {
      target: { value: 'price_access_year_new' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Start selling yearly' }));

    await waitFor(() =>
      expect(upsertAdminBillingPlanPrice).toHaveBeenCalledWith(
        'pro',
        'year',
        expect.objectContaining({ price_book: 'access', sort_order: 102 }),
        'access',
      ),
    );
  });

  it('removes only the selected Access cycle', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    fireEvent.change(within(panel).getByLabelText('Price book'), {
      target: { value: 'access' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Stop selling yearly' }));

    expect(deleteAdminBillingPlanPrice).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Stop selling yearly for pro?' });
    expect(dialog.textContent).toContain('Regional Access');
    expect(dialog.textContent).toContain('New checkouts lose this option immediately');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop selling' }));

    await waitFor(() =>
      expect(deleteAdminBillingPlanPrice).toHaveBeenCalledWith('pro', 'year', 'access'),
    );
    fireEvent.change(within(panel).getByLabelText('Price book'), {
      target: { value: 'standard' },
    });
    expect((within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement).value).toBe(
      '1900',
    );
  });

  it('keeps the stop-selling dialog open when the server refuses the removal', async () => {
    vi.mocked(deleteAdminBillingPlanPrice).mockResolvedValueOnce({
      ok: false,
      status: 409,
      error: 'the Access book must keep all three cycles while active',
    });
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    fireEvent.change(within(panel).getByLabelText('Price book'), {
      target: { value: 'access' },
    });
    fireEvent.click(within(panel).getByRole('button', { name: 'Stop selling yearly' }));
    const dialog = screen.getByRole('dialog', { name: 'Stop selling yearly for pro?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stop selling' }));

    // A refused removal used to close the dialog as though the cycle were gone.
    expect(
      await within(dialog).findByText('Could not stop selling this cycle — nothing changed.'),
    ).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Stop selling yearly for pro?' })).toBeTruthy();
  });

  // An active cycle without a checkout destination is invalid.
  it('refuses to activate a cycle that has no Stripe price id', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));

    // Weekly is the cycle with no Stripe price id in the fixture.
    const activate = within(panel).getByRole('checkbox', {
      name: 'pro standard week active and sellable',
    });
    fireEvent.click(activate);

    expect(within(panel).getByText(/Active needs a Stripe price id/)).toBeTruthy();
    expect(
      (within(panel).getByRole('button', { name: 'Save weekly' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('refuses to activate an offer that has no Stripe price id', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-offers');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit AI Pack' }));
    fireEvent.change(within(panel).getByLabelText('Stripe price ID'), { target: { value: '' } });
    fireEvent.click(within(panel).getByLabelText('Active'));

    expect(within(panel).getByText(/Active needs a Stripe price id/)).toBeTruthy();
    expect(
      (within(panel).getByRole('button', { name: 'Save offer' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('treats a cleared offer price as missing, not free, and still accepts an explicit 0', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-offers');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit AI Pack' }));
    const price = within(panel).getByLabelText('Price (cents)') as HTMLInputElement;
    const save = within(panel).getByRole('button', { name: 'Save offer' }) as HTMLButtonElement;

    fireEvent.change(price, { target: { value: '' } });
    expect(price.value).toBe('');
    expect(within(panel).getByText(/Required\. Enter the price in cents/)).toBeTruthy();
    expect(price.getAttribute('aria-invalid')).toBe('true');
    expect(save.disabled).toBe(true);

    fireEvent.change(price, { target: { value: '0' } });
    expect(within(panel).queryByText(/Required\. Enter the price in cents/)).toBeNull();
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    await waitFor(() =>
      expect(upsertAdminBillingOffer).toHaveBeenCalledWith(
        'ai-pack',
        expect.objectContaining({ price_cents: 0 }),
      ),
    );
  });

  it('will not save a plan cycle whose price was cleared', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    const monthly = within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement;

    fireEvent.change(monthly, { target: { value: '' } });
    expect(monthly.value).toBe('');
    expect(within(panel).getByText(/Required\. Enter the price in cents/)).toBeTruthy();
    const save = within(panel).getByRole('button', { name: 'Save monthly' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    fireEvent.click(save);
    expect(upsertAdminBillingPlanPrice).not.toHaveBeenCalled();

    fireEvent.change(monthly, { target: { value: '12.5' } });
    expect(within(panel).getByText('A whole number of cents, 0 or more.')).toBeTruthy();
    expect(save.disabled).toBe(true);
  });

  it('shows plan features read-only, because the plan upsert cannot store them', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));

    // No control claims to edit a list the PUT handler has no column for.
    expect(within(panel).queryByRole('checkbox', { name: /Unlimited AI/ })).toBeNull();
    expect(within(panel).queryByRole('textbox', { name: /Feature keys/ })).toBeNull();

    // The derived list is still readable, and a save carries it back untouched.
    expect(within(panel).getByText('unlimited_ai')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: 'Save plan' }));
    await waitFor(() =>
      expect(upsertAdminBillingPlan).toHaveBeenCalledWith(
        'pro',
        expect.objectContaining({ features: ['unlimited_ai'] }),
      ),
    );
  });

  it('reports the message the server sent rather than a generic failure', async () => {
    vi.mocked(upsertAdminBillingPlan).mockResolvedValueOnce({
      ok: false,
      status: 403,
      error: 'Billing changes are admin-only',
    });
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    fireEvent.click(within(panel).getByRole('button', { name: 'Save plan' }));

    expect(await screen.findByText('Billing changes are admin-only')).toBeTruthy();
    expect(screen.queryByText('Could not save plan.')).toBeNull();
  });

  it('says a typed id creates a new plan, because this route lists inactive ones too', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    // `pro` is deactivated in the fixture and still rehydrates: the admin route
    // reads CatalogAll precisely so retired rows come back.
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    expect(within(panel).queryByText(/No plan in the catalog uses this id/)).toBeNull();

    fireEvent.change(within(panel).getByLabelText('ID'), { target: { value: 'legacy' } });
    expect(within(panel).getByText(/No plan in the catalog uses this id/)).toBeTruthy();
  });

  it('marks a deactivated plan and offer in their list rows', async () => {
    renderWorkbench();
    const plans = await screen.findByTestId('panel-plans');
    expect((await within(plans).findByRole('button', { name: 'Edit Pro' })).textContent).toContain(
      '· off',
    );

    const offers = screen.getByTestId('panel-offers');
    expect(within(offers).getByRole('button', { name: 'Edit AI Pack' }).textContent).toContain(
      '· hidden · off',
    );
  });

  it('seeds a new plan with metadata only', async () => {
    const teamPlan = {
      id: 'team',
      name: 'Team',
      currency: 'USD',
      interval: 'month',
      description: '',
      features: [],
      highlight: false,
      sort_order: 0,
      visible: true,
      active: true,
    };
    vi.mocked(fetchAdminBillingCatalogResult)
      .mockResolvedValueOnce(loaded(catalog))
      .mockResolvedValue(loaded(catalog));
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'New plan' }));

    fireEvent.change(within(panel).getByLabelText('ID'), { target: { value: 'team' } });
    fireEvent.change(within(panel).getByLabelText('Name'), { target: { value: 'Team' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Save plan' }));

    await waitFor(() => expect(upsertAdminBillingPlan).toHaveBeenCalledWith('team', teamPlan));
    await waitFor(() => expect(within(panel).queryByText('Unsaved changes')).toBeNull());
    expect(
      within(panel).getByRole('button', { name: 'Edit Team' }).getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('adopts the authoritative row returned by the post-save catalog reload', async () => {
    const canonical = { ...catalog.plans[0]!, name: 'Pro canonical' };
    vi.mocked(fetchAdminBillingCatalogResult)
      .mockResolvedValueOnce(loaded(catalog))
      .mockResolvedValue(loaded({ ...catalog, plans: [canonical] }));
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    fireEvent.change(within(panel).getByLabelText('Name'), { target: { value: 'Pro typed' } });
    fireEvent.click(within(panel).getByRole('button', { name: 'Save plan' }));

    await waitFor(() =>
      expect((within(panel).getByLabelText('Name') as HTMLInputElement).value).toBe(
        'Pro canonical',
      ),
    );
    expect(within(panel).queryByText('Unsaved changes')).toBeNull();
  });

  it('guards row and New switches before replacing a dirty plan draft', async () => {
    const starter = { ...catalog.plans[0]!, id: 'starter', name: 'Starter' };
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({ ...catalog, plans: [...catalog.plans, starter] }),
    );
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    fireEvent.change(within(panel).getByLabelText('Name'), { target: { value: 'Pro edited' } });

    fireEvent.click(within(panel).getByRole('button', { name: 'Edit Starter' }));
    let dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('unsaved plan draft');
    expect((within(panel).getByLabelText('Name') as HTMLInputElement).value).toBe('Pro edited');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(within(panel).getByRole('button', { name: 'New plan' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect((within(panel).getByLabelText('ID') as HTMLInputElement).value).toBe('');
    expect(within(panel).queryByText('Unsaved changes')).toBeNull();
  });

  it('does not offer Regional Access pricing for Starter', async () => {
    const starter = { ...catalog.plans[0]!, id: 'starter', name: 'Starter' };
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({ ...catalog, plans: [...catalog.plans, starter] }),
    );
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Starter' }));

    const priceBook = within(panel).getByLabelText('Price book');
    expect(within(priceBook).getByRole('option', { name: /Standard/ })).toBeTruthy();
    expect(within(priceBook).queryByRole('option', { name: /Regional Access/ })).toBeNull();
  });

  it('tracks cycle drafts and guards New until they are discarded', async () => {
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    fireEvent.change(within(panel).getByLabelText('Monthly price (cents)'), {
      target: { value: '2500' },
    });
    await waitFor(() => expect(within(panel).getByText('Unsaved changes')).toBeTruthy());

    fireEvent.click(within(panel).getByRole('button', { name: 'New plan' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('unsaved plan draft');
    expect((within(panel).getByLabelText('Monthly price (cents)') as HTMLInputElement).value).toBe(
      '2500',
    );

    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect((within(panel).getByLabelText('ID') as HTMLInputElement).value).toBe('');
    expect(within(panel).queryByLabelText('Monthly price (cents)')).toBeNull();
  });

  it('hydrates the complete service, entitlement, offer, rule, and paywall contracts', async () => {
    renderWorkbench();

    const services = await screen.findByTestId('panel-services');
    // Wait for catalog hydration — panel mounts while still showing "Loading catalog…".
    fireEvent.click(await within(services).findByRole('button', { name: 'Edit Learn' }));
    expect((within(services).getByLabelText('Sort order') as HTMLInputElement).value).toBe('7');
    expect((within(services).getByLabelText('Active') as HTMLInputElement).checked).toBe(false);

    const entitlements = screen.getByTestId('panel-entitlements');
    fireEvent.click(within(entitlements).getByRole('button', { name: 'Edit Unlimited AI' }));
    expect((within(entitlements).getByLabelText('Unit') as HTMLInputElement).value).toBe('runs');
    expect((within(entitlements).getByLabelText('Reset period') as HTMLSelectElement).value).toBe(
      'billing_cycle',
    );
    expect((within(entitlements).getByLabelText('Rollover') as HTMLInputElement).checked).toBe(
      true,
    );

    const offers = screen.getByTestId('panel-offers');
    fireEvent.click(within(offers).getByRole('button', { name: 'Edit AI Pack' }));
    expect((within(offers).getByLabelText('Reference type') as HTMLInputElement).value).toBe(
      'course',
    );
    // Grant amount / key were wired to columns the Go offer struct never had.
    expect(within(offers).queryByRole('spinbutton', { name: 'Grant amount' })).toBeNull();
    expect(within(offers).queryByRole('textbox', { name: 'Grant key' })).toBeNull();

    const rules = screen.getByTestId('panel-grant-rules');
    fireEvent.click(within(rules).getByRole('button', { name: 'Edit plan pro' }));
    expect((within(rules).getByLabelText('Content reference type') as HTMLInputElement).value).toBe(
      'course',
    );
    expect((within(rules).getByLabelText('Content reference ID') as HTMLInputElement).value).toBe(
      'arrays',
    );

    const paywalls = screen.getByTestId('panel-paywalls');
    const offerSelect = within(paywalls).getByLabelText('Required offer ID') as HTMLSelectElement;
    expect(offerSelect.options[0]?.textContent).toBe('None');
    fireEvent.click(within(paywalls).getByRole('button', { name: 'Edit course arrays' }));
    expect((within(paywalls).getByLabelText('Preview allowed') as HTMLInputElement).checked).toBe(
      true,
    );

    const grants = screen.getByTestId('panel-grants');
    expect(within(grants).getByLabelText('Content reference type')).toBeTruthy();
    expect(within(grants).getByLabelText('Content reference ID')).toBeTruthy();
  });

  it('requires confirmation before deleting a selected billing rule', async () => {
    renderWorkbench();
    const rules = await screen.findByTestId('panel-grant-rules');
    fireEvent.click(await within(rules).findByRole('button', { name: 'Edit plan pro' }));
    fireEvent.click(within(rules).getByRole('button', { name: 'Delete selected' }));
    expect(deleteAdminGrantRule).not.toHaveBeenCalled();

    // The dialog has to carry more than the list behind it, or a mis-click on a
    // long list is confirmed rather than caught.
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('plan pro → grants unlimited_ai');
    expect(dialog.textContent).toContain('stops receiving it');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteAdminGrantRule).toHaveBeenCalledWith(11));
  });

  it('keeps the delete dialog open when the server refuses the delete', async () => {
    vi.mocked(deleteAdminGrantRule).mockResolvedValue({
      ok: false,
      status: 409,
      error: 'rule is in use',
    });
    renderWorkbench();
    const rules = await screen.findByTestId('panel-grant-rules');
    fireEvent.click(await within(rules).findByRole('button', { name: 'Edit plan pro' }));
    fireEvent.click(within(rules).getByRole('button', { name: 'Delete selected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    // A refused delete used to close the dialog as though the rule were gone.
    expect(await screen.findByText('Delete failed — nothing changed.')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('names the paywall row and what un-gating it does before deleting it', async () => {
    renderWorkbench();
    const paywalls = await screen.findByTestId('panel-paywalls');
    fireEvent.click(await within(paywalls).findByRole('button', { name: 'Edit course arrays' }));
    fireEvent.click(within(paywalls).getByRole('button', { name: 'Delete selected' }));

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('course arrays · needs unlimited_ai');
    expect(dialog.textContent).toContain('becomes free for every visitor');
    expect(deleteAdminPaywall).not.toHaveBeenCalled();
  });

  it('resolves a profile ID pasted in upper case', async () => {
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    fireEvent.change(within(grants).getByLabelText('Profile ID'), {
      target: { value: ' PROFILE-1 ' },
    });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));

    // The API echoes ids in lower case and both lookups compare the echo, so an
    // upper-case paste was reported as a broken response and never resolved.
    expect(await within(grants).findByText(/Grants to ada@example.com/)).toBeTruthy();
    expect(getAdminUser).toHaveBeenCalledWith('profile-1');
  });

  it('refuses to create a grant until the profile id resolves, and names the account', async () => {
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    const create = within(grants).getByRole('button', {
      name: 'Create grant',
    }) as HTMLButtonElement;

    fireEvent.change(within(grants).getByLabelText('Profile ID'), {
      target: { value: 'profile-1' },
    });
    fireEvent.change(within(grants).getByLabelText('Content reference type'), {
      target: { value: 'course' },
    });
    fireEvent.change(within(grants).getByLabelText('Content reference ID'), {
      target: { value: 'arrays' },
    });
    // Free text with no lookup: nothing on screen said whose account this was.
    expect(create.disabled).toBe(true);

    fireEvent.blur(within(grants).getByLabelText('Profile ID'));
    await waitFor(() => expect(create.disabled).toBe(false));
    expect(within(grants).getByText(/Grants to ada@example.com/)).toBeTruthy();

    fireEvent.click(create);
    expect(createAdminBillingGrant).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('ada@example.com');
    expect(dialog.textContent).toContain('content course arrays');
    expect(dialog.textContent).toContain('can be revoked later');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Create grant' }));
    await waitFor(() =>
      expect(createAdminBillingGrant).toHaveBeenCalledWith(
        {
          profile_id: 'profile-1',
          content_ref_type: 'course',
          content_ref_id: 'arrays',
          reason: 'admin',
        },
        expect.any(String),
      ),
    );
  });

  it('refuses a grant whose expiry date has already passed', async () => {
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    const create = within(grants).getByRole('button', {
      name: 'Create grant',
    }) as HTMLButtonElement;
    fireEvent.change(within(grants).getByLabelText('Profile ID'), {
      target: { value: 'profile-1' },
    });
    fireEvent.change(within(grants).getByLabelText('Content reference type'), {
      target: { value: 'course' },
    });
    fireEvent.change(within(grants).getByLabelText('Content reference ID'), {
      target: { value: 'arrays' },
    });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));
    await waitFor(() => expect(create.disabled).toBe(false));

    const expires = within(grants).getByLabelText('Expires (optional)');
    fireEvent.change(expires, { target: { value: '2020-01-01' } });
    expect(create.disabled).toBe(true);
    expect(within(grants).getByText('Choose today or a later date (UTC).')).toBeTruthy();

    fireEvent.change(expires, { target: { value: '2999-12-31' } });
    expect(create.disabled).toBe(false);
    expect(createAdminBillingGrant).not.toHaveBeenCalled();
  });

  it('only submits whole meter amounts within the ledger range', async () => {
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({ ...catalog, entitlements: [{ ...catalog.entitlements[0]!, active: true }] }),
    );
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    const create = within(grants).getByRole('button', {
      name: 'Create grant',
    }) as HTMLButtonElement;
    fireEvent.change(within(grants).getByLabelText('Profile ID'), {
      target: { value: 'profile-1' },
    });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));
    await waitFor(() => expect(within(grants).getByText(/Grants to ada@example.com/)).toBeTruthy());
    expect((within(grants).getByLabelText('Entitlement key') as HTMLSelectElement).value).toBe(
      'unlimited_ai',
    );
    const amount = within(grants).getByRole('spinbutton', { name: 'Amount' });
    expect(create.disabled).toBe(true);
    fireEvent.change(amount, { target: { value: '1.5' } });
    expect(create.disabled).toBe(true);
    fireEvent.change(amount, { target: { value: '2147483648' } });
    expect(create.disabled).toBe(true);
    fireEvent.change(amount, { target: { value: '5' } });
    expect(create.disabled).toBe(false);

    fireEvent.click(create);
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Create grant' }),
    );
    await waitFor(() =>
      expect(createAdminBillingGrant).toHaveBeenCalledWith(
        {
          profile_id: 'profile-1',
          entitlement_key: 'unlimited_ai',
          amount: 5,
          reason: 'admin',
        },
        expect.any(String),
      ),
    );
  });

  it('retries a meter grant under one Idempotency-Key and mints a new one after success', async () => {
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({ ...catalog, entitlements: [{ ...catalog.entitlements[0]!, active: true }] }),
    );
    // The first confirm's response is lost; the server may already have written
    // the grant and its meter credit.
    vi.mocked(createAdminBillingGrant)
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'Network error' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ok: true, id: 'g1', replayed: true },
      })
      .mockResolvedValue({ ok: true, status: 200, data: { ok: true, id: 'g2', replayed: false } });
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    const fill = async (amount: string, reason: string) => {
      fireEvent.change(within(grants).getByLabelText('Profile ID'), {
        target: { value: 'profile-1' },
      });
      fireEvent.blur(within(grants).getByLabelText('Profile ID'));
      await waitFor(() =>
        expect(within(grants).getByText(/Grants to ada@example.com/)).toBeTruthy(),
      );
      fireEvent.change(within(grants).getByLabelText('Entitlement key'), {
        target: { value: 'unlimited_ai' },
      });
      fireEvent.change(within(grants).getByRole('spinbutton', { name: 'Amount' }), {
        target: { value: amount },
      });
      fireEvent.change(within(grants).getByLabelText('Reason'), { target: { value: reason } });
    };
    const confirm = async (calls: number) => {
      fireEvent.click(within(grants).getByRole('button', { name: 'Create grant' }));
      fireEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: 'Create grant' }),
      );
      await waitFor(() => expect(createAdminBillingGrant).toHaveBeenCalledTimes(calls));
    };
    const keyOf = (call: number) => vi.mocked(createAdminBillingGrant).mock.calls[call]![1];

    await fill('5', 'support goodwill');
    await confirm(1);
    // The failure keeps the dialog open; the operator backs out, rewords the
    // reason and confirms again. The reason is free text, so the intent — and
    // its key — is unchanged and the server replays instead of granting twice.
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    fireEvent.change(within(grants).getByLabelText('Reason'), {
      target: { value: 'support goodwill (ticket 42)' },
    });
    await confirm(2);
    expect(keyOf(1)).toBe(keyOf(0));
    expect(vi.mocked(createAdminBillingGrant).mock.calls[1]![0]).toMatchObject({
      amount: 5,
      reason: 'support goodwill (ticket 42)',
    });

    // A confirmed success settles the key: the same grant again is a new grant.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await fill('5', 'support goodwill');
    await confirm(3);
    expect(keyOf(2)).not.toBe(keyOf(0));
  });

  it('gives a grant for a different amount its own Idempotency-Key', async () => {
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({ ...catalog, entitlements: [{ ...catalog.entitlements[0]!, active: true }] }),
    );
    vi.mocked(createAdminBillingGrant).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'unavailable',
    });
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    fireEvent.change(within(grants).getByLabelText('Profile ID'), {
      target: { value: 'profile-1' },
    });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));
    await waitFor(() => expect(within(grants).getByText(/Grants to ada@example.com/)).toBeTruthy());
    expect((within(grants).getByLabelText('Entitlement key') as HTMLSelectElement).value).toBe(
      'unlimited_ai',
    );
    const amount = within(grants).getByRole('spinbutton', { name: 'Amount' });
    fireEvent.change(amount, { target: { value: '5' } });
    fireEvent.click(within(grants).getByRole('button', { name: 'Create grant' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Create grant' }),
    );
    await waitFor(() => expect(createAdminBillingGrant).toHaveBeenCalledTimes(1));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

    // A different amount is a different intent; reusing the key would make the
    // server answer with the 5-unit grant as though 50 had landed.
    fireEvent.change(amount, { target: { value: '50' } });
    fireEvent.click(within(grants).getByRole('button', { name: 'Create grant' }));
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Create grant' }),
    );
    await waitFor(() => expect(createAdminBillingGrant).toHaveBeenCalledTimes(2));
    const [first, second] = vi.mocked(createAdminBillingGrant).mock.calls;
    expect(second![1]).not.toBe(first![1]);
  });

  it('resolves a grant target through the billing record when the Users grant is missing', async () => {
    // Revenue manage without Users: the name lookup is refused, but the exact ID
    // can still be confirmed on a route this panel's own grant covers.
    vi.mocked(getAdminUser).mockRejectedValue(new Error('forbidden'));
    vi.mocked(getAdminUserBillingResult).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        profile_id: 'profile-1',
        plan_id: 'pro',
        subscription_status: 'active',
        current_period_end: null,
      },
    } as never);
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    fireEvent.change(within(grants).getByLabelText('Profile ID'), {
      target: { value: 'profile-1' },
    });
    fireEvent.change(within(grants).getByLabelText('Content reference type'), {
      target: { value: 'course' },
    });
    fireEvent.change(within(grants).getByLabelText('Content reference ID'), {
      target: { value: 'arrays' },
    });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));

    expect(
      await within(grants).findByText(/Grants to the pro \/ active account with this ID/),
    ).toBeTruthy();
    expect(getAdminUserBillingResult).toHaveBeenCalledWith('profile-1');
    expect(within(grants).queryByText('forbidden')).toBeNull();
    expect(
      (within(grants).getByRole('button', { name: 'Create grant' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it('explains the missing grant when neither lookup can confirm the account', async () => {
    vi.mocked(getAdminUser).mockRejectedValue(new Error('forbidden'));
    vi.mocked(getAdminUserBillingResult).mockResolvedValue({
      ok: false,
      status: 403,
      error: 'forbidden',
    });
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    fireEvent.change(within(grants).getByLabelText('Profile ID'), {
      target: { value: 'profile-1' },
    });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));

    expect(
      await within(grants).findByText(/needs the Users grant \(Accounts, view\)/),
    ).toBeTruthy();
    expect(
      (within(grants).getByRole('button', { name: 'Create grant' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('reports a wrong ID as no account even without the Users grant', async () => {
    vi.mocked(getAdminUser).mockRejectedValue(new Error('forbidden'));
    vi.mocked(getAdminUserBillingResult).mockResolvedValue({
      ok: false,
      status: 404,
      error: 'not found',
    });
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    fireEvent.change(within(grants).getByLabelText('Profile ID'), { target: { value: 'nope' } });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));

    expect(await within(grants).findByText('No account with that profile ID.')).toBeTruthy();
  });

  it('keeps the grant button locked when the profile id names no account', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(null);
    renderWorkbench();
    const grants = await screen.findByTestId('panel-grants');
    fireEvent.change(within(grants).getByLabelText('Profile ID'), { target: { value: 'nope' } });
    fireEvent.change(within(grants).getByLabelText('Content reference type'), {
      target: { value: 'course' },
    });
    fireEvent.change(within(grants).getByLabelText('Content reference ID'), {
      target: { value: 'arrays' },
    });
    fireEvent.blur(within(grants).getByLabelText('Profile ID'));

    expect(await within(grants).findByText('No account with that profile ID.')).toBeTruthy();
    expect(
      (within(grants).getByRole('button', { name: 'Create grant' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('restores the save action and reports a rejected request', async () => {
    vi.mocked(upsertAdminBillingPlan).mockRejectedValueOnce(new Error('Network unavailable'));
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    const save = within(panel).getByRole('button', { name: 'Save plan' }) as HTMLButtonElement;
    fireEvent.click(save);

    expect(await screen.findByText('Network unavailable')).toBeTruthy();
    await waitFor(() => expect(save.disabled).toBe(false));
  });

  it('renders empty lists rather than crashing when Go sends nil slices as null', async () => {
    // `services` and `grant_rules` are built from snapshot slices that stay nil
    // while their tables are empty, and Go marshals a nil slice as `null`.
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({ ...catalog, services: null, grant_rules: null } as unknown as AdminBillingCatalog),
    );
    renderWorkbench();

    const services = await screen.findByTestId('panel-services');
    await waitFor(() => expect(within(services).getByText('No rows.')).toBeTruthy());
    expect(within(screen.getByTestId('panel-grant-rules')).getByText('No rows.')).toBeTruthy();
    expect(
      within(screen.getByTestId('panel-plans')).getByRole('button', { name: 'Edit Pro' }),
    ).toBeTruthy();
  });

  it('reports why the catalog load failed and retries it', async () => {
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValueOnce({
      ok: false,
      status: 503,
      error: 'entitlement engine unavailable',
    });
    renderWorkbench();

    const panel = await screen.findByTestId('panel-plans');
    await waitFor(() =>
      expect(within(panel).getByText('entitlement engine unavailable')).toBeTruthy(),
    );

    fireEvent.click(within(panel).getAllByRole('button', { name: /Retry/ })[0]!);
    expect(await within(panel).findByRole('button', { name: 'Edit Pro' })).toBeTruthy();
  });

  it('saves an edit to the selected grant rule through the upsert', async () => {
    renderWorkbench();
    const rules = await screen.findByTestId('panel-grant-rules');
    fireEvent.click(await within(rules).findByRole('button', { name: 'Edit plan pro' }));
    fireEvent.change(within(rules).getByLabelText('Amount'), { target: { value: '100' } });

    fireEvent.click(within(rules).getByRole('button', { name: 'Save grant rule' }));
    await waitFor(() =>
      expect(createAdminGrantRule).toHaveBeenCalledWith({ ...catalog.grant_rules[0], amount: 100 }),
    );
  });

  it('refuses to save a re-keyed grant rule, which would add a second one', async () => {
    renderWorkbench();
    const rules = await screen.findByTestId('panel-grant-rules');
    fireEvent.click(await within(rules).findByRole('button', { name: 'Edit plan pro' }));
    fireEvent.change(within(rules).getByLabelText('Source ID'), { target: { value: 'starter' } });

    const save = within(rules).getByRole('button', { name: 'Save grant rule' });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    expect(within(rules).getByText(/would add a second rule/)).toBeTruthy();
    fireEvent.click(save);
    expect(createAdminGrantRule).not.toHaveBeenCalled();
  });

  it('refuses to save a paywall whose ref changed, because ref type + ref ID is its identity', async () => {
    renderWorkbench();
    const paywalls = await screen.findByTestId('panel-paywalls');
    fireEvent.click(await within(paywalls).findByRole('button', { name: 'Edit course arrays' }));
    fireEvent.change(within(paywalls).getByLabelText('Ref ID'), { target: { value: 'strings' } });

    const save = within(paywalls).getByRole('button', { name: 'Save paywall' });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    expect(within(paywalls).getByText(/would add a second paywall/)).toBeTruthy();
    fireEvent.click(save);
    expect(upsertAdminPaywall).not.toHaveBeenCalled();
  });

  it('selects the row a create returned so it can be deleted without hunting for it', async () => {
    vi.mocked(upsertAdminPaywall).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 77 },
    });
    vi.mocked(fetchAdminBillingCatalogResult).mockResolvedValue(
      loaded({
        ...catalog,
        entitlements: [{ ...catalog.entitlements[0]!, active: true }],
      }),
    );
    renderWorkbench();
    const paywalls = await screen.findByTestId('panel-paywalls');
    fireEvent.click(await within(paywalls).findByRole('button', { name: 'New paywall' }));
    fireEvent.change(within(paywalls).getByLabelText('Ref ID'), { target: { value: 'two-sum' } });
    fireEvent.change(within(paywalls).getByLabelText('Required entitlement'), {
      target: { value: 'unlimited_ai' },
    });

    const del = within(paywalls).getByRole('button', {
      name: 'Delete selected',
    }) as HTMLButtonElement;
    expect(del.disabled).toBe(true);
    fireEvent.click(within(paywalls).getByRole('button', { name: 'Save paywall' }));

    await waitFor(() => expect(del.disabled).toBe(false));
    expect((within(paywalls).getByLabelText('ID') as HTMLInputElement).value).toBe('77');
    await waitFor(() => expect(within(paywalls).queryByText('Unsaved changes')).toBeNull());
    expect(
      within(paywalls)
        .getByRole('button', { name: 'Edit item two-sum' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('offers closed-set columns as pickers filtered to active rows', async () => {
    renderWorkbench();
    const rules = await screen.findByTestId('panel-grant-rules');
    const sourceKind = (await within(rules).findByLabelText('Source kind')) as HTMLSelectElement;
    expect(Array.from(sourceKind.options).map((o) => o.value)).toEqual(['plan', 'offer']);

    // The fixture entitlement is deactivated, so it is not offered — but the
    // paywall already pointing at it keeps showing the value it stores.
    const paywalls = screen.getByTestId('panel-paywalls');
    const offerSelect = within(paywalls).getByLabelText('Required offer ID') as HTMLSelectElement;
    expect(offerSelect.options[0]?.textContent).toBe('None');
    fireEvent.click(within(paywalls).getByRole('button', { name: 'Edit course arrays' }));
    const required = within(paywalls).getByLabelText('Required entitlement') as HTMLSelectElement;
    expect(required.value).toBe('unlimited_ai');
    expect(Array.from(required.options).map((o) => o.text)).toEqual([
      '—',
      'unlimited_ai (not in catalog)',
    ]);
  });

  it('flags an edited draft as unsaved and keeps the panels up while the reload runs', async () => {
    const refreshed = deferred<Awaited<ReturnType<typeof fetchAdminBillingCatalogResult>>>();
    vi.mocked(fetchAdminBillingCatalogResult)
      .mockResolvedValueOnce(loaded(catalog))
      .mockReturnValueOnce(refreshed.promise);
    renderWorkbench();
    const panel = await screen.findByTestId('panel-plans');
    fireEvent.click(await within(panel).findByRole('button', { name: 'Edit Pro' }));
    expect(within(panel).queryByText('Unsaved changes')).toBeNull();

    fireEvent.change(within(panel).getByLabelText('Name'), {
      target: { value: 'Pro updated' },
    });
    expect(within(panel).getAllByText('Unsaved changes').length).toBeGreaterThan(0);

    fireEvent.click(within(panel).getByRole('button', { name: 'Save plan' }));
    await waitFor(() => expect(upsertAdminBillingPlan).toHaveBeenCalled());
    // The post-save reload is still in flight and every panel is still readable.
    expect(screen.queryByText('Loading catalog…')).toBeNull();
    expect(
      within(screen.getByTestId('panel-services')).getByRole('button', { name: 'Edit Learn' }),
    ).toBeTruthy();

    await act(async () => {
      refreshed.resolve(loaded(catalog));
      await refreshed.promise;
    });
  });
});
