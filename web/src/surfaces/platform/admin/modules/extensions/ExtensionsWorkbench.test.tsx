// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { ExtensionsWorkbench } from './ExtensionsWorkbench';
import * as api from './extensionsAdminApi';

const refreshMock = vi.fn(async () => undefined);

vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ refresh: refreshMock }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  refreshMock.mockClear();
});

function CurrentQuery() {
  const { search } = useLocation();
  return <output aria-label="Module catalog URL">{search}</output>;
}

function renderWorkbench(path = '/admin/extensions') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <ExtensionsWorkbench />
        <CurrentQuery />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('ExtensionsWorkbench', () => {
  it('renders frontend packs, backend module health, and toggles ext_* flags', async () => {
    vi.spyOn(api, 'fetchAdminExtensions').mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        storeAvailable: true,
        storeDegraded: false,
        modules: [
          {
            name: 'study-journal',
            routePrefix: '/api/ext/study-journal/',
            flag: 'ext_study_journal_enabled',
            hasWorkers: true,
            hasHealth: true,
            healthy: true,
            privacyTables: ['public.ext_study_journal_entries'],
          },
        ],
        flags: [
          {
            key: 'ext_study_journal_enabled',
            label: 'Study Journal',
            description: 'Enable Study Journal.',
            defaultOn: false,
            enabled: false,
            effective: false,
            source: 'default',
            overridden: false,
            version: 0,
          },
        ],
      },
    });

    const patchSpy = vi.spyOn(api, 'patchAdminExtensionFlags').mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        storeAvailable: true,
        storeDegraded: false,
        modules: [
          {
            name: 'study-journal',
            routePrefix: '/api/ext/study-journal/',
            hasWorkers: true,
            hasHealth: true,
            healthy: true,
            privacyTables: ['public.ext_study_journal_entries'],
          },
        ],
        flags: [
          {
            key: 'ext_study_journal_enabled',
            label: 'Study Journal',
            description: 'Enable Study Journal.',
            defaultOn: false,
            enabled: true,
            effective: true,
            source: 'override',
            overridden: true,
            version: 1,
          },
        ],
      },
    });

    renderWorkbench();

    expect(await screen.findByText('/api/ext/study-journal/')).toBeTruthy();
    expect(screen.getByText(/public\.ext_study_journal_entries/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Audit history/i }).getAttribute('href')).toBe(
      '/admin/audit?resource=extension_flags',
    );
    expect(screen.getByText('Shipped default')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('link', { name: 'Configure Study Journal switch' })[0]!);
    expect(screen.getByRole('tab', { name: 'Module Flags' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByLabelText('Module catalog URL').textContent).toBe(
      '?tab=flags&flag=ext_study_journal_enabled',
    );
    expect(screen.getByRole('button', { name: 'All flags' })).toBeTruthy();
    const toggle = screen.getByRole('switch', { name: 'Toggle Study Journal' });
    fireEvent.click(toggle);

    await waitFor(() => {
      expect(patchSpy).toHaveBeenCalledWith(expect.stringContaining('Enable'), [
        { key: 'ext_study_journal_enabled', expectedVersion: 0, enabled: true },
      ]);
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Overridden · v1')).toBeTruthy();
  });

  it('restores a module catalog filter from a direct link', async () => {
    vi.spyOn(api, 'fetchAdminExtensions').mockResolvedValue({
      ok: true,
      status: 200,
      data: { storeAvailable: true, storeDegraded: false, modules: [], flags: [] },
    });
    renderWorkbench('/admin/extensions?tab=packs&q=calculus');

    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search modules' }).value).toBe(
      'calculus',
    );
    expect(screen.getByRole('tab', { name: 'Modules & Packs' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(await screen.findByText(/Course: ext-math-calculus/)).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search modules' }), {
      target: { value: 'no-module-can-match-this' },
    });
    expect(screen.getByText('No platform modules or packs match.')).toBeTruthy();
  });

  it('pairs each pack with its Go module and lists module requirements', async () => {
    const snapshot = (modules: api.AdminExtensionsSnapshot['modules']) => ({
      ok: true as const,
      status: 200,
      data: { storeAvailable: true, storeDegraded: false, modules, flags: [] },
    });
    const fetchSpy = vi.spyOn(api, 'fetchAdminExtensions').mockResolvedValue(
      snapshot([
        {
          name: 'study-journal',
          routePrefix: '/api/ext/study-journal/',
          hasWorkers: false,
          hasHealth: false,
          privacyTables: [],
          requires: ['notes-core'],
        },
      ]),
    );
    const view = renderWorkbench();

    expect(await screen.findByText('· Requires: notes-core')).toBeTruthy();
    expect(screen.getAllByText('Category: Learning').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Category: Mathematics')).toBeTruthy();
    expect(screen.getByText(/· Course: ext-math-calculus/)).toBeTruthy();
    expect(screen.getByText('· Switch: ext_study_journal_enabled')).toBeTruthy();
    expect(screen.getByText('· API: /api/ext/study-journal/')).toBeTruthy();

    view.unmount();
    fetchSpy.mockResolvedValue(snapshot([]));
    renderWorkbench();
    expect(await screen.findByText('· API: /api/ext/study-journal/ (not mounted)')).toBeTruthy();
  });

  it('lists core modules and the API subsystems that serve them', async () => {
    vi.spyOn(api, 'fetchAdminExtensions').mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        storeAvailable: true,
        storeDegraded: false,
        modules: [],
        flags: [],
        coreModules: [
          {
            name: 'billing',
            category: 'Commerce',
            mounted: true,
            optional: false,
            featureGated: true,
            requiredBy: ['invoices'],
          },
          {
            name: 'resume',
            category: 'Career',
            mounted: false,
            optional: true,
            featureGated: false,
            requiredBy: [],
          },
        ],
      },
    });
    renderWorkbench();

    expect(await screen.findByText('Learn modules · 1/2 API subsystems mounted')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /Core Modules/ }));

    const core = screen.getByRole('region', { name: 'Core modules' });
    expect(within(core).getByRole('heading', { name: 'Jobs' })).toBeTruthy();
    expect(within(core).getByRole('link', { name: 'Configure Jobs' }).getAttribute('href')).toBe(
      '/admin/flags?flag=jobs',
    );
    expect(within(core).getByText('API: jobs, resume (not configured)')).toBeTruthy();
    const api_ = screen.getByRole('region', { name: 'API subsystems' });
    expect(within(api_).getByText('API Subsystems (1/2 mounted)')).toBeTruthy();
    expect(within(api_).getByText('Required by invoices')).toBeTruthy();
    expect(within(api_).getByText('Not configured')).toBeTruthy();
  });

  it('explains backend modules that are switched off or did not mount', async () => {
    vi.spyOn(api, 'fetchAdminExtensions').mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        storeAvailable: true,
        storeDegraded: false,
        flags: [],
        modules: [
          {
            name: 'invoices',
            category: 'Operations',
            flag: 'ext_invoices_enabled',
            routePrefix: '/api/ext/invoices/',
            mounted: true,
            enabled: false,
            hasWorkers: false,
            hasHealth: false,
            privacyTables: [],
            requires: ['billing'],
          },
          {
            name: 'digest',
            routePrefix: '/api/ext/digest/',
            mounted: false,
            skipReason: 'requires "reminders", which is not mounted',
            hasWorkers: false,
            hasHealth: false,
            privacyTables: [],
            requires: ['reminders'],
          },
        ],
      },
    });
    renderWorkbench();
    fireEvent.click(await screen.findByRole('tab', { name: /Backend Modules/ }));
    const backend = screen.getByRole('region', { name: 'Mounted backend modules' });
    expect(within(backend).getByText('Backend Modules (1/2 mounted)')).toBeTruthy();
    expect(within(backend).getByText('Switched off')).toBeTruthy();
    expect(within(backend).getByText('· Switch: ext_invoices_enabled')).toBeTruthy();
    expect(within(backend).getByText('Category: Operations')).toBeTruthy();
    expect(within(backend).getByText('Not mounted')).toBeTruthy();
    expect(
      within(backend).getByText('Not mounted: requires "reminders", which is not mounted'),
    ).toBeTruthy();
  });

  it('displays embedded ERP domain modules grouped by suite with mount & health state', async () => {
    vi.spyOn(api, 'fetchAdminExtensions').mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        storeAvailable: true,
        storeDegraded: false,
        modules: [],
        flags: [],
        erpMounted: true,
        erpHealthy: true,
        erpModules: [
          {
            id: 'sales',
            suite: 'commerce',
            title: 'Sales & Invoicing',
            description: 'Quotes, orders, and invoices.',
            version: '1.0.0',
            core: false,
            enabledByDefault: true,
            dependsOn: ['customers'],
            entityCount: 5,
            functionCount: 8,
          },
          {
            id: 'accounting',
            suite: 'finance',
            title: 'General Ledger',
            core: true,
            enabledByDefault: true,
            entityCount: 4,
            functionCount: 6,
          },
        ],
      },
    });
    renderWorkbench();
    expect(await screen.findByText('ERP mounted & healthy')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: /ERP Suites/ }));
    const erpSection = screen.getByRole('region', { name: 'ERP domain suites' });
    expect(within(erpSection).getByText('Commerce & POS (1)')).toBeTruthy();
    expect(within(erpSection).getByText('Finance & Accounting (1)')).toBeTruthy();
    expect(within(erpSection).getByText('Sales & Invoicing')).toBeTruthy();
    expect(within(erpSection).getByText('· Depends on: customers')).toBeTruthy();
  });
});
