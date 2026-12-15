/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { UsageLimitsPanel } from './UsageLimitsPanel';
import { fetchUsageLimits, updateUsageLimit, type UsageLimitsSnapshot } from './usageLimitsApi';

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

vi.mock('./usageLimitsApi', async () => {
  const actual = await vi.importActual<typeof import('./usageLimitsApi')>('./usageLimitsApi');
  return { ...actual, fetchUsageLimits: vi.fn(), updateUsageLimit: vi.fn() };
});

const SNAPSHOT: UsageLimitsSnapshot = {
  plans: [
    { id: 'free', name: 'Free', active: true },
    { id: 'pro', name: 'Pro', active: true },
  ],
  offers: [{ id: 'runs-boost', title: 'Runs boost', kind: 'addon_recurring', active: true }],
  periods: ['day', 'week', 'month', 'never'],
  limits: [
    {
      key: 'sandbox_runs',
      service_id: 'learn',
      display_name: 'Sandbox runs',
      description: '',
      unit: 'run',
      period: 'day',
      active: true,
      surface: 'Run button',
      enforced: true,
      countable: false,
      plans: { free: { mode: 'limit', limit: 5 }, pro: { mode: 'unlimited' } },
      offers: {},
    },
    {
      key: 'saved_searches',
      service_id: 'jobs',
      display_name: 'Saved searches',
      description: '',
      unit: 'search',
      period: 'never',
      active: true,
      enforced: false,
      countable: true,
      plans: { free: { mode: 'limit', limit: 10 } },
      offers: {},
    },
  ],
};

function renderPanel() {
  return render(
    <ToastProvider>
      <UsageLimitsPanel />
    </ToastProvider>,
  );
}

beforeEach(() => {
  permission.canManage = true;
  vi.mocked(fetchUsageLimits).mockResolvedValue({ ok: true, status: 200, data: SNAPSHOT });
  vi.mocked(updateUsageLimit).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, key: 'sandbox_runs' },
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('UsageLimitsPanel', () => {
  it('groups enforced meters apart from other services and shows each plan cell', async () => {
    renderPanel();
    const runs = await screen.findByRole('listitem', { name: 'Sandbox runs usage limit' });
    expect(within(runs).getByLabelText('Free limit')).toHaveProperty('value', '5');
    expect(within(runs).getByText('5 a day')).toBeTruthy();
    expect(within(runs).getByLabelText('Pro allowance')).toHaveProperty('value', 'unlimited');
    expect(screen.getByText('Enforced in this app')).toBeTruthy();
    expect(screen.getByText('Other services')).toBeTruthy();
    const searches = screen.getByRole('listitem', { name: 'Saved searches usage limit' });
    expect(within(searches).getByText('Not enforced here')).toBeTruthy();
    // A standing count cannot be given a resetting period.
    expect(within(searches).getByLabelText('Saved searches period')).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('saves only what changed, with the period, after confirmation', async () => {
    renderPanel();
    const runs = await screen.findByRole('listitem', { name: 'Sandbox runs usage limit' });
    const save = within(runs).getByRole('button', { name: 'Save' });
    expect(save).toHaveProperty('disabled', true);

    fireEvent.change(within(runs).getByLabelText('Free limit'), { target: { value: '30' } });
    fireEvent.change(within(runs).getByLabelText('Sandbox runs period'), {
      target: { value: 'week' },
    });
    expect(within(runs).getByText('30 a week')).toBeTruthy();
    fireEvent.click(save);

    const dialog = await screen.findByRole('dialog', { name: 'Update Sandbox runs?' });
    expect(within(dialog).getByText('Free: 5 a day → 30 a week')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'weekly experiment' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save limit' }));

    await waitFor(() =>
      expect(updateUsageLimit).toHaveBeenCalledWith('sandbox_runs', {
        period: 'week',
        plans: { free: { mode: 'limit', limit: 30 } },
        reason: 'weekly experiment',
      }),
    );
    await waitFor(() => expect(fetchUsageLimits).toHaveBeenCalledTimes(2));
  });

  it('sells a limit as an add-on offer that stacks on the plan', async () => {
    renderPanel();
    const runs = await screen.findByRole('listitem', { name: 'Sandbox runs usage limit' });
    fireEvent.change(within(runs).getByLabelText('Add-on offer for Sandbox runs'), {
      target: { value: 'runs-boost' },
    });
    fireEvent.click(within(runs).getByRole('button', { name: /Add/ }));
    fireEvent.change(within(runs).getByLabelText('+ Runs boost limit'), {
      target: { value: '20' },
    });
    fireEvent.click(within(runs).getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'sell runs boost add-on' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save limit' }));
    await waitFor(() =>
      expect(updateUsageLimit).toHaveBeenCalledWith('sandbox_runs', {
        offers: { 'runs-boost': { mode: 'limit', limit: 20 } },
        reason: 'sell runs boost add-on',
      }),
    );
  });

  it('refuses an invalid limit or inverted tier and keeps the dialog open on a server error', async () => {
    vi.mocked(updateUsageLimit).mockResolvedValue({
      ok: false,
      status: 400,
      error: 'unknown plan ghost',
    });
    renderPanel();
    const runs = await screen.findByRole('listitem', { name: 'Sandbox runs usage limit' });
    fireEvent.change(within(runs).getByLabelText('Free limit'), { target: { value: '-3' } });
    expect(within(runs).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);

    fireEvent.change(within(runs).getByLabelText('Free limit'), { target: { value: '10' } });
    fireEvent.change(within(runs).getByLabelText('Pro allowance'), { target: { value: 'none' } });
    expect(within(runs).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);

    fireEvent.change(within(runs).getByLabelText('Pro allowance'), {
      target: { value: 'unlimited' },
    });
    fireEvent.change(within(runs).getByLabelText('Free limit'), { target: { value: '7' } });
    fireEvent.click(within(runs).getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Save limit' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'raise free cap' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save limit' }));
    expect(await within(dialog).findByRole('alert')).toHaveProperty(
      'textContent',
      'unknown plan ghost',
    );
  });

  it('drops a cancelled change’s audit reason instead of filing it on the next save', async () => {
    renderPanel();
    const runs = await screen.findByRole('listitem', { name: 'Sandbox runs usage limit' });
    fireEvent.change(within(runs).getByLabelText('Free limit'), { target: { value: '30' } });
    fireEvent.click(within(runs).getByRole('button', { name: 'Save' }));
    let dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'weekly experiment' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(within(runs).getByRole('button', { name: 'Save' }));
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText('Reason for the audit log')).toHaveProperty('value', '');
    fireEvent.change(within(dialog).getByLabelText('Reason for the audit log'), {
      target: { value: 'confirmed experiment' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save limit' }));
    await waitFor(() =>
      expect(updateUsageLimit).toHaveBeenCalledWith('sandbox_runs', {
        plans: { free: { mode: 'limit', limit: 30 } },
        reason: 'confirmed experiment',
      }),
    );
  });

  it('gives a view-only operator no save controls', async () => {
    permission.canManage = false;
    renderPanel();
    const runs = await screen.findByRole('listitem', { name: 'Sandbox runs usage limit' });
    expect(within(runs).queryByRole('button', { name: 'Save' })).toBeNull();
    expect(within(runs).getByLabelText('Free limit')).toHaveProperty('disabled', true);
  });
});
