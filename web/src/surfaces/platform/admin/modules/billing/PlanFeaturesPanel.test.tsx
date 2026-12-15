/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { PlanFeaturesPanel } from './PlanFeaturesPanel';
import {
  featureTier,
  fetchPlanFeatures,
  updatePlanFeature,
  type PlanFeaturesSnapshot,
} from './planFeaturesApi';

vi.mock('@admin/shell/forms/adminFormUi', async () => {
  const actual = await vi.importActual<typeof import('@admin/shell/forms/adminFormUi')>(
    '@admin/shell/forms/adminFormUi',
  );
  return { ...actual, useUnsavedChangesWarning: vi.fn() };
});

// The real Popover backs the panel's eye buttons; only the dialog is stubbed.
vi.mock('@admin/shell/overlays', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@admin/shell/overlays')>()),
  Dialog: ({
    open,
    title,
    children,
    footer,
  }: {
    open: boolean;
    title: string;
    children?: React.ReactNode;
    footer?: React.ReactNode;
  }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
        {footer}
      </div>
    ) : null,
}));

const permission = vi.hoisted(() => ({ canManage: true }));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: () => permission.canManage,
}));

vi.mock('./planFeaturesApi', async () => {
  const actual = await vi.importActual<typeof import('./planFeaturesApi')>('./planFeaturesApi');
  return { ...actual, fetchPlanFeatures: vi.fn(), updatePlanFeature: vi.fn() };
});

const SNAPSHOT: PlanFeaturesSnapshot = {
  plans: [
    { id: 'free', name: 'Free', active: true },
    { id: 'pro', name: 'Pro', active: true },
    { id: 'starter', name: 'Starter', active: true },
  ],
  offers: [{ id: 'boards-pack', title: 'Boards pack', kind: 'addon_recurring', active: true }],
  modules: [
    { id: 'library', label: 'Problem library' },
    { id: 'practice', label: 'Dojo & arcade' },
    { id: 'saved', label: 'Saved learning' },
  ],
  features: [
    {
      key: 'dojo',
      service_id: 'learn',
      display_name: 'Dojo',
      description: '',
      active: true,
      module: 'practice',
      surface: 'Problem dojos and recall dojos.',
      enforcement: 'app',
      off_means: 'closed',
      meters: [],
      plans: { free: true, pro: true, starter: true },
      offers: {},
    },
    {
      key: 'extra_solutions',
      service_id: 'content',
      display_name: 'Extra solutions',
      description: '',
      active: true,
      module: 'library',
      surface: 'Solutions in every language.',
      enforcement: 'api+app',
      off_means: 'closed',
      meters: [],
      plans: { pro: true },
      offers: {},
    },
    {
      key: 'personalization',
      service_id: 'learn',
      display_name: 'Personalization',
      description: '',
      active: true,
      module: 'saved',
      surface: 'Saved learning.',
      enforcement: 'api+app',
      off_means: 'open',
      active_locked: 'This row is the free-learning policy switch.',
      meters: ['certificate_claims'],
      plans: { pro: true },
      offers: {},
    },
    {
      key: 'learn',
      service_id: 'learn',
      display_name: 'Learn',
      description: '',
      active: true,
      module: 'library',
      surface: 'The product.',
      enforcement: 'none',
      core: true,
      active_locked: 'Learn is the product.',
      meters: [],
      plans: { free: true, pro: true, starter: true },
      offers: {},
    },
  ],
};

function renderPanel() {
  return render(
    <ToastProvider>
      <PlanFeaturesPanel />
    </ToastProvider>,
  );
}

function row(name: string) {
  return screen.getByRole('listitem', { name: `${name} feature` });
}

describe('PlanFeaturesPanel', () => {
  beforeEach(() => {
    permission.canManage = true;
    vi.mocked(fetchPlanFeatures).mockResolvedValue({ ok: true, status: 200, data: SNAPSHOT });
    vi.mocked(updatePlanFeature).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, key: 'dojo' },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('groups features by product area with their plan, enforcement and surface', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Dojo feature' });
    expect(screen.getByRole('heading', { name: 'Dojo & arcade' })).toBeTruthy();
    const dojo = row('Dojo');
    expect(within(dojo).getByText('App only')).toBeTruthy();
    expect(within(dojo).getByText('Free', { selector: 'span' })).toBeTruthy();
    expect(within(row('Extra solutions')).getByText('Paid only')).toBeTruthy();
    expect(within(row('Personalization')).getByText(/certificate claims/)).toBeTruthy();
    expect(
      (within(dojo).getByRole('switch', { name: 'Dojo on Starter (legacy)' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('moves a feature to paid plans with a required reason, sending only what changed', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Dojo feature' });
    const dojo = row('Dojo');
    fireEvent.click(within(dojo).getByRole('switch', { name: 'Dojo on Free' }));
    expect(within(dojo).getByText('Paid only')).toBeTruthy();
    fireEvent.click(within(dojo).getByRole('button', { name: 'Save Dojo' }));

    const dialog = await screen.findByRole('dialog', { name: 'Update Dojo?' });
    expect(within(dialog).getByText(/Free no longer includes Dojo/)).toBeTruthy();
    expect(within(dialog).getByText(/Enforced by the learner app only/)).toBeTruthy();
    const confirm = within(dialog).getByRole('button', { name: 'Save feature' });
    expect((confirm as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'Dojo becomes a Pro perk' },
    });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(updatePlanFeature).toHaveBeenCalledWith('dojo', {
        plans: { free: false },
        reason: 'Dojo becomes a Pro perk',
      }),
    );
    await waitFor(() => expect(fetchPlanFeatures).toHaveBeenCalledTimes(2));
  });

  it('refuses a draft where a paid plan would lose a feature Free keeps', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Dojo feature' });
    const dojo = row('Dojo');
    fireEvent.click(within(dojo).getByRole('switch', { name: 'Dojo on Pro' }));
    expect(within(dojo).getByRole('alert').textContent).toMatch(/Pro must too/);
    expect(
      (within(dojo).getByRole('button', { name: 'Save Dojo' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('locks policy switches and keeps core access on Free', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Learn feature' });
    expect(
      (
        within(row('Personalization')).getByRole('switch', {
          name: 'Personalization switched on',
        }) as HTMLInputElement
      ).disabled,
    ).toBe(true);
    expect(
      (within(row('Learn')).getByRole('switch', { name: 'Learn on Free' }) as HTMLInputElement)
        .disabled,
    ).toBe(true);
  });

  it('sells a feature through an add-on offer', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Dojo feature' });
    const extra = row('Extra solutions');
    fireEvent.change(within(extra).getByLabelText('Add-on offer for Extra solutions'), {
      target: { value: 'boards-pack' },
    });
    fireEvent.click(within(extra).getByRole('button', { name: 'Add' }));
    expect(
      (
        within(extra).getByRole('switch', {
          name: 'Extra solutions on + Boards pack',
        }) as HTMLInputElement
      ).checked,
    ).toBe(true);
    fireEvent.click(within(extra).getByRole('button', { name: 'Save Extra solutions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Update Extra solutions?' });
    expect(within(dialog).getByText(/Boards pack add-on now grants Extra solutions/)).toBeTruthy();
  });

  it('filters by tier and search', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Dojo feature' });
    fireEvent.click(screen.getByRole('button', { name: /Paid only/ }));
    expect(screen.queryByRole('listitem', { name: 'Dojo feature' })).toBeNull();
    expect(screen.getByRole('listitem', { name: 'Extra solutions feature' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    fireEvent.change(screen.getByLabelText('Search features'), { target: { value: 'recall' } });
    expect(screen.getByRole('listitem', { name: 'Dojo feature' })).toBeTruthy();
    expect(screen.queryByRole('listitem', { name: 'Learn feature' })).toBeNull();
  });

  it('keeps only the cells this operator changed across a reload', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Extra solutions feature' });
    fireEvent.click(
      within(row('Extra solutions')).getByRole('switch', { name: 'Extra solutions on Free' }),
    );
    fireEvent.click(
      within(row('Extra solutions')).getByRole('switch', {
        name: 'Extra solutions on Starter (legacy)',
      }),
    );
    // Another operator sells it through the add-on meanwhile.
    vi.mocked(fetchPlanFeatures).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        ...SNAPSHOT,
        features: SNAPSHOT.features.map((f) =>
          f.key === 'extra_solutions' ? { ...f, offers: { 'boards-pack': true } } : f,
        ),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Pro features' }));
    await waitFor(() =>
      expect(
        (
          within(row('Extra solutions')).getByRole('switch', {
            name: 'Extra solutions on + Boards pack',
          }) as HTMLInputElement
        ).checked,
      ).toBe(true),
    );
    fireEvent.click(
      within(row('Extra solutions')).getByRole('button', { name: 'Save Extra solutions' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Update Extra solutions?' });
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'Extra solutions free' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save feature' }));
    await waitFor(() =>
      expect(updatePlanFeature).toHaveBeenCalledWith('extra_solutions', {
        plans: { free: true, starter: true },
        reason: 'Extra solutions free',
      }),
    );
  });

  it('keeps a drafted row in view when the draft moves it out of the filter', async () => {
    renderPanel();
    await screen.findByRole('listitem', { name: 'Dojo feature' });
    fireEvent.click(screen.getByRole('button', { name: /Paid only/ }));
    fireEvent.click(
      within(row('Extra solutions')).getByRole('switch', { name: 'Extra solutions on Free' }),
    );
    expect(
      within(row('Extra solutions')).getByRole('button', { name: 'Save Extra solutions' }),
    ).toBeTruthy();
  });

  it('is read-only without Billing Catalog manage', async () => {
    permission.canManage = false;
    renderPanel();
    await screen.findByRole('listitem', { name: 'Dojo feature' });
    const dojo = row('Dojo');
    expect(
      (within(dojo).getByRole('switch', { name: 'Dojo on Free' }) as HTMLInputElement).disabled,
    ).toBe(true);
    expect(within(dojo).queryByRole('button', { name: 'Save Dojo' })).toBeNull();
  });

  it('shows the load error with a retry', async () => {
    vi.mocked(fetchPlanFeatures).mockResolvedValue({
      ok: false,
      status: 503,
      error: 'catalog failed',
    });
    renderPanel();
    expect(await screen.findByText('catalog failed')).toBeTruthy();
  });
});

describe('featureTier', () => {
  it('reads Free, paid-only, no plan and off', () => {
    expect(featureTier(true, { free: true, pro: true })).toBe('free');
    expect(featureTier(true, { pro: true })).toBe('pro');
    expect(featureTier(true, {})).toBe('none');
    expect(featureTier(false, { free: true })).toBe('off');
  });
});
