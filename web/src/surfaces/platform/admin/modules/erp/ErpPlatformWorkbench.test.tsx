/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@linearbits/shared/api/types';
import { canOpenAdminModule, getAdminModule } from '@admin/shell/adminRegistry';
import { AdminNavigationGuard, GuardedLink } from '@admin/shell/navigationGuard';

const mocks = vi.hoisted(() => ({
  runtime: { state: 'running' } as
    { state: 'running' | 'checking' } | { state: 'offline'; reason: 'disabled' | 'not-mounted' },
  profile: {
    id: 'owner-1',
    email: 'owner@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
    admin_modules: {},
  } as unknown as Profile,
  tenants: [
    {
      id: 't-1',
      name: 'Acme Logistics',
      slug: 'acme',
      status: 'active',
      is_active: true,
      company_count: 2,
      user_count: 8,
      module_count: 14,
    },
    {
      id: 't-2',
      name: 'Birch Foods',
      slug: 'birch',
      status: 'active',
      is_active: true,
      company_count: 2,
      user_count: 8,
      module_count: 14,
    },
  ],
  users: [
    {
      id: 'u-erp-1',
      email: 'alice@linearbits.com',
      full_name: 'Alice Eng',
      role_type: 'tenant_admin',
      tenant_id: 't-1',
      tenant_name: 'Acme Logistics',
      is_active: true,
      mfa_enabled: true,
    },
  ],
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: mocks.profile }),
}));

vi.mock('@/lib/erpPlatform/runtimeStatus', () => ({
  useErpRuntimeState: () => mocks.runtime,
}));

vi.mock('@erp-platform/api/platformApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@erp-platform/api/platformApi')>();
  return {
    ...actual,
    fetchPlatformTenantSummaries: vi.fn().mockResolvedValue(mocks.tenants),
    fetchPlatformUsers: vi.fn().mockResolvedValue(mocks.users),
    fetchPlatformEnablementMatrix: vi.fn(async (_signal?: AbortSignal, tenantId?: string) => [
      {
        tenant_id: 't-1',
        module_code: 'sales',
        enabled: true,
        ...(tenantId ? { plugin_id: 'sales', title: 'Sales', can_toggle: true } : {}),
      },
    ]),
    fetchPlatformFeatureFlagRevisions: vi.fn().mockResolvedValue([]),
    fetchPlatformDlq: vi.fn().mockResolvedValue([]),
    fetchPlatformAnnouncements: vi.fn().mockResolvedValue([]),
    fetchPlatformDemoRequests: vi.fn().mockResolvedValue([]),
  };
});

vi.mock('@erp-platform/api/deletedWorkspacesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@erp-platform/api/deletedWorkspacesApi')>()),
  fetchPlatformDeletedWorkspaces: vi
    .fn()
    .mockResolvedValue({ workspaces: [], erasure_enabled: false, grace_days: 0 }),
}));

import { ErpPlatformWorkbench } from './ErpPlatformWorkbench';

const renderHosted = (at: string) =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <AdminNavigationGuard>
        <Routes>
          <Route path="/admin/erp" element={<ErpPlatformWorkbench />} />
          <Route path="/admin/users" element={<h1>Pad Users Screen</h1>} />
        </Routes>
      </AdminNavigationGuard>
    </MemoryRouter>,
  );

describe('ErpPlatformWorkbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.runtime = { state: 'running' };
    mocks.profile = {
      id: 'owner-1',
      email: 'owner@linearbits.com',
      is_admin: true,
      admin_role: 'owner',
      admin_modules: {},
    } as unknown as Profile;
  });

  afterEach(cleanup);

  it('registers erp-platform in the Platform group and gates delegated view vs manage', () => {
    const mod = getAdminModule('/erp');
    expect(mod).toMatchObject({ id: 'erp-platform', group: 'Platform', path: 'erp' });

    const viewer = {
      id: 'admin-view',
      email: 'viewer@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: { 'erp-platform': 'view' },
    } as unknown as Profile;
    const grantless = {
      id: 'admin-none',
      email: 'none@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: {},
    } as unknown as Profile;

    expect(canOpenAdminModule(viewer, mod!)).toBe(true);
    expect(canOpenAdminModule(grantless, mod!)).toBe(false);
  });

  it('renders read-only banner for view-only delegate while leaving tabs navigable', async () => {
    mocks.profile = {
      id: 'admin-view',
      email: 'viewer@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: { 'erp-platform': 'view' },
    } as unknown as Profile;

    render(
      <MemoryRouter initialEntries={['/erp?tab=plugins']}>
        <Routes>
          <Route path="/erp" element={<ErpPlatformWorkbench />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Read-only ERP Platform access (erp-platform: view)')).toBeTruthy();
    expect(screen.getByRole('status', { name: 'ERP runtime' }).textContent).toBe('Running');
    expect(
      screen.getByRole('region', { name: 'ERP platform console' }).getAttribute('aria-busy'),
    ).toBe('false');
    fireEvent.click(await screen.findByRole('button', { name: /Open .* module catalog/ }));
    const toggle = await screen.findByRole<HTMLButtonElement>('switch', {
      name: 'Sales enabled',
      checked: true,
    });
    expect(toggle.disabled).toBe(true);

    // Tab switching remains active in view-only mode.
    fireEvent.click(screen.getByRole('button', { name: 'DLQ' }));
    expect(await screen.findByText('Outbox Dead-Letter Queue')).toBeTruthy();
  });

  it('protects the ERP draft from the host sidebar and workbench refresh', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/erp?tab=flags']}>
        <AdminNavigationGuard>
          <GuardedLink to="/admin/other">Another admin module</GuardedLink>
          <Routes>
            <Route path="/admin/erp" element={<ErpPlatformWorkbench />} />
            <Route path="/admin/other" element={<h1>Another admin page</h1>} />
          </Routes>
        </AdminNavigationGuard>
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Loyalty rules' }));
    expect(screen.getByRole('button', { name: 'Refresh' })).toHaveProperty('disabled', true);
    const openOtherModule = () =>
      fireEvent.click(screen.getByRole('link', { name: 'Another admin module' }));
    openOtherModule();
    expect(screen.getByText('Discard unsaved changes?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Changed')).toBeTruthy();
    openOtherModule();
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByRole('heading', { name: 'Another admin page' })).toBeTruthy();
  });

  it('allows manage delegates to cross-link ERP users directly into Pad Accounts', async () => {
    mocks.profile = {
      id: 'admin-mgr',
      email: 'mgr@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: { 'erp-platform': 'manage' },
    } as unknown as Profile;

    render(
      <MemoryRouter initialEntries={['/admin/erp?tab=users']}>
        <Routes>
          <Route path="/admin/erp" element={<ErpPlatformWorkbench />} />
          <Route path="/admin/users" element={<div>Pad Users Screen</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Read-only ERP Platform access (erp-platform: view)')).toBeNull();
    const row = await screen.findByText('Alice Eng');
    fireEvent.click(row);
    const crossLink = await screen.findByRole('button', { name: 'Open in Pad Accounts' });
    fireEvent.click(crossLink);
    expect(await screen.findByText('Pad Users Screen')).toBeTruthy();
  });

  it('asks once before leaving a typed user panel for Pad Accounts', async () => {
    renderHosted('/admin/erp?tab=users');
    fireEvent.click(await screen.findByText('Alice Eng'));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Tenant to grant' }), {
      target: { value: 't-2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Open in Pad Accounts' }));
    expect(await screen.findByText('Discard unsaved changes?')).toBeTruthy();
    expect(screen.queryByText('Pad Users Screen')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
    expect(await screen.findByText('Pad Users Screen')).toBeTruthy();
    expect(screen.queryByText('Discard unsaved changes?')).toBeNull();
  });

  it('asks before Open workspace drops a typed tenant admin', async () => {
    renderHosted('/admin/erp?tab=tenants');
    fireEvent.click(await screen.findByText('Acme Logistics'));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Tenant admin email' }), {
      target: { value: 'a@b.co' },
    });
    fireEvent.click(screen.getByRole('link', { name: 'Open workspace' }));
    const question = await screen.findByRole('alertdialog');
    expect(window.location.search).not.toContain('tenant=t-1');
    fireEvent.click(within(question).getByRole('button', { name: /Discard/ }));
    expect(window.location.search).toContain('tenant=t-1');
  });

  it('locks Tenants writes for a view-only delegate and says why', async () => {
    mocks.profile = {
      id: 'admin-view',
      email: 'viewer@linearbits.com',
      is_admin: true,
      admin_role: 'admin',
      admin_modules: { 'erp-platform': 'view' },
    } as unknown as Profile;

    render(
      <MemoryRouter initialEntries={['/erp?tab=tenants']}>
        <Routes>
          <Route path="/erp" element={<ErpPlatformWorkbench />} />
        </Routes>
      </MemoryRouter>,
    );

    const provision = screen.getByRole('button', { name: 'Provision tenant' }) as HTMLButtonElement;
    expect(provision.disabled).toBe(true);
    expect(provision.title).toBe('Requires ERP Platform Ops manage access');

    fireEvent.click(await screen.findByText('Acme Logistics'));
    const suspend = (await screen.findByRole('button', {
      name: 'Suspend tenant',
    })) as HTMLButtonElement;
    expect(suspend.disabled).toBe(true);
    expect(suspend.title).toBe('Requires ERP Platform Ops manage access');
  });

  it('keeps Tenants writes open for the owner', async () => {
    render(
      <MemoryRouter initialEntries={['/erp?tab=tenants']}>
        <Routes>
          <Route path="/erp" element={<ErpPlatformWorkbench />} />
        </Routes>
      </MemoryRouter>,
    );

    const provision = screen.getByRole('button', { name: 'Provision tenant' }) as HTMLButtonElement;
    expect(provision.disabled).toBe(false);
    fireEvent.click(await screen.findByText('Acme Logistics'));
    const suspend = (await screen.findByRole('button', {
      name: 'Suspend tenant',
    })) as HTMLButtonElement;
    expect(suspend.disabled).toBe(false);
  });

  it('sends platform-admin grants to Access instead of a second ERP super-admin path', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/erp?tab=users']}>
        <Routes>
          <Route path="/admin/erp" element={<ErpPlatformWorkbench />} />
          <Route path="/admin/access" element={<div>Access permissions screen</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText('Grant Platform Super Admin')).toBeNull();
    expect(screen.queryByRole('button', { name: /Assign Super Admin/i })).toBeNull();
    expect(
      screen.getByRole('button', { name: /LinearBits platform admin \(linked\)/ }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Open Access permissions' }));
    expect(await screen.findByText('Access permissions screen')).toBeTruthy();
  });

  it('explains an offline ERP runtime instead of rendering every tab as an error', () => {
    mocks.runtime = { state: 'offline', reason: 'disabled' };

    render(
      <MemoryRouter initialEntries={['/erp?tab=tenants']}>
        <Routes>
          <Route path="/erp" element={<ErpPlatformWorkbench />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('status', { name: 'ERP runtime' }).textContent).toBe('Offline');
    expect(screen.getByRole('button', { name: 'Refresh' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('The ERP runtime is not running on this server')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Feature flags' }).getAttribute('href')).toBe(
      '/admin/flags',
    );
    expect(screen.getByRole('link', { name: 'System health' }).getAttribute('href')).toBe(
      '/admin/system',
    );
    expect(screen.queryByRole('group', { name: 'Platform admin sections' })).toBeNull();
    expect(screen.getByRole('link', { name: 'ERP Workspace' }).getAttribute('href')).toBe('/erp');
  });
});
