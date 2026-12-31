/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BillingUsagePage } from './BillingUsagePage';
import {
  EntitlementsProvider,
  resetEntitlementsCachesForTests,
  useEntitlementsContext,
} from './EntitlementsProvider';
import type { BillingCatalog, BillingMe } from './types';

const pending = vi.hoisted(() => {
  const me: Array<(value: BillingMe | null) => void> = [];
  const catalog: Array<(value: BillingCatalog | null) => void> = [];
  return {
    me,
    catalog,
    fetchBillingMe: vi.fn(() => new Promise<BillingMe | null>((r) => me.push(r))),
    fetchBillingCatalog: vi.fn(() => new Promise<BillingCatalog | null>((r) => catalog.push(r))),
    fetchBillingPurchases: vi.fn(
      async (_signal?: AbortSignal): Promise<Array<Record<string, unknown>>> => [],
    ),
    fetchBillingUsage: vi.fn(
      async (_meter?: string, _surface?: string, _signal?: AbortSignal) => null,
    ),
    removeBillingAddon: vi.fn(async (..._args: unknown[]) => ({ ok: true })),
  };
});

vi.mock('./api', () => ({
  fetchBillingCatalog: pending.fetchBillingCatalog,
  fetchBillingMe: pending.fetchBillingMe,
  fetchBillingPurchases: pending.fetchBillingPurchases,
  fetchBillingUsage: pending.fetchBillingUsage,
  removeBillingAddon: (...args: unknown[]) => pending.removeBillingAddon(...args),
}));

const CATALOG: BillingCatalog = {
  enabled: true,
  services: [
    { id: 'ai', name: 'AI', description: '', sort_order: 1, active: true },
    { id: 'autoapply', name: 'Auto-apply', description: '', sort_order: 2, active: true },
    { id: 'resumes', name: 'Resumes', description: '', sort_order: 3, active: true },
  ],
  entitlements: [
    {
      key: 'ai_requests',
      service_id: 'ai',
      kind: 'meter',
      unit: 'request',
      reset_period: 'day',
      rollover: false,
      display_name: 'AI Requests',
      description: '',
      active: true,
    },
    {
      key: 'job_applies',
      service_id: 'autoapply',
      kind: 'meter',
      unit: 'apply',
      reset_period: 'billing_cycle',
      rollover: true,
      display_name: 'Job Applies',
      description: '',
      active: true,
    },
    {
      key: 'resume_exports',
      service_id: 'resumes',
      kind: 'meter',
      unit: 'export',
      reset_period: 'month',
      rollover: false,
      display_name: 'Resume Exports',
      description: '',
      active: true,
    },
  ],
  plans: [],
  offers: [
    {
      id: 'pack_applies_50',
      kind: 'pack_one_time',
      title: '50 Apply Credits',
      description: 'Assisted job applications',
      price_cents: 500,
      max_quantity: 10,
      sort_order: 1,
      grant_key: 'job_applies',
      visible: true,
      active: true,
    },
  ],
};

const ME: BillingMe = {
  profile_id: 'u1',
  plan_id: 'pro',
  effective_plan_id: 'pro',
  subscription_status: 'none',
  flags: {},
  limits: {
    ai_requests: -1,
    job_applies: -1,
    resume_exports: -1,
  },
  balances: {
    ai_requests: -1,
    job_applies: -1,
    resume_exports: -1,
  },
  content: {},
  addons: [],
};

describe('BillingUsagePage product filters', () => {
  beforeEach(() => {
    resetEntitlementsCachesForTests();
    pending.me.length = 0;
    pending.catalog.length = 0;
    pending.fetchBillingPurchases.mockReset().mockResolvedValue([]);
    pending.removeBillingAddon.mockClear();
    pending.fetchBillingUsage.mockReset().mockResolvedValue(null);
  });

  afterEach(() => cleanup());

  it('defaults to job apply packs and every meter', async () => {
    render(
      <EntitlementsProvider
        profile={{ id: 'u1', plan_id: 'pro', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <BillingUsagePage />
      </EntitlementsProvider>,
    );

    pending.me[0]?.(ME);
    pending.catalog[0]?.(CATALOG);
    // ensureCatalog from the page may queue a second catalog resolve
    pending.catalog[1]?.(CATALOG);

    expect(await screen.findByText('Job Applies')).toBeTruthy();
    expect(screen.getByText('Resume Exports')).toBeTruthy();
    expect(screen.getByText('AI Requests')).toBeTruthy();
    expect(screen.getByText('Buy more applies')).toBeTruthy();
    expect(screen.getByText('50 Apply Credits')).toBeTruthy();
  });

  it.each([
    ['active', false, 'Renews'],
    ['trialing', false, 'First charge'],
    ['comp', false, 'Period ends'],
    ['active', true, 'Access ends'],
  ] as const)('labels a %s subscription with scheduled end %s', async (status, ends, label) => {
    render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await act(async () => {
      for (const resolve of pending.me.splice(0))
        resolve({
          ...ME,
          subscription_status: status,
          current_period_end: '2099-10-15T12:00:00Z',
          cancel_at_period_end: ends,
        });
      for (const resolve of pending.catalog.splice(0)) resolve(CATALOG);
    });
    const details = screen.getByRole('region', { name: 'Subscription details' });
    expect(details.textContent).toContain(label);
    if (label !== 'Renews') expect(details.textContent).not.toContain('Renews');
  });

  it('retries a failed ledger without reporting a false empty state', async () => {
    pending.fetchBillingUsage
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ meters: {}, ledger: [] } as never);
    render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await act(async () => {
      for (const resolve of pending.me.splice(0)) resolve(ME);
      for (const resolve of pending.catalog.splice(0)) resolve(CATALOG);
    });
    const retry = await screen.findByRole('button', { name: 'Retry ledger' });
    expect(screen.queryByText(/No ledger activity/)).toBeNull();
    fireEvent.click(retry);
    expect(await screen.findByText(/No ledger activity recorded yet for Job Applies/)).toBeTruthy();
    expect(pending.fetchBillingUsage).toHaveBeenCalledTimes(2);
  });

  it('keeps mismatched ledger rows and their export out of the selected meter', async () => {
    pending.fetchBillingUsage.mockResolvedValueOnce({
      meters: {},
      ledger_meter: 'ai_requests',
      ledger: [{ id: '1', reason: 'Different meter' }],
    } as never);
    render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await act(async () => {
      for (const resolve of pending.me.splice(0)) resolve(ME);
      for (const resolve of pending.catalog.splice(0)) resolve(CATALOG);
    });
    expect(await screen.findByRole('button', { name: 'Retry ledger' })).toBeTruthy();
    expect(screen.queryByText('Different meter')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Export CSV' })).toBeNull();
  });

  it('exposes the rest of a long ledger without a second request', async () => {
    pending.fetchBillingUsage.mockResolvedValueOnce({
      meters: {},
      ledger: Array.from({ length: 16 }, (_, i) => ({ id: i, reason: `Entry ${i + 1}` })),
    } as never);
    render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await act(async () => {
      for (const resolve of pending.me.splice(0)) resolve(ME);
      for (const resolve of pending.catalog.splice(0)) resolve(CATALOG);
    });
    const toggle = await screen.findByRole('button', { name: 'Show all 16 entries' });
    expect(screen.queryByText('Entry 16')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText('Entry 16')).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(toggle);
    expect(screen.queryByText('Entry 16')).toBeNull();
    expect(pending.fetchBillingUsage).toHaveBeenCalledTimes(1);
  });

  it('shows the fallback plan while billing has not loaded', async () => {
    render(
      <EntitlementsProvider
        profile={{ id: 'u1', plan_id: 'pro', subscription_status: 'active' }}
        isAnonymous={false}
      >
        <BillingUsagePage
          fallbackPlan={{ planId: 'pro', status: 'active', periodEnd: '2099-06-01T00:00:00.000Z' }}
        />
      </EntitlementsProvider>,
    );

    expect(await screen.findByText(/Current plan/)).toBeTruthy();
    expect(screen.getByText('pro')).toBeTruthy();
    expect(screen.getByText(/Status: active/)).toBeTruthy();
    expect(screen.queryByText(/Loading your plan/)).toBeNull();
  });

  it('shows the fallback plan when billing could not be read', async () => {
    render(
      <EntitlementsProvider
        profile={{ id: 'u1', plan_id: 'pro', subscription_status: 'active' }}
        isAnonymous={false}
      >
        <BillingUsagePage
          fallbackPlan={{ planId: 'pro', status: 'active', periodEnd: '2099-06-01T00:00:00.000Z' }}
        />
      </EntitlementsProvider>,
    );

    pending.me[0]?.(null);
    pending.catalog[0]?.(CATALOG);
    pending.catalog[1]?.(CATALOG);

    expect(await screen.findByText(/Current plan/)).toBeTruthy();
    expect(screen.getByText('pro')).toBeTruthy();
    expect(screen.getByText(/Status: active/)).toBeTruthy();
    expect(screen.queryByText(/Status: none/)).toBeNull();
  });

  it('makes a filtered empty history reversible and leaves exports disabled without rows', async () => {
    pending.fetchBillingPurchases.mockResolvedValueOnce([
      {
        id: 'p1',
        offer_id: 'Example pack',
        amount_cents: 1250,
        status: 'completed',
        currency: 'usd',
      },
    ]);
    render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    const amount = await screen.findByText('$12.50');
    expect(amount.getAttribute('translate')).toBe('no');
    fireEvent.click(screen.getByRole('button', { name: 'Refunded' }));
    expect(screen.getByText('No refunded purchases.')).toBeTruthy();
    expect(screen.queryByText('No purchases yet.')).toBeNull();
    expect(screen.getByTestId('export-purchases-csv').hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Show all purchases' }));
    expect(screen.getByText('Example pack')).toBeTruthy();
    expect(screen.getByTestId('export-purchases-csv').hasAttribute('disabled')).toBe(false);
    expect(pending.fetchBillingPurchases).toHaveBeenCalledTimes(1);
  });

  it('keeps unsettled rows out of paid and refunded filters and distinguishes unreported amounts from zero', async () => {
    pending.fetchBillingPurchases.mockResolvedValueOnce([
      { id: 'processing', offer_id: 'In progress', status: 'pending' },
      { id: 'failed', offer_id: 'Failed pack', status: 'failed', amount_cents: '' },
      { id: 'waiting', offer_id: 'Pending refund', status: 'refund_pending', amount_cents: 'N/A' },
      { id: 'free', offer_id: 'Zero cost', status: 'completed', amount_cents: 0, currency: 'usd' },
      {
        id: 'paid',
        offer_id: 'Voice pack',
        status: 'paid',
        amountCents: '1199',
        currency: 'usd',
        receipt_url: '/receipt/voice',
      },
      {
        id: 'refunded',
        offer_id: 'Returned pack',
        status: 'refunded',
        amount_cents: 1200,
        currency: 'usd',
      },
    ]);
    render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await screen.findByText('Voice pack');
    expect(screen.getAllByText('Amount unavailable')).toHaveLength(3);
    expect(screen.getAllByText('$0.00')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Receipt for Voice pack' }).getAttribute('href')).toBe(
      '/receipt/voice',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Paid' }));
    expect(screen.getByText('Zero cost')).toBeTruthy();
    expect(screen.getByText('$11.99')).toBeTruthy();
    expect(screen.queryByText('Returned pack')).toBeNull();
    expect(screen.queryByText('Amount unavailable')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Refunded' }));
    expect(screen.getByText('Returned pack')).toBeTruthy();
    expect(screen.queryByText('Voice pack')).toBeNull();
    expect(screen.queryByText('Pending refund')).toBeNull();
    expect(pending.fetchBillingPurchases).toHaveBeenCalledTimes(1);
  });

  it('replaces purchase history when the billing account changes', async () => {
    pending.fetchBillingPurchases
      .mockResolvedValueOnce([{ id: 'purchase-a', offer_id: 'offer-a', status: 'completed' }])
      .mockResolvedValueOnce([{ id: 'purchase-b', offer_id: 'offer-b', status: 'completed' }]);
    const view = render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    expect(await screen.findByText('offer-a')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Refunded' }));
    expect(screen.getByText('No refunded purchases.')).toBeTruthy();

    view.rerender(
      <EntitlementsProvider profile={{ id: 'u2' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    expect(screen.queryByText('offer-a')).toBeNull();
    expect(await screen.findByText('offer-b')).toBeTruthy();
    expect(pending.fetchBillingPurchases).toHaveBeenCalledTimes(2);
  });

  it('drops the usage ledger when the next account has none to show', async () => {
    pending.fetchBillingUsage.mockReset().mockResolvedValueOnce({
      meters: {},
      ledger: [
        { id: 'l1', reason: 'u1-ledger-row', delta: -1, created_at: '2026-01-01T00:00:00Z' },
      ],
    } as never);
    pending.fetchBillingUsage.mockResolvedValue(null);
    const loaded = async (profileId: string) => {
      await act(async () => {
        for (const resolve of pending.me.splice(0)) resolve({ ...ME, profile_id: profileId });
        for (const resolve of pending.catalog.splice(0)) resolve(CATALOG);
      });
    };
    const view = render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await loaded('u1');
    expect(await screen.findByText('u1-ledger-row')).toBeTruthy();

    view.rerender(
      <EntitlementsProvider profile={{ id: 'u2' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await loaded('u2');
    await waitFor(() => expect(pending.fetchBillingUsage).toHaveBeenCalledTimes(2));
    expect(pending.fetchBillingUsage.mock.calls[0]?.[2]?.aborted).toBe(true);
    await act(async () => {});
    expect(screen.queryByText('u1-ledger-row')).toBeNull();
  });

  it('ignores an earlier account purchase response after a switch', async () => {
    let finishFirst!: (rows: Array<Record<string, unknown>>) => void;
    pending.fetchBillingPurchases
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishFirst = resolve;
          }),
      )
      .mockResolvedValueOnce([{ id: 'purchase-b', offer_id: 'offer-b', status: 'completed' }]);
    const view = render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    expect(pending.fetchBillingPurchases).toHaveBeenCalledTimes(1);

    view.rerender(
      <EntitlementsProvider profile={{ id: 'u2' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    expect(await screen.findByText('offer-b')).toBeTruthy();
    const previousRequest = pending.fetchBillingPurchases.mock.calls[0]?.[0];
    expect(previousRequest?.aborted).toBe(true);
    await act(async () => finishFirst([{ id: 'purchase-a', offer_id: 'offer-a' }]));
    expect(screen.queryByText('offer-a')).toBeNull();
    expect(screen.getByText('offer-b')).toBeTruthy();
  });

  it('hides add-on removal when billing could not be read', async () => {
    function Reload() {
      const { refresh } = useEntitlementsContext();
      return (
        <button tabIndex={0} type="button" onClick={() => void refresh()}>
          Reload billing
        </button>
      );
    }
    render(
      <EntitlementsProvider
        profile={{ id: 'u1', plan_id: 'pro', subscription_status: 'active' }}
        isAnonymous={false}
      >
        <BillingUsagePage />
        <Reload />
      </EntitlementsProvider>,
    );

    pending.me[0]?.({
      ...ME,
      addons: [
        {
          id: 'addon-1',
          profile_id: 'u1',
          offer_id: 'extra-seats',
          quantity: 1,
          status: 'active',
        },
      ],
    });
    pending.catalog[0]?.(CATALOG);
    pending.catalog[1]?.(CATALOG);

    expect(await screen.findByRole('button', { name: 'Remove' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reload billing' }));
    await waitFor(() => expect(pending.me).toHaveLength(2));
    pending.me[1]?.(null);
    pending.catalog[pending.catalog.length - 1]?.(CATALOG);

    expect(await screen.findByText(/load your billing details/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    expect(pending.removeBillingAddon).not.toHaveBeenCalled();
  });

  it.each([
    ['failed', { ok: false, error: 'Old account failure' }],
    ['successful', { ok: true }],
  ])('does not carry a pending %s add-on removal into another account', async (_name, result) => {
    let finishRemoval!: (result: { ok: boolean; error?: string }) => void;
    pending.removeBillingAddon.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRemoval = resolve;
        }),
    );
    const accountMe = {
      ...ME,
      addons: [
        { id: 'addon-1', profile_id: 'u1', offer_id: 'extra-seats', quantity: 1, status: 'active' },
      ],
    };
    const view = render(
      <EntitlementsProvider profile={{ id: 'u1' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await act(async () => {
      pending.me[0]?.(accountMe);
      pending.catalog[0]?.(CATALOG);
    });
    const firstRemove = await screen.findByRole('button', { name: 'Remove' });
    fireEvent.click(firstRemove);
    expect(pending.removeBillingAddon).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove add-on' }));
    expect((firstRemove as HTMLButtonElement).disabled).toBe(true);

    view.rerender(
      <EntitlementsProvider profile={{ id: 'u2' }} isAnonymous={false}>
        <BillingUsagePage />
      </EntitlementsProvider>,
    );
    await waitFor(() => expect(pending.me).toHaveLength(2));
    await act(async () => {
      pending.me[1]?.({
        ...accountMe,
        profile_id: 'u2',
        addons: [{ ...accountMe.addons[0]!, profile_id: 'u2' }],
      });
      pending.catalog[pending.catalog.length - 1]?.(CATALOG);
    });
    const nextRemove = await screen.findByRole('button', { name: 'Remove' });
    expect((nextRemove as HTMLButtonElement).disabled).toBe(false);

    await act(async () => finishRemoval(result));
    expect(screen.queryByText('Old account failure')).toBeNull();
    expect((nextRemove as HTMLButtonElement).disabled).toBe(false);
    expect(pending.me).toHaveLength(2);
  });

  it('shows the host’s own allowances once, and keeps the ledger', async () => {
    render(
      <EntitlementsProvider
        profile={{ id: 'u1', plan_id: 'pro', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <BillingUsagePage usageSummary={<p>Host allowances</p>} />
      </EntitlementsProvider>,
    );

    pending.me[0]?.(ME);
    pending.catalog[0]?.(CATALOG);
    pending.catalog[1]?.(CATALOG);

    expect(await screen.findByTestId('usage-ledger-explorer')).toBeTruthy();
    expect(screen.getByText('Host allowances')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Usage' })).toBeNull();
    expect(screen.queryByTestId('usage-standing-limits')).toBeNull();
  });

  it('hides job meters and apply packs when a host filters for Learn', async () => {
    render(
      <EntitlementsProvider
        profile={{ id: 'u1', plan_id: 'pro', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <BillingUsagePage
          includeMeter={(key) => key === 'ai_requests'}
          includePackOffer={() => false}
          packsSectionTitle="Add-ons & packs"
        />
      </EntitlementsProvider>,
    );

    pending.me[0]?.(ME);
    pending.catalog[0]?.(CATALOG);
    pending.catalog[1]?.(CATALOG);

    expect(await screen.findByText('AI Requests')).toBeTruthy();
    expect(screen.queryByText('Job Applies')).toBeNull();
    await waitFor(() =>
      expect(pending.fetchBillingUsage).toHaveBeenLastCalledWith(
        'ai_requests',
        undefined,
        expect.any(AbortSignal),
      ),
    );
    expect(screen.queryByText('Resume Exports')).toBeNull();
    expect(screen.queryByText('Buy more applies')).toBeNull();
    expect(screen.queryByText('Add-ons & packs')).toBeNull();
    expect(screen.queryByText('50 Apply Credits')).toBeNull();
  });
});
