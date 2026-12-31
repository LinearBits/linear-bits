/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { revokeComp } from '@admin/modules/comps/compsApi';
import { GROWTH_TABS, GrowthWorkbench } from './GrowthWorkbench';
import { utcDayLabel } from './growthUi';
import {
  archivePromoCode,
  createPromoCode,
  getReferralOverview,
  getPromoOverview,
  getReferralSettings,
  listPromoCodes,
  listPromoRedemptions,
  listReferralClaims,
  restorePromoCode,
  updateReferralSettings,
  type PromoCode,
  type ReferralClaim,
  type ReferralOverview,
  type ReferralProgramSettings,
} from './growthApi';

vi.mock('./growthApi', async () => {
  const actual = await vi.importActual<typeof import('./growthApi')>('./growthApi');
  return {
    ...actual,
    listPromoCodes: vi.fn(),
    createPromoCode: vi.fn(),
    updatePromoCode: vi.fn(),
    archivePromoCode: vi.fn(),
    restorePromoCode: vi.fn(),
    listPromoRedemptions: vi.fn(),
    fetchPromoRedemptionExport: vi.fn(),
    getReferralOverview: vi.fn(),
    getPromoOverview: vi.fn(),
    listReferralClaims: vi.fn(),
    fetchReferralClaimExport: vi.fn(),
    getReferralSettings: vi.fn(),
    updateReferralSettings: vi.fn(),
    disableReferralCode: vi.fn(),
    enableReferralCode: vi.fn(),
  };
});

vi.mock('@admin/modules/comps/compsApi', async () => {
  const actual = await vi.importActual<typeof import('@admin/modules/comps/compsApi')>(
    '@admin/modules/comps/compsApi',
  );
  return { ...actual, revokeComp: vi.fn() };
});

vi.mock('@admin/modules/billing/usePlanOptions', () => ({
  usePlanOptions: () => ({
    planIds: ['free', 'starter', 'pro'],
    assignablePlanIds: ['free', 'starter', 'pro'],
    loading: false,
  }),
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({
    profile: {
      id: 'owner-1',
      email: 'admin@linearbits.com',
      admin_role: 'owner',
      admin_modules: {},
    },
    isAdmin: true,
  }),
}));

vi.mock('@linearbits/shared/api/config', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/config')>(
    '@linearbits/shared/api/config',
  )),
  publicAppUrl: () => 'https://app.example.test',
}));

vi.mock('@admin/lib/csv', () => ({ downloadCsv: vi.fn() }));
vi.mock('@admin/lib/exportAudit', () => ({ recordConsoleExport: vi.fn(async () => undefined) }));

const stats = {
  started: 1,
  trialing: 3,
  converted: 6,
  canceled: 2,
  expired: 1,
  redeemed: 11,
  conversion_rate: 0.75,
};

const freeMonth: PromoCode = {
  id: 'p1',
  code: 'FREEMONTH',
  description: 'Your first month is on us',
  trial_days: 30,
  plan_ids: ['pro'],
  intervals: ['month', 'year'],
  new_customers_only: true,
  max_redemptions: 100,
  per_customer_limit: 1,
  starts_at: null,
  expires_at: null,
  active: true,
  campaign: 'newsletter',
  created_at: '2026-10-01T00:00:00Z',
  updated_at: '2026-10-01T00:00:00Z',
  archived_at: null,
  created_by_email: 'owner@linearbits.com',
  status: 'live',
  stats,
  share_path: '/pricing?promo=FREEMONTH',
};

const expired: PromoCode = {
  ...freeMonth,
  id: 'p2',
  code: 'SUMMER',
  trial_days: 14,
  status: 'expired',
  stats: { ...stats, converted: 2, canceled: 2, redeemed: 4, conversion_rate: 0.5 },
};

const overview: ReferralOverview = {
  funnel: { visits: 10, claims: 4, activated: 2, converted: 1 },
  series: [
    { date: '2026-10-27', visits: 4, claims: 1, rewards: 0 },
    { date: '2026-10-28', visits: 6, claims: 3, rewards: 2 },
  ],
  totals: {
    codes: 40,
    active_referrers: 5,
    weeks_granted_referee: 4,
    weeks_granted_referrer: 2,
    milestones_awarded: 1,
  },
  top_referrers: [
    {
      profile_id: 'r1',
      email: 'grace@example.com',
      display_name: 'Grace',
      code: 'GRACE123',
      code_disabled: false,
      visits: 10,
      invited: 4,
      rewarded: 2,
      converted: 1,
      last_claim_at: '2026-10-28T00:00:00Z',
    },
  ],
};

const claim: ReferralClaim = {
  id: 'c1',
  code: 'GRACE123',
  claimant_profile_id: 'u1',
  claimant_email: 'ada@example.com',
  referrer_profile_id: 'r1',
  referrer_email: 'grace@example.com',
  claimed_at: '2026-10-20T00:00:00Z',
  granted_until: '2099-10-27T00:00:00Z',
  rewarded_at: null,
  revoked_at: null,
  status: 'pending',
  flags: ['same_domain'],
};

const settings: ReferralProgramSettings = {
  enabled: true,
  referee_reward: 'week',
  referrer_reward: 'week',
  reward_cap: 10,
  reward_window_days: 90,
  milestones: [
    { referrals: 3, reward: 'two_week' },
    { referrals: 10, reward: 'month' },
  ],
  share_message: 'A free week of Pro on LinearBits.',
  updated_at: '2026-10-01T00:00:00Z',
  updated_by_email: 'owner@linearbits.com',
};

const missing = { ok: false as const, status: 404, error: 'Request failed (404)' };

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function renderWorkbench(path = '/growth') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AdminDetailHost resetKey="t">
          <GrowthWorkbench />
          <LocationProbe />
        </AdminDetailHost>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const search = () => screen.getByTestId('location').textContent ?? '';

describe('GrowthWorkbench', () => {
  beforeEach(() => {
    vi.mocked(listPromoCodes).mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [freeMonth, expired], total: 2 },
    });
    vi.mocked(listPromoRedemptions).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        items: [
          {
            id: 'red-1',
            profile_id: 'u9',
            email: 'lin@example.com',
            plan_id: 'pro',
            interval: 'month',
            trial_days: 30,
            status: 'trialing',
            started_at: '2026-10-20T00:00:00Z',
            trial_started_at: '2026-10-20T00:00:00Z',
            converted_at: null,
            canceled_at: null,
            checkout_session_id: 'cs_1',
          },
        ],
        total: 1,
      },
    });
    vi.mocked(getReferralOverview).mockResolvedValue({ ok: true, status: 200, data: overview });
    // An older server without the windowed promo route: the overview falls
    // back to the code list's all-time sums.
    vi.mocked(getPromoOverview).mockResolvedValue(missing);
    vi.mocked(listReferralClaims).mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [claim], total: 1 },
    });
    vi.mocked(getReferralSettings).mockResolvedValue({ ok: true, status: 200, data: settings });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('shows the growth overview without asking for retired account scores', async () => {
    renderWorkbench();

    await screen.findByText('8 paid of 12 ended trials');
    expect(screen.queryByRole('region', { name: 'At-risk Pro accounts' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Free accounts ready to upgrade' })).toBeNull();
  });

  it('gives every tab an info popover and keeps the tab in the URL', async () => {
    expect(GROWTH_TABS.every((tab) => (tab.info?.points?.length ?? 0) > 0)).toBe(true);
    renderWorkbench();
    expect(screen.getByRole('tab', { name: 'Overview' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('button', { name: 'About the Overview tab' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Promo codes' }));
    expect(search()).toContain('tab=promo');
    expect(screen.getByRole('button', { name: 'About the Promo codes tab' })).toBeTruthy();
    for (const label of ['Referrals', 'Referrers', 'Program settings']) {
      fireEvent.click(screen.getByRole('tab', { name: label }));
      expect(screen.getByRole('button', { name: `About the ${label} tab` })).toBeTruthy();
    }
  });

  it('sums promo codes and draws the referral funnel on the overview', async () => {
    renderWorkbench();
    // 8 paid of 12 ended trials across both codes.
    expect(await screen.findByText('8 paid of 12 ended trials')).toBeTruthy();
    expect(screen.getByText('2 checkouts open · 2 abandoned')).toBeTruthy();
    const funnel = await screen.findByTestId('referral-funnel');
    expect(funnel.getAttribute('aria-label')).toContain('Joined 4 (40% of visits)');
    expect(funnel.getAttribute('aria-label')).toContain('Now paying 1 (50% of activated)');

    fireEvent.click(screen.getByRole('button', { name: '7 days' }));
    await waitFor(() => expect(getReferralOverview).toHaveBeenLastCalledWith(7));
    expect(search()).toContain('days=7');
  });

  it('follows the period switch for promo trials when the server has the overview route', async () => {
    vi.mocked(getPromoOverview).mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        days: 30,
        stats: {
          started: 1,
          trialing: 3,
          converted: 2,
          canceled: 1,
          expired: 0,
          redeemed: 6,
          conversion_rate: 2 / 3,
        },
        series: [
          { date: '2026-10-28', started: 2, trialing: 1, converted: 0, canceled: 0 },
          { date: '2026-10-29', started: 1, trialing: 2, converted: 2, canceled: 1 },
        ],
      },
    });
    renderWorkbench();
    expect(await screen.findByText('2 paid of 3 ended trials')).toBeTruthy();
    expect(screen.getByText(/Numbers cover the last 30 days/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '90 days' }));
    await waitFor(() => expect(getPromoOverview).toHaveBeenLastCalledWith(90));
  });

  it('says the API is not installed instead of failing when every route 404s', async () => {
    vi.mocked(listPromoCodes).mockResolvedValue(missing);
    vi.mocked(getReferralOverview).mockResolvedValue(missing);
    renderWorkbench();
    expect(await screen.findByText('Growth API: not installed on this server yet')).toBeTruthy();
  });

  it('shows the promo tab as not installed when its route is missing', async () => {
    vi.mocked(listPromoCodes).mockResolvedValue(missing);
    renderWorkbench('/growth?tab=promo');
    expect(await screen.findByText('Promo codes: not installed on this server yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /New promo code/ })).toBeNull();
  });

  it('validates a new promo code and submits the payload', async () => {
    const created = { ...freeMonth, id: 'p3', code: 'SPRING26', trial_days: 14 };
    vi.mocked(createPromoCode).mockResolvedValue({ ok: true, status: 201, data: created });
    renderWorkbench('/growth?tab=promo');
    await screen.findByText('FREEMONTH');

    fireEvent.click(screen.getByRole('button', { name: /New promo code/ }));
    const sheet = await screen.findByRole('dialog', { name: 'New promo code' });
    const code = within(sheet).getByRole('textbox', { name: 'Code (optional)' });
    fireEvent.change(code, { target: { value: 'ab' } });
    expect(within(sheet).getByText(/3–32 characters/)).toBeTruthy();
    fireEvent.change(code, { target: { value: 'spring26' } });
    expect((code as HTMLInputElement).value).toBe('SPRING26');

    const days = within(sheet).getByRole('spinbutton', { name: 'Trial days' });
    fireEvent.change(days, { target: { value: '' } });
    fireEvent.click(within(sheet).getByRole('button', { name: /Create code/ }));
    expect(await within(sheet).findByText('A whole number of days from 1 to 365.')).toBeTruthy();
    expect(createPromoCode).not.toHaveBeenCalled();

    fireEvent.change(days, { target: { value: '21' } });
    expect(
      within(sheet)
        .getByRole('button', { name: /Custom/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(sheet).getByRole('button', { name: /Two weeks free/ }));
    expect((days as HTMLInputElement).value).toBe('14');
    expect(within(sheet).getByTestId('promo-preview').textContent).toContain(
      'pay nothing for 14 days; then Pro monthly or yearly renews',
    );

    vi.mocked(listPromoCodes).mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [created, freeMonth, expired], total: 3 },
    });
    fireEvent.click(within(sheet).getByRole('button', { name: /Create code/ }));
    await waitFor(() => expect(createPromoCode).toHaveBeenCalledTimes(1));
    expect(createPromoCode).toHaveBeenCalledWith(
      {
        code: 'SPRING26',
        description: '',
        trial_days: 14,
        plan_ids: ['pro'],
        intervals: ['month', 'year'],
        new_customers_only: true,
        max_redemptions: null,
        per_customer_limit: 1,
        starts_at: null,
        expires_at: null,
        active: true,
        campaign: null,
      },
      expect.any(String),
    );
    // The new code opens in the details sidebar once the list reloads.
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { level: 2 }).textContent).toContain('SPRING26');
    expect(search()).toContain('open=p3');
  });

  it('asks before Cancel discards a changed promo draft', async () => {
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    try {
      renderWorkbench('/growth?tab=promo');
      await screen.findByText('FREEMONTH');
      fireEvent.click(screen.getByRole('button', { name: /New promo code/ }));
      let sheet = await screen.findByRole('dialog', { name: 'New promo code' });

      fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
      expect(confirm).not.toHaveBeenCalled();
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'New promo code' })).toBeNull(),
      );

      fireEvent.click(screen.getByRole('button', { name: /New promo code/ }));
      sheet = await screen.findByRole('dialog', { name: 'New promo code' });
      fireEvent.change(within(sheet).getByRole('textbox', { name: 'Code (optional)' }), {
        target: { value: 'SPRING26' },
      });
      fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
      expect(confirm).toHaveBeenCalledWith('Discard this promo code?');
      expect(screen.getByRole('dialog', { name: 'New promo code' })).toBeTruthy();

      confirm.mockReturnValue(true);
      fireEvent.click(within(sheet).getByRole('button', { name: 'Cancel' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'New promo code' })).toBeNull(),
      );
      expect(createPromoCode).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('opens a promo code in the details sidebar and loads its redemptions', async () => {
    renderWorkbench('/growth?tab=promo');
    fireEvent.click(await screen.findByText('FREEMONTH'));
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { level: 2 }).textContent).toContain('FREEMONTH');
    expect(await within(sidebar).findByText('lin@example.com')).toBeTruthy();
    expect(listPromoRedemptions).toHaveBeenCalledWith('p1', { start: 0, end: 25 });
    expect(within(sidebar).getByRole('button', { name: /Copy share link/ })).toBeTruthy();
    expect(within(sidebar).getByRole('button', { name: /Archive/ })).toBeTruthy();
    expect(search()).toContain('open=p1');

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(search()).not.toContain('open='));
  });

  it('drops a code archived under Live from the list and closes its sidebar', async () => {
    vi.mocked(listPromoCodes).mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [freeMonth], total: 1 },
    });
    vi.mocked(archivePromoCode).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...freeMonth, status: 'archived', archived_at: '2026-10-30T00:00:00Z' },
    });
    renderWorkbench('/growth?tab=promo&status=live&open=p1');
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    fireEvent.click(within(sidebar).getByRole('button', { name: /Archive/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Archive FREEMONTH?' });
    // The copy says where an archived code goes: All codes still lists it.
    expect(dialog.textContent).toContain('It stays under All codes and Archived');
    expect(dialog.textContent).not.toContain('leaves the default list');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive code' }));

    await waitFor(() =>
      expect(screen.queryByRole('table', { name: 'Promo codes' })?.textContent ?? '').not.toContain(
        'FREEMONTH',
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('admin-detail-sidebar')).toBeNull());
    await waitFor(() => expect(search()).not.toContain('open='));
  });

  it('keeps a code archived under All codes, now marked Archived', async () => {
    vi.mocked(archivePromoCode).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...freeMonth, status: 'archived', archived_at: '2026-10-30T00:00:00Z' },
    });
    renderWorkbench('/growth?tab=promo&open=p1');
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    fireEvent.click(within(sidebar).getByRole('button', { name: /Archive/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Archive FREEMONTH?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive code' }));
    const table = screen.getByRole('table', { name: 'Promo codes' });
    const row = (await within(table).findByText('FREEMONTH')).closest('tr')!;
    await waitFor(() => expect(within(row).getByText('Archived')).toBeTruthy());
    expect(await within(sidebar).findByRole('button', { name: /Restore/ })).toBeTruthy();
  });

  it('drops a code restored under Archived from the list', async () => {
    const archived = {
      ...freeMonth,
      status: 'archived' as const,
      archived_at: '2026-10-30T00:00:00Z',
    };
    vi.mocked(listPromoCodes).mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [archived], total: 1 },
    });
    vi.mocked(restorePromoCode).mockResolvedValue({ ok: true, status: 200, data: freeMonth });
    renderWorkbench('/growth?tab=promo&status=archived&open=p1');
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    fireEvent.click(within(sidebar).getByRole('button', { name: /Restore/ }));
    await waitFor(() => expect(restorePromoCode).toHaveBeenCalledWith('p1'));
    await waitFor(() =>
      expect(screen.queryByRole('table', { name: 'Promo codes' })?.textContent ?? '').not.toContain(
        'FREEMONTH',
      ),
    );
    await waitFor(() => expect(screen.queryByTestId('admin-detail-sidebar')).toBeNull());
  });

  it('sends one restore while the first is in flight', async () => {
    const archived = {
      ...freeMonth,
      status: 'archived' as const,
      archived_at: '2026-10-30T00:00:00Z',
    };
    vi.mocked(listPromoCodes).mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [archived], total: 1 },
    });
    let finish: (value: Awaited<ReturnType<typeof restorePromoCode>>) => void = () => undefined;
    vi.mocked(restorePromoCode).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderWorkbench('/growth?tab=promo&status=archived&open=p1');
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    const button = within(sidebar).getByRole('button', { name: /Restore/ });
    fireEvent.click(button);
    fireEvent.click(button);
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(restorePromoCode).toHaveBeenCalledTimes(1);
    await act(async () => finish({ ok: true, status: 200, data: freeMonth }));
    expect(restorePromoCode).toHaveBeenCalledTimes(1);
  });

  it('keeps a second restore busy when the first finishes before it', async () => {
    const archive = (code: PromoCode): PromoCode => ({
      ...code,
      status: 'archived',
      archived_at: '2026-10-30T00:00:00Z',
    });
    vi.mocked(listPromoCodes).mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [archive(freeMonth), archive(expired)], total: 2 },
    });
    type RestoreResult = Awaited<ReturnType<typeof restorePromoCode>>;
    const finish: Record<string, (value: RestoreResult) => void> = {};
    vi.mocked(restorePromoCode).mockImplementation(
      (id: string) =>
        new Promise<RestoreResult>((resolve) => {
          finish[id] = resolve;
        }),
    );
    renderWorkbench('/growth?tab=promo&status=archived&open=p1');
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    fireEvent.click(within(sidebar).getByRole('button', { name: /Restore/ }));

    fireEvent.click(within(sidebar).getByRole('button', { name: 'Next record' }));
    await waitFor(() =>
      expect(within(sidebar).getByRole('heading', { level: 2 }).textContent).toContain('SUMMER'),
    );
    const restoreSummer = () =>
      within(screen.getByTestId('admin-detail-sidebar')).getByRole<HTMLButtonElement>('button', {
        name: /Restore/,
      });
    fireEvent.click(restoreSummer());
    expect(restorePromoCode).toHaveBeenCalledWith('p2');
    expect(restoreSummer().disabled).toBe(true);

    await act(async () => finish.p1?.({ ok: true, status: 200, data: freeMonth }));
    expect(restoreSummer().disabled).toBe(true);
    expect(restoreSummer().getAttribute('aria-busy')).toBe('true');

    await act(async () => finish.p2?.({ ok: true, status: 200, data: expired }));
    expect(restorePromoCode).toHaveBeenCalledTimes(2);
  });

  it('reopens the record a link names', async () => {
    renderWorkbench('/growth?tab=promo&open=p2');
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { level: 2 }).textContent).toContain('SUMMER');
  });

  it('revokes a referral claim from its sidebar through the comps route', async () => {
    vi.mocked(revokeComp).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, message: 'Ended free access for ada@example.com', revoked_count: 1 },
    });
    renderWorkbench('/growth?tab=referrals');
    fireEvent.click(await screen.findByText('ada@example.com'));
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('heading', { level: 2 }).textContent).toContain(
      'ada@example.com',
    );
    expect(within(sidebar).getByText(/share a non-webmail email domain/)).toBeTruthy();
    expect(
      within(sidebar)
        .getByRole('link', { name: /grace@example.com/ })
        .getAttribute('href'),
    ).toBe('/admin/users?open=r1');

    fireEvent.click(within(sidebar).getByRole('button', { name: /Revoke/ }));
    const confirm = await screen.findByRole('dialog', { name: /Revoke ada@example.com/ });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Revoke referral' }));
    await waitFor(() => expect(revokeComp).toHaveBeenCalledWith('c1'));
  });

  it('validates program settings before saving them with a reason', async () => {
    vi.mocked(updateReferralSettings).mockResolvedValue({ ok: true, status: 200, data: settings });
    renderWorkbench('/growth?tab=settings');
    const second = await screen.findByRole('spinbutton', { name: 'Milestone 2: friends' });
    fireEvent.change(second, { target: { value: '2' } });
    expect(screen.getByText('Must be more than 3 — milestones climb.')).toBeTruthy();
    fireEvent.change(second, { target: { value: '12' } });

    fireEvent.change(screen.getByRole('textbox', { name: /Share message/ }), {
      target: { value: 'Learn with me.' },
    });
    expect(screen.getByTestId('share-preview').textContent).toContain('Learn with me.');

    fireEvent.click(screen.getByRole('button', { name: 'Save program' }));
    expect(await screen.findByText('Say why — it goes in the audit log.')).toBeTruthy();
    expect(updateReferralSettings).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox', { name: 'Reason for this change' }), {
      target: { value: 'Bigger second milestone' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save program' }));
    await waitFor(() => expect(updateReferralSettings).toHaveBeenCalledTimes(1));
    expect(updateReferralSettings).toHaveBeenCalledWith(
      {
        enabled: true,
        referee_reward: 'week',
        referrer_reward: 'week',
        reward_cap: 10,
        reward_window_days: 90,
        milestones: [
          { referrals: 3, reward: 'two_week' },
          { referrals: 12, reward: 'month' },
        ],
        share_message: 'Learn with me.',
      },
      'Bigger second milestone',
    );
  });

  it('lists top referrers with medals and milestone progress', async () => {
    renderWorkbench('/growth?tab=referrers');
    expect(await screen.findByRole('img', { name: 'First place' })).toBeTruthy();
    expect(await screen.findByRole('progressbar', { name: /3-friend milestone/ })).toBeTruthy();
    fireEvent.click(screen.getByText('Grace'));
    const sidebar = await screen.findByTestId('admin-detail-sidebar');
    expect(within(sidebar).getByRole('button', { name: /Disable code/ })).toBeTruthy();
  });
});

// Series days are UTC; formatting their midnight in the browser's zone labelled
// the chart one day early anywhere west of Greenwich.
describe('utcDayLabel', () => {
  it('reads a UTC series day as that day in every zone', () => {
    const utc = new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    expect(utcDayLabel('2026-10-01')).toBe(utc.format(Date.UTC(2026, 9, 1)));
    expect(utcDayLabel('2026-12-31')).toBe(utc.format(Date.UTC(2026, 11, 31)));
    expect(utcDayLabel('not-a-day')).toBe('not-a-day');
  });
});
