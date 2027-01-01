/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { AccessWorkbench } from './AccessWorkbench';
import { fetchAccessPolicy, fetchRoleHistory, saveAdminAccess } from './accessApi';
import { listAdminUsers } from '@linearbits/shared/api/adminUsersApi';

vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  listAdminUsers: vi.fn(),
}));

vi.mock('./accessApi', () => ({
  fetchAccessPolicy: vi.fn(),
  saveAdminAccess: vi.fn(),
  fetchRoleHistory: vi.fn(async () => ({ ok: true, rows: [], total: 0 })),
  auditActivityHref: (email: string) => `/admin/audit?actor_email=${encodeURIComponent(email)}`,
  grantsOf: (row: { admin_modules?: Record<string, string> }) => ({ ...(row.admin_modules ?? {}) }),
}));

const OWNER = {
  id: 'u1',
  email: 'admin@linearbits.com',
  display_name: 'Ahmed',
  admin_role: 'owner',
  admin_modules: {},
  account_ready: true,
};

const STAFF = {
  id: 'u2',
  email: 'sam@linearbits.com',
  display_name: 'Sam',
  admin_role: 'admin',
  admin_modules: { content: 'manage', flags: 'view' },
  account_ready: true,
};

const OUTSIDER = {
  id: 'u3',
  email: 'contractor@gmail.com',
  display_name: 'Riley',
  admin_role: 'admin',
  admin_modules: {},
  account_ready: true,
};

function renderAccess() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <AccessWorkbench />
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function selectStaff() {
  fireEvent.click(
    await screen.findByRole('button', { name: 'Edit access for sam@linearbits.com' }),
  );
  return within(screen.getByTestId('panel-grid'));
}

async function openAddTeammate() {
  const team = within(await screen.findByTestId('panel-team'));
  fireEvent.click(team.getByRole('button', { name: 'Add teammate' }));
  return screen.findByLabelText('Search accounts');
}

describe('AccessWorkbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchAccessPolicy).mockResolvedValue({
      ok: true,
      data: {
        allowed_domains: ['linearbits.com'],
        modules: [],
        admins: [OWNER, STAFF, OUTSIDER],
      },
    } as never);
    vi.mocked(saveAdminAccess).mockResolvedValue({
      ok: true,
      data: { admin_role: 'admin', admin_modules: { content: 'manage' } },
    } as never);
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [], total: 0 });
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
  });

  it('lists the console team with the reach each person actually has', async () => {
    renderAccess();
    const team = within(await screen.findByTestId('panel-team'));
    expect(team.getByText('admin@linearbits.com')).toBeTruthy();
    // Two grants, and the count is what tells an owner at a glance that this
    // person is scoped rather than full-reach.
    expect(team.getByText('2 modules')).toBeTruthy();
  });

  it('names every control so the grid is not 22 boxes called View', async () => {
    renderAccess();
    const grid = await selectStaff();
    expect(grid.getByRole('checkbox', { name: 'View Product Analytics' })).toBeTruthy();
    expect(grid.getByRole('checkbox', { name: 'Manage Content Studio' })).toBeTruthy();
    expect(grid.queryByRole('radio', { name: 'Platform admin' })).toBeNull();
    expect(grid.getByRole('radio', { name: 'Admin' })).toBeTruthy();
    expect(grid.queryByText('Subscriptions & Revenue')).toBeNull();
    expect(grid.queryByText('Plans & Pricing Catalog')).toBeNull();
    // The visible column word is decorative — the name carries the module.
    expect(grid.queryAllByRole('checkbox', { name: 'View' })).toHaveLength(0);
  });

  it('renders one grid row per grantable module and reflects the stored level', async () => {
    renderAccess();
    const grid = await selectStaff();
    // Manage implies view, so a `manage` grant shows both boxes ticked.
    const content = grid.getByText('Content Studio').closest('tr')!;
    const contentBoxes = within(content).getAllByRole('checkbox') as HTMLInputElement[];
    expect(contentBoxes.map((box) => box.checked)).toEqual([true, true]);

    const flags = grid.getByText('Feature Flags').closest('tr')!;
    const flagBoxes = within(flags).getAllByRole('checkbox') as HTMLInputElement[];
    expect(flagBoxes.map((box) => box.checked)).toEqual([true, false]);

    // Ungranted modules stay closed.
    const analytics = grid.getByText('Product Analytics').closest('tr')!;
    const analyticsBoxes = within(analytics).getAllByRole('checkbox') as HTMLInputElement[];
    expect(analyticsBoxes.map((box) => box.checked)).toEqual([false, false]);
  });

  it('marks the modules that reach customers, money, or raw tables', async () => {
    renderAccess();
    const grid = await selectStaff();
    for (const label of ['Users', 'Product Analytics']) {
      const row = grid.getByText(label).closest('tr')!;
      expect(within(row).getByText('Sensitive'), `${label} should be flagged`).toBeTruthy();
    }
    expect(
      within(grid.getByText('Content Studio').closest('tr')!).queryByText('Sensitive'),
    ).toBeNull();
  });

  it('keeps manage from existing without view', async () => {
    renderAccess();
    const grid = await selectStaff();
    const content = grid.getByText('Content Studio').closest('tr')!;
    const [view, manage] = within(content).getAllByRole('checkbox') as HTMLInputElement[];

    // Unticking View drops the whole grant rather than leaving a manage-only
    // row the model cannot represent.
    fireEvent.click(view!);
    await waitFor(() => expect(view!.checked).toBe(false));
    expect(manage!.checked).toBe(false);

    // Ticking Manage on a closed module opens it at both levels.
    fireEvent.click(manage!);
    await waitFor(() => expect(manage!.checked).toBe(true));
    expect(view!.checked).toBe(true);
  });

  it('shows keyboard focus on the visually hidden grant and role controls', async () => {
    renderAccess();
    const grid = await selectStaff();
    // The inputs are sr-only, so the label is the only thing that can draw the
    // focus ring; without it tabbing through the grid showed nothing at all.
    const grant = grid.getByRole('checkbox', { name: 'View Product Analytics' });
    expect(grant.closest('label')?.className).toContain('has-[:focus-visible]:ring-2');
    const role = grid.getByRole('radio', { name: 'Admin' });
    expect(role.closest('label')?.className).toContain('has-[:focus-visible]:ring-2');
  });

  it('sends the role and the grid together when saved', async () => {
    renderAccess();
    const grid = await selectStaff();
    fireEvent.click(grid.getByRole('checkbox', { name: 'View Product Analytics' }));

    fireEvent.click(screen.getByRole('button', { name: /Save access/ }));
    await waitFor(() => expect(saveAdminAccess).toHaveBeenCalledTimes(1));
    expect(saveAdminAccess).toHaveBeenCalledWith('u2', 'admin', {
      content: 'manage',
      flags: 'view',
      analytics: 'view',
    });
  });

  it('locks permission edits while an access save is pending', async () => {
    let resolveSave!: (value: Awaited<ReturnType<typeof saveAdminAccess>>) => void;
    vi.mocked(saveAdminAccess).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSave = resolve;
      }),
    );
    renderAccess();
    const grid = await selectStaff();
    fireEvent.click(grid.getByRole('checkbox', { name: 'View Product Analytics' }));
    fireEvent.click(grid.getByRole('button', { name: 'Save access' }));
    await waitFor(() => expect(saveAdminAccess).toHaveBeenCalledTimes(1));

    const role = grid.getByRole('radio', { name: 'Admin' }) as HTMLInputElement;
    const grant = grid.getByRole('checkbox', {
      name: 'View Product Analytics',
    }) as HTMLInputElement;
    await waitFor(() => expect(role.closest('fieldset[disabled]')).not.toBeNull());
    expect(grant.closest('fieldset[disabled]')).not.toBeNull();
    expect(
      grid.getByRole('button', { name: 'Discard' }).closest('fieldset[disabled]'),
    ).not.toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Add teammate' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    await act(async () => {
      resolveSave({
        ok: true,
        data: { ...STAFF, admin_modules: { ...STAFF.admin_modules, analytics: 'view' } },
      } as never);
    });
    await waitFor(() => expect(role.closest('fieldset[disabled]')).toBeNull());
  });

  it('re-seeds the selected permission grid after a clean refresh', async () => {
    renderAccess();
    const grid = await selectStaff();
    const originalContent = grid.getByText('Content Studio').closest('tr')!;
    expect(
      (within(originalContent).getAllByRole('checkbox') as HTMLInputElement[]).map(
        (box) => box.checked,
      ),
    ).toEqual([true, true]);

    vi.mocked(fetchAccessPolicy).mockResolvedValue({
      ok: true,
      data: {
        allowed_domains: ['linearbits.com'],
        modules: [],
        admins: [OWNER, { ...STAFF, admin_modules: { analytics: 'view' } }, OUTSIDER],
      },
    } as never);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => expect(fetchAccessPolicy).toHaveBeenCalledTimes(2));
    await waitFor(() => {
      const refreshedGrid = within(screen.getByTestId('panel-grid'));
      const content = refreshedGrid.getByText('Content Studio').closest('tr')!;
      const analytics = refreshedGrid.getByText('Product Analytics').closest('tr')!;
      expect(
        (within(content).getAllByRole('checkbox') as HTMLInputElement[]).map((box) => box.checked),
      ).toEqual([false, false]);
      expect(
        (within(analytics).getAllByRole('checkbox') as HTMLInputElement[]).map(
          (box) => box.checked,
        ),
      ).toEqual([true, false]);
    });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('requires confirmation before removing a teammate from the console', async () => {
    vi.mocked(saveAdminAccess).mockResolvedValue({
      ok: true,
      data: { admin_role: '', admin_modules: {} },
    } as never);
    renderAccess();
    const grid = await selectStaff();
    fireEvent.click(grid.getByRole('radio', { name: 'No access' }));
    fireEvent.click(grid.getByRole('button', { name: 'Save access' }));

    expect(await screen.findByRole('dialog', { name: 'Remove console access?' })).toBeTruthy();
    expect(saveAdminAccess).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Remove access' }));

    await waitFor(() => expect(saveAdminAccess).toHaveBeenCalledWith('u2', '', {}));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Edit access for sam@linearbits.com' }),
      ).toBeNull(),
    );
    expect(screen.getByText(/2 people with console access/)).toBeTruthy();
  });

  it('keeps the sole platform admin read-only in the access editor', async () => {
    renderAccess();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit access for admin@linearbits.com' }),
    );
    const grid = within(screen.getByTestId('panel-grid'));
    expect(grid.getByText(/Platform owner/)).toBeTruthy();
    expect(grid.queryByRole('radio', { name: 'Admin' })).toBeNull();
    expect(grid.queryAllByRole('checkbox')).toHaveLength(0);
    expect((grid.getByRole('button', { name: 'Save access' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('says when an address is outside the allowed domains', async () => {
    renderAccess();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Edit access for contractor@gmail.com' }),
    );
    const grid = within(screen.getByTestId('panel-grid'));
    expect(grid.getByText(/outside the allowed domains/)).toBeTruthy();

    // The company address does not carry the warning.
    fireEvent.click(screen.getByRole('button', { name: 'Edit access for sam@linearbits.com' }));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('panel-grid')).queryByText(/outside the allowed domains/),
      ).toBeNull(),
    );
  });

  it('shows the fixed company-domain rule without an editable policy', async () => {
    renderAccess();
    expect((await screen.findByTestId('panel-team')).textContent).toContain('@linearbits.com');
    expect(screen.queryByRole('tab', { name: 'Domain policy' })).toBeNull();
    expect(screen.queryByLabelText(/Domains allowed/)).toBeNull();
  });

  it('offers a retry instead of an empty console when the policy cannot be read', async () => {
    vi.mocked(fetchAccessPolicy).mockResolvedValue({ ok: false, error: 'forbidden' } as never);
    renderAccess();
    expect(await screen.findAllByText('forbidden')).not.toHaveLength(0);
    fireEvent.click(screen.getAllByRole('button', { name: /Retry/ })[0]!);
    await waitFor(() => expect(fetchAccessPolicy).toHaveBeenCalledTimes(2));
  });

  it('renders a semantic team table', async () => {
    renderAccess();
    expect(
      await screen.findByRole('table', { name: 'People with access to the admin console' }),
    ).toBeTruthy();
  });

  it('links each member to their activity in the audit log', async () => {
    renderAccess();
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for sam@linearbits.com' }));
    const menu = await screen.findByRole('menu', { name: 'Actions for sam@linearbits.com' });
    const activity = within(menu).getByRole('menuitem', { name: 'Activity' });
    expect(activity.getAttribute('href')).toBe('/admin/audit?actor_email=sam%40linearbits.com');
  });

  it("shows the selected member's role-change history", async () => {
    vi.mocked(fetchRoleHistory).mockResolvedValue({
      ok: true,
      rows: [
        {
          id: 9,
          actor_email: 'admin@linearbits.com',
          action: 'role_change',
          record_id: 'u2',
          summary: 'Set admin role of u2 to admin',
          created_at: '2026-10-01T10:00:00Z',
        },
      ],
      total: 1,
    });
    renderAccess();
    const grid = await selectStaff();

    expect(await grid.findByText('Set admin role of u2 to admin')).toBeTruthy();
    expect(fetchRoleHistory).toHaveBeenCalledWith('u2');
    expect(grid.getByText(/by admin@linearbits.com/)).toBeTruthy();
    expect(
      grid.getByRole('link', { name: 'All activity by this teammate' }).getAttribute('href'),
    ).toBe('/admin/audit?actor_email=sam%40linearbits.com');
  });

  it('guards a teammate switch until a dirty permission draft is discarded', async () => {
    renderAccess();
    const grid = await selectStaff();
    fireEvent.click(grid.getByRole('checkbox', { name: 'View Product Analytics' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit access for admin@linearbits.com' }));

    expect(
      await screen.findByRole('dialog', { name: 'Discard unsaved access changes?' }),
    ).toBeTruthy();
    expect(grid.getByText('sam@linearbits.com')).toBeTruthy();
    expect(saveAdminAccess).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('panel-grid')).getByText('admin@linearbits.com'),
      ).toBeTruthy(),
    );
  });

  it('contains wide tables inside responsive scroll regions', async () => {
    renderAccess();
    const page = await screen.findByTestId('access-page');
    expect(page.className).toContain('admin-workbench-shell');
    const teamRegion = await screen.findByRole('region', { name: 'Console team table' });
    expect(teamRegion.className).toContain('overflow-auto');

    await selectStaff();
    const moduleRegion = screen.getByRole('region', { name: 'Module permissions table' });
    expect(moduleRegion.className).toContain('overflow-auto');
  });
});

describe('AccessWorkbench — adding a teammate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchAccessPolicy).mockResolvedValue({
      ok: true,
      data: { allowed_domains: ['linearbits.com'], modules: [], admins: [OWNER, STAFF] },
    } as never);
    vi.mocked(saveAdminAccess).mockResolvedValue({
      ok: true,
      data: { admin_role: 'admin', admin_modules: {} },
    } as never);
    vi.mocked(listAdminUsers).mockResolvedValue({
      rows: [
        {
          id: 'u9',
          email: 'newhire@linearbits.com',
          display_name: 'Newhire',
          is_admin: false,
          admin_role: '',
        },
        {
          id: 'u8',
          email: 'freelancer@gmail.com',
          display_name: 'Freelancer',
          is_admin: false,
          admin_role: '',
        },
      ],
      total: 2,
    } as never);
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
  });

  it('asks the server for accounts without a console role', async () => {
    renderAccess();
    fireEvent.change(await openAddTeammate(), { target: { value: 'linearbits' } });

    expect(await screen.findByText('newhire@linearbits.com')).toBeTruthy();
    expect(listAdminUsers).toHaveBeenCalledWith({ email: 'linearbits', end: 8, is_admin: false });
    expect(screen.queryAllByText('sam@linearbits.com')).toHaveLength(1);
  });

  it('does not restore stale candidates after the search is cleared', async () => {
    let resolveSearch: ((value: { rows: unknown[]; total: number }) => void) | undefined;
    vi.mocked(listAdminUsers).mockReturnValue(
      new Promise((resolve) => {
        resolveSearch = resolve;
      }) as never,
    );
    renderAccess();
    const input = await openAddTeammate();
    fireEvent.change(input, { target: { value: 'linearbits' } });
    await waitFor(() => expect(listAdminUsers).toHaveBeenCalledTimes(1));

    fireEvent.change(input, { target: { value: '' } });
    await act(async () => {
      resolveSearch?.({
        rows: [
          {
            id: 'u9',
            email: 'newhire@linearbits.com',
            display_name: 'New Hire',
            is_admin: false,
            admin_role: '',
          },
        ],
        total: 1,
      });
      await Promise.resolve();
    });

    expect(screen.queryByText('newhire@linearbits.com')).toBeNull();
  });

  it('offers off-domain accounts but refuses to grant them', async () => {
    renderAccess();
    fireEvent.change(await openAddTeammate(), { target: { value: 'linearbits' } });

    const row = (await screen.findByText('freelancer@gmail.com')).closest('li')!;
    expect(within(row).getByText('Outside the allowed domains')).toBeTruthy();
    expect(within(row).getByRole('button', { name: /Add .* as admin/ })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('uses the fork domain returned by the access policy', async () => {
    vi.mocked(fetchAccessPolicy).mockResolvedValue({
      ok: true,
      data: { allowed_domains: ['fork.example'], modules: [], admins: [] },
    } as never);
    vi.mocked(listAdminUsers).mockResolvedValue({
      rows: [
        { id: 'fork-staff', email: 'staff@fork.example', display_name: 'Fork staff' },
        { id: 'external', email: 'staff@linearbits.com', display_name: 'External staff' },
      ],
      total: 2,
    } as never);
    renderAccess();
    fireEvent.change(await openAddTeammate(), { target: { value: 'staff' } });

    const allowed = (await screen.findByText('staff@fork.example')).closest('li')!;
    const denied = (await screen.findByText('staff@linearbits.com')).closest('li')!;
    expect(within(allowed).getByRole('button', { name: /Add .* as admin/ })).toHaveProperty(
      'disabled',
      false,
    );
    expect(within(denied).getByRole('button', { name: /Add .* as admin/ })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('grants a console role with an empty grid, not a default set of modules', async () => {
    renderAccess();
    fireEvent.change(await openAddTeammate(), { target: { value: 'linearbits' } });

    const row = (await screen.findByText('newhire@linearbits.com')).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: /Add .* as admin/ }));
    expect(saveAdminAccess).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Grant access' }));

    await waitFor(() => expect(saveAdminAccess).toHaveBeenCalledTimes(1));
    expect(saveAdminAccess).toHaveBeenCalledWith('u9', 'admin', {});
    // The team list is refetched so the new row carries the server's own view.
    await waitFor(() => expect(fetchAccessPolicy).toHaveBeenCalledTimes(2));
  });
});
