// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.resetModules());

const flagState = vi.hoisted(() => ({ on: new Set<string>() }));

vi.mock('@/lib/extensions/installedPackContent', async () => {
  const { buildModuleRegistry, definePluginPack } = await import('@linearbits/sdk/plugin');
  const registry = buildModuleRegistry(
    [
      {
        source: 'notes.ts',
        pack: definePluginPack({
          id: 'notes',
          apiVersion: 1,
          version: '1.0.0',
          displayName: 'Notes',
        }),
      },
      {
        source: 'payouts.ts',
        pack: definePluginPack({
          id: 'payouts',
          apiVersion: 1,
          version: '1.0.0',
          displayName: 'Payouts',
          requires: ['billing'],
        }),
      },
      {
        source: 'math.ts',
        pack: definePluginPack({
          id: 'math',
          apiVersion: 1,
          version: '2.1.3',
          displayName: 'Calculus',
          trackSection: 'Mathematics',
        }),
      },
    ],
    { hostModules: [{ id: 'billing', flag: 'billing' }] },
  );
  return {
    installedPluginPacks: registry.packs,
    isRegisteredPackActive: registry.isPackActive,
    packCoursesByPackId: new Map([
      [
        'math',
        {
          courseId: 'ext-math-calculus',
          summary: 'Single-variable calculus.',
          accent: { c1: '#112233', c2: '#445566' },
          chapters: [{ id: 'ext-math-limits', title: 'Limits', topicIds: ['ext-math-limits'] }],
        },
      ],
    ]),
  };
});

vi.mock('@/lib/extensions/installedPacks', async () => {
  const { defineEntitySurface, defineModule } = await import('@linearbits/sdk');
  const { Compass } = await import('lucide-react');
  const { isRegisteredPackActive } = await import('@/lib/extensions/installedPackContent');
  const load = async () => ({ default: () => null });
  const base = { icon: Compass, scope: 'personal', backendModules: [] } as const;
  const contactsModule = defineModule({
    ...base,
    id: 'contacts',
    title: 'Contacts',
    description: 'Contacts module.',
    category: 'Operations',
    featureFlag: 'ext_contacts_enabled',
    backendApiModule: 'contacts',
    pages: [{ path: '', title: 'Contacts', load }],
  });
  const invoicesModule = defineModule({
    ...base,
    id: 'invoices',
    title: 'Invoices',
    description: 'Invoices module.',
    category: 'Operations',
    requires: ['contacts'],
    pages: [{ path: '', title: 'Invoices', load }],
  });
  const opsModule = defineModule({
    ...base,
    id: 'ops-monitor',
    title: 'Ops Monitor',
    description: 'Admin-only alerts and records.',
    category: 'Operations',
    access: 'admin',
    entities: [
      defineEntitySurface({
        id: 'ops-incidents',
        entity: 'ops_incident',
        title: 'Incidents',
        noun: 'incident',
        resource: 'ops_incident',
        fields: [{ key: 'title', label: 'Title', type: 'text', required: true }],
      }),
    ],
    notifications: [{ event: 'ops.alert', label: 'Ops alert' }],
    pages: [{ path: '', title: 'Ops', load }],
  });
  const modules = new Map(
    [contactsModule, invoicesModule, opsModule].map((mod) => [mod.id, mod] as const),
  );
  const isInstalledPackActive = (id: string, isFlagEnabled: (key: string) => boolean): boolean => {
    const mod = modules.get(id);
    if (!mod) return isRegisteredPackActive(id, isFlagEnabled);
    if (mod.featureFlag && !isFlagEnabled(mod.featureFlag)) return false;
    return (mod.requires ?? []).every((req) => isInstalledPackActive(req, isFlagEnabled));
  };
  return { inTreePlatformModules: [...modules.values()], isInstalledPackActive };
});

const viewerState = vi.hoisted(() => ({ staff: false }));

vi.mock('./ExtensionFrame', () => ({
  useExtensionHostServices: () => ({
    viewer: { signedIn: true, staff: viewerState.staff },
    navigate: () => undefined,
    notify: () => undefined,
    isFlagEnabled: (key: string) => flagState.on.has(key),
  }),
}));

const { default: ExtensionsCatalogView } = await import('./ExtensionsCatalogPage');

function card(name: string) {
  return screen.getByRole('heading', { name }).closest('article') as HTMLElement;
}

describe('ExtensionsCatalogView modules', () => {
  it('groups packs by category and explains why a module is off', () => {
    flagState.on = new Set();
    render(<ExtensionsCatalogView />);

    const operations = screen.getByRole('region', { name: 'Operations' });
    expect(within(operations).getByRole('heading', { level: 2, name: 'Operations' })).toBeTruthy();
    expect(within(operations).getByRole('heading', { level: 3, name: 'Contacts' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'General' })).toBeTruthy();

    expect(within(card('Contacts')).getByText('Module off')).toBeTruthy();
    expect(within(card('Contacts')).getByText('API /api/ext/contacts')).toBeTruthy();
    expect(within(card('Invoices')).getByText('Needs contacts')).toBeTruthy();
    expect(within(card('Invoices')).queryByRole('button', { name: /Open Invoices/ })).toBeNull();
    expect(within(card('Notes')).getByText('Active')).toBeTruthy();

    const mathRegion = screen.getByRole('region', { name: 'Mathematics' });
    expect(within(mathRegion).getByRole('heading', { level: 3, name: 'Calculus' })).toBeTruthy();
    expect(within(card('Calculus')).getByText('course · 1 chapter')).toBeTruthy();
    expect(within(card('Calculus')).getByRole('button', { name: /Open Course/ })).toBeTruthy();
  });

  it('activates a dependent module once the module it requires is on', () => {
    flagState.on = new Set(['ext_contacts_enabled']);
    render(<ExtensionsCatalogView />);
    expect(within(card('Invoices')).getByText('Active')).toBeTruthy();
    expect(within(card('Invoices')).getByRole('button', { name: /Open Invoices/ })).toBeTruthy();
  });

  it('reports matching packs and restores search focus when clearing the query', () => {
    render(<ExtensionsCatalogView />);
    const search = screen.getByRole<HTMLInputElement>('searchbox', {
      name: 'Filter installed packs',
    });
    fireEvent.change(search, { target: { value: 'Calculus' } });
    expect(screen.getByRole('status').textContent).toBe('1 matching pack');
    expect(screen.queryByRole('heading', { name: 'Contacts' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Clear pack search' }));
    expect(search.value).toBe('');
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole('heading', { name: 'Contacts' })).toBeTruthy();
  });

  it('combines pack availability with search and counts only visible modules', () => {
    viewerState.staff = false;
    flagState.on = new Set();
    render(<ExtensionsCatalogView />);
    const availability = screen.getByRole('combobox', { name: 'Pack availability' });
    expect(within(availability).getByRole('option', { name: 'Inactive (3)' })).toBeTruthy();
    expect(within(availability).getByRole('option', { name: 'All statuses (5)' })).toBeTruthy();
    fireEvent.change(availability, { target: { value: 'inactive' } });
    expect(screen.getByRole('status').textContent).toBe('3 matching packs');
    expect(screen.queryByRole('heading', { name: 'Calculus' })).toBeNull();
    expect(within(card('Payouts')).getByText('Needs Billing')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Calculus' } });
    expect(screen.getByRole('status').textContent).toContain('No inactive packs match');
    fireEvent.change(availability, { target: { value: 'active' } });
    expect(screen.getByRole('status').textContent).toBe('1 matching pack');
    expect(within(card('Calculus')).getByRole('button', { name: /Open Course/ })).toBeTruthy();
  });

  it('names a required core module by its title and follows its switch', () => {
    viewerState.staff = false;
    flagState.on = new Set();
    const { unmount } = render(<ExtensionsCatalogView />);
    expect(within(card('Payouts')).getByText('Needs Billing')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Ops Monitor' })).toBeNull();
    unmount();

    viewerState.staff = true;
    flagState.on = new Set(['billing']);
    render(<ExtensionsCatalogView />);
    expect(within(card('Payouts')).getByText('Active')).toBeTruthy();
    const opsCard = card('Ops Monitor');
    expect(within(opsCard).getByText('1 entity')).toBeTruthy();
    expect(within(opsCard).getByText('1 notification')).toBeTruthy();
    expect(within(opsCard).getByRole('button', { name: /Open Ops/ })).toBeTruthy();
  });
});
