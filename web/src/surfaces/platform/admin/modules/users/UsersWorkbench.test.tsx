/**
 * @vitest-environment happy-dom
 */
import type { ComponentProps } from 'react';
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
import { type Profile } from '@linearbits/shared/api/types';
import { getAdminUser, listAdminUsers, patchAdminUser } from '@linearbits/shared/api/adminUsersApi';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { hasAdminUnsavedChanges } from '@admin/shell/forms/adminFormUi';
import { AdminNavigationGuard } from '@admin/shell/navigationGuard';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { downloadCsv } from '@admin/lib/csv';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { recordConsoleExport } from '@admin/lib/exportAudit';
import { UsersWorkbench } from './UsersWorkbench';
import { adjustUserXp } from './usersApi';

function renderUsers() {
  return render(
    <MemoryRouter>
      <AdminNavigationGuard>
        <ToastProvider>
          <UsersWorkbench />
        </ToastProvider>
      </AdminNavigationGuard>
    </MemoryRouter>,
  );
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function renderUsersAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AdminNavigationGuard>
        <ToastProvider>
          <UsersWorkbench />
          <LocationProbe />
        </ToastProvider>
      </AdminNavigationGuard>
    </MemoryRouter>,
  );
}

const currentSearch = () => new URLSearchParams(screen.getByTestId('location').textContent ?? '');

vi.mock('@admin/lib/csv', async () => ({
  ...(await vi.importActual<typeof import('@admin/lib/csv')>('@admin/lib/csv')),
  downloadCsv: vi.fn(),
}));

vi.mock('@admin/lib/exportAudit', () => ({
  recordConsoleExport: vi.fn(async () => undefined),
}));

vi.mock('@linearbits/shared/browser/clipboard', () => ({
  copyText: vi.fn(async () => true),
}));

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));

vi.mock('@linearbits/shared/api/adminUsersApi', async () => ({
  ...(await vi.importActual<typeof import('@linearbits/shared/api/adminUsersApi')>(
    '@linearbits/shared/api/adminUsersApi',
  )),
  listAdminUsers: vi.fn(),
  getAdminUser: vi.fn(),
  patchAdminUser: vi.fn(),
}));

vi.mock('./usersApi', async () => {
  const actual = await vi.importActual<typeof import('./usersApi')>('./usersApi');
  return {
    ...actual,
    adjustUserXp: vi.fn(),
    fetchUserActivity: vi.fn(async () => ({ ok: true as const, data: [] })),
    fetchUserSessions: vi.fn(async () => ({ ok: true as const, data: [] })),
  };
});

vi.mock('./erpWorkspacesApi', () => ({
  fetchUserErpWorkspaces: vi.fn(async () => ({ ok: false as const, status: 404, error: '' })),
}));

vi.mock('../billing/usePlanOptions', () => ({
  usePlanOptions: () => ({ planIds: ['free', 'starter', 'pro'], loading: false }),
}));

vi.mock('./CredentialTrustPanel', () => ({
  CredentialTrustPanel: () => <p>Credential trust tools</p>,
}));

const tableRenders = vi.hoisted(() => ({ count: 0 }));
vi.mock('./UsersTable', async () => {
  const actual = await vi.importActual<typeof import('./UsersTable')>('./UsersTable');
  return {
    ...actual,
    UsersTable: (props: ComponentProps<typeof actual.UsersTable>) => {
      tableRenders.count += 1;
      return <actual.UsersTable {...props} />;
    },
  };
});

function makeProfile(id: string, displayName: string, email: string): Profile {
  return {
    id,
    email,
    display_name: displayName,
    avatar_seed: id,
    is_admin: id === 'u1',
    admin_role: id === 'u1' ? 'owner' : '',
    is_anonymous: false,
    xp: 10,
    level: 2,
    plan_id: 'pro',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    account_status: 'active',
  };
}

// Only the platform account can hold the owner role (migration 335).
const ada = makeProfile('u1', 'Ada', 'admin@linearbits.com');
const grace = makeProfile('u2', 'Grace', 'grace@example.com');
let mockProfile: Profile = ada;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

async function findProfileButton(email: string) {
  return screen.findByRole('button', { name: `Open ${email}` });
}

function getProfileButton(email: string) {
  return screen.getByRole('button', { name: `Open ${email}` });
}

function getAccountRow(email: string) {
  const row = getProfileButton(email).closest('tr');
  if (!row) throw new Error(`No account row found for ${email}`);
  return row;
}

async function findAccountRow(email: string) {
  await findProfileButton(email);
  return getAccountRow(email);
}

async function openSecurityFromRow(email: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for ${email}` }));
  const menu = await screen.findByRole('menu', { name: `Actions for ${email}` });
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Security & activity' }));
}

async function findProfileDetailText(text: string) {
  const panel = await screen.findByTestId('panel-profile');
  return within(panel).findByText(text);
}

function getProfileDetailText(text: string) {
  return within(screen.getByTestId('panel-profile')).getByText(text);
}

describe('UsersWorkbench', () => {
  beforeEach(() => {
    mockProfile = ada;
    vi.mocked(listAdminUsers).mockReset();
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [ada, grace], total: 2 });
    vi.mocked(getAdminUser).mockReset();
    vi.mocked(patchAdminUser).mockReset();
    vi.mocked(adjustUserXp).mockReset();
    vi.mocked(downloadCsv).mockClear();
    vi.mocked(copyText).mockClear();
    vi.mocked(recordConsoleExport).mockReset();
    vi.mocked(recordConsoleExport).mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    testRuntime.dispose();
    testRuntime = createTestRuntime();
  });

  it('renders semantic page tabs and an accounts table', async () => {
    renderUsers();
    expect(screen.getByRole('heading', { level: 1, name: 'Accounts' })).toBeTruthy();

    const pageTabs = screen.getByRole('tablist', { name: 'Accounts sections' });
    const accountsTab = within(pageTabs).getByRole('tab', { name: /^Accounts/ });
    const credentialsTab = within(pageTabs).getByRole('tab', { name: 'Credential trust' });
    expect(accountsTab.getAttribute('aria-selected')).toBe('true');
    expect(accountsTab.getAttribute('aria-controls')).toBe('users-page-panel-accounts');
    expect(credentialsTab.getAttribute('aria-selected')).toBe('false');

    const table = await screen.findByRole('table', { name: 'Accounts directory' });
    expect(
      document
        .querySelector('[data-admin-workbench="users"]')
        ?.getAttribute('data-admin-workbench-state'),
    ).toBe('ready');
    expect(table.style.minWidth).toBe('24rem');
    for (const heading of ['User', 'Plan', 'Access', 'Status', 'Progress', 'Joined', 'Actions']) {
      expect(within(table).getByRole('columnheader', { name: heading })).toBeTruthy();
    }
    expect(within(table).getByRole('columnheader', { name: 'Access' }).className).toContain(
      'sm:table-cell',
    );
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByRole('button', { name: 'Open admin@linearbits.com' })).toBeTruthy();
    expect(within(table).getByRole('button', { name: 'Open grace@example.com' })).toBeTruthy();

    fireEvent.click(credentialsTab);
    expect(credentialsTab.getAttribute('aria-selected')).toBe('true');
    expect(await screen.findByText('Credential trust tools')).toBeTruthy();
    expect(screen.getByRole('tabpanel', { name: 'Credential trust' })).toBeTruthy();
  });

  it('keeps the open section in the address', async () => {
    renderUsersAt('/users?section=credentials');
    expect(await screen.findByText('Credential trust tools')).toBeTruthy();

    const pageTabs = screen.getByRole('tablist', { name: 'Accounts sections' });
    fireEvent.click(within(pageTabs).getByRole('tab', { name: /^Accounts/ }));
    await waitFor(() => expect(currentSearch().has('section')).toBe(false));
    fireEvent.click(within(pageTabs).getByRole('tab', { name: 'Credential trust' }));
    await waitFor(() => expect(currentSearch().get('section')).toBe('credentials'));
  });

  it('does not expose credential trust operations to support', async () => {
    mockProfile = { ...ada, id: 'support', is_admin: false, admin_role: 'support' };
    renderUsers();
    await findProfileButton('admin@linearbits.com');

    expect(screen.queryByRole('tab', { name: 'Credential trust' })).toBeNull();
    expect(screen.queryByText('Credential trust tools')).toBeNull();
  });

  it('offers credential trust to a granted admin, matching the server gate', async () => {
    // CanManageUserCredentials is users:manage minus legacy support — not owner-only.
    mockProfile = {
      ...ada,
      id: 'granted',
      is_admin: false,
      admin_role: 'admin',
      admin_modules: { users: 'manage' },
    } as Profile;
    renderUsers();
    await findProfileButton('admin@linearbits.com');

    expect(screen.getByRole('tab', { name: 'Credential trust' })).toBeTruthy();
  });

  it('loads account rows without asking for retired propensity scores', async () => {
    renderUsersAt('/users');
    await findAccountRow('grace@example.com');

    expect(screen.queryByText('High churn risk')).toBeNull();
  });

  it('opens an account from a click anywhere on its row and keeps the workspace tab', async () => {
    vi.mocked(getAdminUser).mockImplementation(async (id: string) => (id === 'u2' ? grace : ada));
    renderUsers();

    const graceRow = await findAccountRow('grace@example.com');
    fireEvent.click(within(graceRow).getByText('Active'));
    const panel = await screen.findByTestId('panel-profile');
    expect(await within(panel).findByRole('heading', { name: 'Grace' })).toBeTruthy();
    expect(graceRow.getAttribute('aria-selected')).toBe('true');

    const securityTab = within(panel).getByRole('tab', { name: 'Security & activity' });
    fireEvent.click(securityTab);
    expect(securityTab.getAttribute('aria-selected')).toBe('true');

    fireEvent.click(within(getAccountRow('admin@linearbits.com')).getByText('Active'));
    expect(await within(panel).findByRole('heading', { name: 'Ada' })).toBeTruthy();
    expect(
      within(panel).getByRole('tab', { name: 'Security & activity' }).getAttribute('aria-selected'),
    ).toBe('true');
    // The workspace is the details surface: each tab explains itself behind an eye.
    expect(
      within(panel).getByRole('button', { name: 'About the Security & activity tab' }),
    ).toBeTruthy();
  });

  it('opens row actions as a menu and routes into the requested detail tab', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    const trigger = await screen.findByRole('button', { name: 'Actions for grace@example.com' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(trigger);

    const menu = screen.getByRole('menu', { name: 'Actions for grace@example.com' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(within(menu).getByRole('menuitem', { name: 'View profile' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Security & activity' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Credential trust' })).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Security & activity' }));

    const detailTabs = await screen.findByRole('tablist', { name: 'Account workspace' });
    expect(
      within(detailTabs).getByRole('tab', { name: 'Profile' }).getAttribute('aria-selected'),
    ).toBe('false');
    expect(
      within(detailTabs)
        .getByRole('tab', { name: 'Security & activity' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByTestId('panel-account')).toBeTruthy();
    expect(screen.queryByRole('menu', { name: 'Actions for grace@example.com' })).toBeNull();
  });

  it('hands account billing work to the Revenue domain with a selected-user deep link', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    await openSecurityFromRow('grace@example.com');
    const accountPanel = within(await screen.findByTestId('panel-account'));
    const billingLink = await accountPanel.findByRole('link', { name: /Open billing/i });

    expect(billingLink.getAttribute('href')).toBe('/admin/billing?open=u2');
    expect(screen.queryByTestId('panel-billing')).toBeNull();
  });

  it('closes a destructive account dialog when the selected user changes', async () => {
    vi.mocked(getAdminUser).mockImplementation(async (id) => (id === ada.id ? ada : grace));
    renderUsers();

    await openSecurityFromRow('grace@example.com');
    fireEvent.click(await screen.findByRole('button', { name: 'Anonymize (GDPR)' }));
    expect(await screen.findByText('Anonymize grace@example.com?')).toBeTruthy();

    fireEvent.click(getProfileButton('admin@linearbits.com'));
    expect(await findProfileDetailText('admin@linearbits.com')).toBeTruthy();
    expect(screen.queryByText('Anonymize grace@example.com?')).toBeNull();
  });

  it('rejects fractional XP instead of silently rounding the account mutation', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    await openSecurityFromRow('grace@example.com');
    const account = within(await screen.findByTestId('panel-account', {}, { timeout: 5000 }));
    fireEvent.change(await account.findByRole('spinbutton', { name: 'XP amount' }), {
      target: { value: '1.5' },
    });
    fireEvent.click(account.getByRole('button', { name: '+XP' }));

    await waitFor(
      () => {
        expect(screen.getByText(/Enter a positive whole XP amount/)).toBeTruthy();
      },
      { timeout: 5000 },
    );
    expect(adjustUserXp).not.toHaveBeenCalled();
  });

  it('links owners to the role and grant editor in Admin Access', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    const row = await findAccountRow('grace@example.com');
    fireEvent.click(within(row).getByRole('button', { name: 'Open grace@example.com' }));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const accessLink = await profilePanel.findByRole('link', {
      name: 'Manage roles and module grants in Admin Access',
    });
    expect(accessLink.getAttribute('href')).toBe('/admin/access');
    expect(profilePanel.queryByRole('combobox', { name: 'Admin role' })).toBeNull();
    expect(patchAdminUser).not.toHaveBeenCalled();
  });

  it('keeps the role link outside the field label and routes it through the guard', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const accessLink = await profilePanel.findByRole('link', {
      name: 'Manage roles and module grants in Admin Access',
    });
    expect(accessLink.closest('label')).toBeNull();

    const nameInput = await profilePanel.findByLabelText('Display name');
    fireEvent.change(nameInput, { target: { value: 'Grace H' } });
    expect(hasAdminUnsavedChanges(testRuntime)).toBe(true);
    fireEvent.click(accessLink);
    expect(await screen.findByRole('dialog', { name: /unsaved/i })).toBeTruthy();
  });

  it('explains that display-name edits need Accounts edit access', async () => {
    mockProfile = { ...ada, id: 'editor', is_admin: false, admin_role: 'editor' };
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const nameInput = (await profilePanel.findByLabelText('Display name')) as HTMLInputElement;
    expect(nameInput.disabled).toBe(true);
    expect(profilePanel.getByText('Requires Accounts edit access')).toBeTruthy();
    const save = profilePanel.getByRole('button', { name: 'Save name' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    expect(save.getAttribute('title')).toBe('Requires Accounts edit access');
  });

  it('makes your own admin role read-only and marks your row in the list', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(ada);
    renderUsers();

    fireEvent.click(await findProfileButton('admin@linearbits.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    expect(await profilePanel.findByText('Platform owner (everything)')).toBeTruthy();
    expect(profilePanel.getByRole('link', { name: /Manage roles and module grants/ })).toBeTruthy();
    expect(profilePanel.queryByRole('combobox', { name: 'Admin role' })).toBeNull();
    expect(within(getAccountRow('admin@linearbits.com')).getByText('you')).toBeTruthy();
  });

  it('holds a display-name edit until it is explicitly saved', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    vi.mocked(patchAdminUser).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...grace, display_name: 'Grace H' },
    });
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const nameInput = await profilePanel.findByLabelText('Display name');
    fireEvent.change(nameInput, { target: { value: 'Grace H' } });
    fireEvent.blur(nameInput);

    // Blur used to write straight to production with no way to abandon it.
    expect(patchAdminUser).not.toHaveBeenCalled();
    expect(profilePanel.getByText('Unsaved — press Save name.')).toBeTruthy();

    fireEvent.click(profilePanel.getByRole('button', { name: 'Save name' }));

    await waitFor(() =>
      expect(patchAdminUser).toHaveBeenCalledWith('u2', { display_name: 'Grace H' }),
    );
    await waitFor(() =>
      expect(
        within(screen.getByTestId('panel-profile')).getByRole('heading', {
          name: 'Grace H',
        }),
      ).toBeTruthy(),
    );
    expect(profilePanel.queryByText('Unsaved — press Save name.')).toBeNull();
  });

  it('registers an unsaved display name with the console dirty guard', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const nameInput = (await profilePanel.findByLabelText('Display name')) as HTMLInputElement;
    // `findBy*` resolves on the paint, which is one flush ahead of the panel's
    // own mount effects — the field already holds the fetched name here, so
    // waiting on its value proves nothing. Settle the commit before typing:
    // a keystroke fired with those effects still queued gets enqueued *before*
    // them, and anything they write to the same state wins. Raising the timeout
    // cannot help — test/setup.ts already allows 5s and the draft is clobbered,
    // not late. Same class as the `findBy*` fix in shell/AdminGate.test.tsx.
    await act(async () => {});
    expect(nameInput.value).toBe('Grace');

    fireEvent.change(nameInput, { target: { value: 'Grace H' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));
    fireEvent.change(nameInput, { target: { value: 'Grace' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('follows the record when a mutation renames the user underneath the field', async () => {
    // The name field only syncs when `detail.display_name` actually moves — the
    // guard that stops the mount run from swallowing a keystroke must not also
    // strand the field on a stale name when the server returns a new one.
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    vi.mocked(patchAdminUser).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...grace, admin_role: 'support', display_name: 'Anonymized user' },
    });
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const nameInput = (await profilePanel.findByLabelText('Display name')) as HTMLInputElement;
    await act(async () => {});
    expect(nameInput.value).toBe('Grace');

    fireEvent.change(nameInput, { target: { value: 'New name' } });
    fireEvent.click(profilePanel.getByRole('button', { name: 'Save name' }));

    await waitFor(() =>
      expect((profilePanel.getByLabelText('Display name') as HTMLInputElement).value).toBe(
        'Anonymized user',
      ),
    );
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('guards a user switch before unmounting an unsaved profile draft', async () => {
    vi.mocked(getAdminUser).mockImplementation(async (id) => (id === ada.id ? ada : grace));
    renderUsers();

    fireEvent.click(await findProfileButton('admin@linearbits.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const nameInput = await profilePanel.findByLabelText('Display name');
    fireEvent.change(nameInput, { target: { value: 'Ada Lovelace' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));

    fireEvent.click(getProfileButton('admin@linearbits.com'));
    let dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Discard unsaved changes?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((profilePanel.getByLabelText('Display name') as HTMLInputElement).value).toBe(
      'Ada Lovelace',
    );

    fireEvent.click(getProfileButton('grace@example.com'));
    dialog = await screen.findByRole('dialog');
    expect(dialog.textContent).toContain('Discard unsaved changes?');
    expect((profilePanel.getByLabelText('Display name') as HTMLInputElement).value).toBe(
      'Ada Lovelace',
    );

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getProfileDetailText('admin@linearbits.com')).toBeTruthy();

    fireEvent.click(getProfileButton('grace@example.com'));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect(await findProfileDetailText('grace@example.com')).toBeTruthy();
  });

  it('shows a scoped admin role for an old admin flag', async () => {
    // A bare legacy flag cannot establish the platform owner (migration 335).
    const legacy = { ...grace, is_admin: true, admin_role: 'superuser' };
    mockProfile = { ...ada, id: 'support', is_admin: false, admin_role: 'support' };
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [legacy], total: 1 });
    vi.mocked(getAdminUser).mockResolvedValue(legacy);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    expect(await profilePanel.findByText('Admin (scoped by the access grid)')).toBeTruthy();
    expect(profilePanel.queryByText('Platform owner (everything)')).toBeNull();
    expect(profilePanel.queryByText('No admin access')).toBeNull();
  });

  it('keeps admin access editing in the Access module', async () => {
    const legacy = { ...grace, is_admin: true, admin_role: 'superuser' };
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [ada, legacy], total: 2 });
    vi.mocked(getAdminUser).mockResolvedValue(legacy);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    expect(await profilePanel.findByText('Admin (scoped by the access grid)')).toBeTruthy();
    expect(profilePanel.queryByRole('combobox', { name: 'Admin role' })).toBeNull();
    expect(profilePanel.getByRole('link', { name: /Manage roles and module grants/ })).toBeTruthy();
  });

  it('announces the account list load instead of showing a bare spinner', async () => {
    const pending = deferred<{ rows: Profile[]; total: number }>();
    vi.mocked(listAdminUsers).mockReturnValue(pending.promise);
    renderUsers();

    const list = within(screen.getByTestId('panel-list'));
    const workbench = document.querySelector('[data-admin-workbench="users"]');
    expect(workbench?.getAttribute('data-admin-workbench-state')).toBe('loading');
    expect(list.getByRole('status').textContent).toContain('Loading accounts…');
    await act(async () => {
      pending.resolve({ rows: [ada], total: 1 });
    });
    await waitFor(() =>
      expect(workbench?.getAttribute('data-admin-workbench-state')).toBe('ready'),
    );
    expect(list.queryByText('Loading accounts…')).toBeNull();
  });

  it('replaces the role editor with read-only context for support operators', async () => {
    mockProfile = { ...ada, id: 'support', is_admin: false, admin_role: 'support' };
    vi.mocked(getAdminUser).mockResolvedValue(ada);
    renderUsers();

    fireEvent.click(await findProfileButton('admin@linearbits.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    expect(await profilePanel.findByText('Platform owner (everything)')).toBeTruthy();
    expect(profilePanel.getByText('Only the platform owner can change roles.')).toBeTruthy();
    expect(profilePanel.queryByRole('combobox')).toBeNull();
    expect(patchAdminUser).not.toHaveBeenCalled();
  });

  it('keeps profile editing read-only with only a users view grant', async () => {
    mockProfile = {
      ...ada,
      id: 'viewer',
      admin_role: 'admin',
      admin_modules: { users: 'view' },
    };
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const nameInput = (await profilePanel.findByLabelText('Display name')) as HTMLInputElement;
    expect(nameInput.disabled).toBe(true);
    expect(
      (profilePanel.getByRole('button', { name: 'Save name' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(profilePanel.queryByRole('link', { name: /Manage roles and module grants/ })).toBeNull();
    expect(patchAdminUser).not.toHaveBeenCalled();
  });

  it('keeps the newest user selected when detail requests resolve out of order', async () => {
    const adaRequest = deferred<Profile | null>();
    const graceRequest = deferred<Profile | null>();
    vi.mocked(getAdminUser).mockImplementation((id) =>
      id === ada.id ? adaRequest.promise : graceRequest.promise,
    );
    renderUsers();

    fireEvent.click(await findProfileButton('admin@linearbits.com'));
    fireEvent.click(getProfileButton('grace@example.com'));
    expect(within(screen.getByTestId('panel-profile')).getByText('Loading user…')).toBeTruthy();

    await act(async () => {
      graceRequest.resolve(grace);
      await graceRequest.promise;
    });
    expect(await findProfileDetailText('grace@example.com')).toBeTruthy();

    await act(async () => {
      adaRequest.resolve(ada);
      await adaRequest.promise;
    });
    expect(getProfileDetailText('grace@example.com')).toBeTruthy();
    expect(
      within(screen.getByTestId('panel-profile')).queryByText('admin@linearbits.com'),
    ).toBeNull();
  });

  it('chips each operator with their real admin role and filters on any of them', async () => {
    const supportOp: Profile = {
      ...makeProfile('u3', 'Ops', 'ops@example.com'),
      is_admin: false,
      admin_role: 'support',
    };
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [ada, grace, supportOp], total: 3 });
    renderUsers();

    // is_admin=false + admin_role=support must not read as "admin" or as nothing.
    const opsRow = await findAccountRow('ops@example.com');
    expect(within(opsRow).getByText('support')).toBeTruthy();
    expect(within(getAccountRow('admin@linearbits.com')).getByText('owner')).toBeTruthy();
    expect(
      within(getAccountRow('grace@example.com')).queryByText(/^(owner|admin|support|editor)$/),
    ).toBeNull();

    // The filter returns every operator with a role, not just is_admin rows.
    const filtersTrigger = screen.getByRole('button', { name: 'Filters' });
    expect(filtersTrigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(filtersTrigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(filtersTrigger);
    const filters = screen.getByRole('dialog', { name: 'Account filters' });
    expect(filtersTrigger.getAttribute('aria-expanded')).toBe('true');
    expect(within(filters).getByLabelText('Plan')).toBeTruthy();
    expect(within(filters).getByLabelText('Account status')).toBeTruthy();
    fireEvent.click(within(filters).getByLabelText('Admins & staff'));
    fireEvent.click(within(filters).getByRole('button', { name: 'Apply filters' }));
    await waitFor(() =>
      expect(listAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ is_admin: true })),
    );
    expect(screen.queryByRole('dialog', { name: 'Account filters' })).toBeNull();
  });

  it('applies filters on Enter and drops them all on Clear', async () => {
    renderUsers();
    await findProfileButton('admin@linearbits.com');

    const emailInput = screen.getByLabelText('Search accounts');
    fireEvent.change(emailInput, { target: { value: 'ada@' } });
    fireEvent.submit(emailInput.closest('form')!);

    await waitFor(() =>
      expect(listAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'ada@' })),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));

    // The setters have not flushed when Clear runs, so the applied filter must
    // come from explicit empties — not from the still-stale input state.
    await waitFor(() => {
      const last = vi.mocked(listAdminUsers).mock.calls.at(-1)![0];
      expect(last).not.toHaveProperty('q');
    });
    expect((emailInput as HTMLInputElement).value).toBe('');
  });

  it('types into the email filter without re-rendering the accounts table', async () => {
    renderUsers();
    await findProfileButton('admin@linearbits.com');
    const settled = tableRenders.count;

    const emailInput = screen.getByLabelText('Search accounts');
    for (const value of ['a', 'ad', 'ada', 'ada@']) {
      fireEvent.change(emailInput, { target: { value } });
    }
    expect((emailInput as HTMLInputElement).value).toBe('ada@');
    expect(tableRenders.count).toBe(settled);

    fireEvent.submit(emailInput.closest('form')!);
    expect(await screen.findByText('search “ada@”')).toBeTruthy();
    expect(tableRenders.count).toBeGreaterThan(settled);
  });

  it('keeps unapplied filter drafts across a trip to the Credential trust tab', async () => {
    renderUsers();
    await findProfileButton('admin@linearbits.com');
    expect(listAdminUsers).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByLabelText('Search accounts'), { target: { value: 'ada@' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    let filters = screen.getByRole('dialog', { name: 'Account filters' });
    fireEvent.change(within(filters).getByLabelText('Account status'), {
      target: { value: 'suspended' },
    });
    fireEvent.click(within(filters).getByLabelText('Admins & staff'));

    const pageTabs = screen.getByRole('tablist', { name: 'Accounts sections' });
    fireEvent.click(within(pageTabs).getByRole('tab', { name: 'Credential trust' }));
    expect(await screen.findByText('Credential trust tools')).toBeTruthy();
    expect(screen.queryByLabelText('Search accounts')).toBeNull();
    fireEvent.click(within(pageTabs).getByRole('tab', { name: /^Accounts/ }));

    expect((screen.getByLabelText('Search accounts') as HTMLInputElement).value).toBe('ada@');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    filters = screen.getByRole('dialog', { name: 'Account filters' });
    expect((within(filters).getByLabelText('Account status') as HTMLSelectElement).value).toBe(
      'suspended',
    );
    expect((within(filters).getByLabelText('Admins & staff') as HTMLInputElement).checked).toBe(
      true,
    );
    expect(listAdminUsers).toHaveBeenCalledTimes(1);

    // Clear drops the remembered drafts with the applied filters, so a later
    // remount starts empty rather than resurrecting them.
    fireEvent.click(within(filters).getByRole('button', { name: 'Clear' }));
    fireEvent.click(within(pageTabs).getByRole('tab', { name: 'Credential trust' }));
    expect(await screen.findByText('Credential trust tools')).toBeTruthy();
    fireEvent.click(within(pageTabs).getByRole('tab', { name: /^Accounts/ }));
    expect((screen.getByLabelText('Search accounts') as HTMLInputElement).value).toBe('');
  });

  it('filters suspended accounts and marks them in the list', async () => {
    const suspended = {
      ...grace,
      account_status: 'suspended' as const,
      suspension_reason: 'Security review',
    };
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [suspended], total: 1 });
    renderUsers();

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const filters = screen.getByRole('dialog', { name: 'Account filters' });
    const status = within(filters).getByLabelText('Account status');
    fireEvent.change(status, { target: { value: 'suspended' } });
    fireEvent.click(within(filters).getByRole('button', { name: 'Apply filters' }));

    await waitFor(() =>
      expect(listAdminUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ account_status: 'suspended' }),
      ),
    );
    expect(within(await findAccountRow('grace@example.com')).getByText('Suspended')).toBeTruthy();
  });

  it('keeps a manually selected user after arriving via the ?open deep link', async () => {
    vi.mocked(getAdminUser).mockImplementation(async (id) => (id === ada.id ? ada : grace));

    render(
      <MemoryRouter initialEntries={['/users?open=u1']}>
        <ToastProvider>
          <UsersWorkbench />
        </ToastProvider>
      </MemoryRouter>,
    );

    // Deep link opens Ada.
    expect(await findProfileDetailText('admin@linearbits.com')).toBeTruthy();

    // Manually pick Grace; the never-cleared ?open=u1 must not revert the selection.
    fireEvent.click(await findProfileButton('grace@example.com'));
    expect(await findProfileDetailText('grace@example.com')).toBeTruthy();

    await act(async () => {
      await Promise.resolve();
    });
    expect(getProfileDetailText('grace@example.com')).toBeTruthy();
    expect(
      within(screen.getByTestId('panel-profile')).queryByText('admin@linearbits.com'),
    ).toBeNull();
  });

  it('offers a retry when the account list fails to load', async () => {
    vi.mocked(listAdminUsers).mockRejectedValueOnce(new Error('Users are offline'));
    renderUsers();

    const alert = await screen.findByRole('alert');
    expect(
      document
        .querySelector('[data-admin-workbench="users"]')
        ?.getAttribute('data-admin-workbench-state'),
    ).toBe('error');
    expect(alert.textContent).toContain('Users are offline');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(listAdminUsers).toHaveBeenCalledTimes(2));
    expect(await findProfileButton('admin@linearbits.com')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('returns to the last available page when refreshed results shrink', async () => {
    let shrunk = false;
    vi.mocked(listAdminUsers).mockImplementation(async (params) =>
      params?.start === 50
        ? shrunk
          ? { rows: [], total: 49 }
          : { rows: [grace], total: 51 }
        : { rows: [ada], total: shrunk ? 49 : 51 },
    );
    renderUsers();
    await findProfileButton('admin@linearbits.com');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(screen.getByText(/Page 2 of 2/)).toBeTruthy());
    await findProfileButton('grace@example.com');

    shrunk = true;
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(screen.getByText(/Page 1 of 1/)).toBeTruthy());
    expect(await findProfileButton('admin@linearbits.com')).toBeTruthy();
    expect(listAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ start: 0 }));
  });

  it('retries a failed account detail read from the panel that reported it', async () => {
    vi.mocked(getAdminUser)
      .mockRejectedValueOnce(new Error('User read failed'))
      .mockResolvedValue(grace);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    expect(await profilePanel.findByText('User read failed')).toBeTruthy();

    fireEvent.click(profilePanel.getByRole('button', { name: 'Retry' }));

    expect(await findProfileDetailText('grace@example.com')).toBeTruthy();
  });

  it('refreshes the list and the open account from the console bar', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    await waitFor(() => expect(getAdminUser).toHaveBeenCalledTimes(1));

    // The "Detail" preset has no filters panel, so Apply is not a refresh path.
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));

    await waitFor(() => expect(listAdminUsers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(getAdminUser).toHaveBeenCalledTimes(2));
  });

  it('guards refresh before replacing an unsaved profile draft', async () => {
    vi.mocked(getAdminUser).mockResolvedValue(grace);
    renderUsers();

    fireEvent.click(await findProfileButton('grace@example.com'));
    const profilePanel = within(screen.getByTestId('panel-profile'));
    const nameInput = await profilePanel.findByLabelText('Display name');
    fireEvent.change(nameInput, { target: { value: 'Grace Hopper' } });
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    let dialog = await screen.findByRole('dialog');
    expect(listAdminUsers).toHaveBeenCalledTimes(1);
    expect(getAdminUser).toHaveBeenCalledTimes(1);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((profilePanel.getByLabelText('Display name') as HTMLInputElement).value).toBe(
      'Grace Hopper',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));

    await waitFor(() => expect(listAdminUsers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(getAdminUser).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect((profilePanel.getByLabelText('Display name') as HTMLInputElement).value).toBe('Grace'),
    );
    await waitFor(() => expect(hasAdminUnsavedChanges(testRuntime)).toBe(false));
  });

  it('separates an empty account list from a filter miss and clears the filter in place', async () => {
    vi.mocked(listAdminUsers).mockResolvedValue({ rows: [], total: 0 });
    renderUsers();

    expect(await screen.findByText('No accounts yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();

    fireEvent.change(screen.getByLabelText('Search accounts'), {
      target: { value: 'nobody@' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByText('No accounts match search “nobody@”.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => {
      const last = vi.mocked(listAdminUsers).mock.calls.at(-1)![0];
      expect(last).not.toHaveProperty('q');
    });
    expect(await screen.findByText('No accounts yet.')).toBeTruthy();
  });
  describe('URL state', () => {
    it('seeds the list request from the URL', async () => {
      renderUsersAt(
        '/users?q=ada&plan=pro&status=suspended&staff=1&joined_after=2026-01-01&joined_before=2026-02-01&sort=email&dir=desc&page=2',
      );
      await waitFor(() =>
        expect(listAdminUsers).toHaveBeenCalledWith({
          start: 50,
          end: 100,
          q: 'ada',
          plan_id: 'pro',
          account_status: 'suspended',
          is_admin: true,
          joined_after: '2026-01-01',
          joined_before: '2026-02-01',
          sort: 'email',
          dir: 'desc',
        }),
      );
      expect((screen.getByLabelText('Search accounts') as HTMLInputElement).value).toBe('ada');
      expect((screen.getByLabelText('Sort accounts') as HTMLSelectElement).value).toBe(
        'email:desc',
      );
    });

    it('writes applied filters and the date range into the URL and resets the page', async () => {
      renderUsersAt('/users?page=3');
      await findProfileButton('admin@linearbits.com');
      fireEvent.change(screen.getByLabelText('Search accounts'), { target: { value: 'grace' } });
      fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
      const filters = screen.getByRole('dialog', { name: 'Account filters' });
      fireEvent.change(within(filters).getByLabelText('Joined from'), {
        target: { value: '2026-03-01' },
      });
      fireEvent.change(within(filters).getByLabelText('Joined through'), {
        target: { value: '2026-03-31' },
      });
      fireEvent.click(within(filters).getByRole('button', { name: 'Apply filters' }));
      await waitFor(() => expect(currentSearch().get('q')).toBe('grace'));
      expect(currentSearch().get('joined_after')).toBe('2026-03-01');
      expect(currentSearch().get('joined_before')).toBe('2026-03-31');
      expect(currentSearch().has('page')).toBe(false);
      await waitFor(() =>
        expect(listAdminUsers).toHaveBeenLastCalledWith(
          expect.objectContaining({
            start: 0,
            q: 'grace',
            joined_after: '2026-03-01',
            joined_before: '2026-03-31',
          }),
        ),
      );
      expect(screen.getByText(/joined 2026-03-01 – 2026-03-31/)).toBeTruthy();
    });

    it('applies a new filter with one request and re-runs an unchanged one', async () => {
      renderUsersAt('/users');
      await findProfileButton('admin@linearbits.com');
      expect(listAdminUsers).toHaveBeenCalledTimes(1);
      fireEvent.change(screen.getByLabelText('Search accounts'), { target: { value: 'grace' } });
      fireEvent.click(screen.getByRole('button', { name: 'Search' }));
      await waitFor(() => expect(listAdminUsers).toHaveBeenCalledTimes(2));
      expect(listAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'grace' }));
      await act(async () => {
        await Promise.resolve();
      });
      expect(listAdminUsers).toHaveBeenCalledTimes(2);

      fireEvent.click(screen.getByRole('button', { name: 'Search' }));
      await waitFor(() => expect(listAdminUsers).toHaveBeenCalledTimes(3));
      expect(listAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'grace' }));
    });

    it('refuses an inverted signup range', async () => {
      renderUsersAt('/users');
      await findProfileButton('admin@linearbits.com');
      fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
      const filters = screen.getByRole('dialog', { name: 'Account filters' });
      fireEvent.change(within(filters).getByLabelText('Joined from'), {
        target: { value: '2026-05-01' },
      });
      fireEvent.change(within(filters).getByLabelText('Joined through'), {
        target: { value: '2026-04-01' },
      });
      expect(within(filters).getByRole('alert').textContent).toContain('after the end date');
      expect(
        (within(filters).getByRole('button', { name: 'Apply filters' }) as HTMLButtonElement)
          .disabled,
      ).toBe(true);
    });

    it('sorts on the server from the sort menu and the column headers', async () => {
      renderUsersAt('/users');
      await findProfileButton('admin@linearbits.com');
      fireEvent.change(screen.getByLabelText('Sort accounts'), {
        target: { value: 'display_name:asc' },
      });
      await waitFor(() => expect(currentSearch().get('sort')).toBe('display_name'));
      await waitFor(() =>
        expect(listAdminUsers).toHaveBeenLastCalledWith(
          expect.objectContaining({ sort: 'display_name', dir: 'asc' }),
        ),
      );
      const table = await screen.findByRole('table', { name: 'Accounts directory' });
      const userHeader = within(table).getByRole('columnheader', { name: 'User' });
      expect(userHeader.getAttribute('aria-sort')).toBe('ascending');
      fireEvent.click(within(userHeader).getByRole('button'));
      await waitFor(() => expect(currentSearch().get('dir')).toBe('desc'));
      // The table remounts after each server load, so it is looked up again.
      const reloaded = await screen.findByRole('table', { name: 'Accounts directory' });
      const descending = within(reloaded).getByRole('columnheader', { name: 'User' });
      expect(descending.getAttribute('aria-sort')).toBe('descending');
      fireEvent.click(within(descending).getByRole('button'));
      await waitFor(() => expect(currentSearch().has('sort')).toBe(false));
      await waitFor(() =>
        expect(vi.mocked(listAdminUsers).mock.calls.at(-1)![0]).not.toHaveProperty('sort'),
      );
    });

    it('records the open account as ?open= and follows a later deep link', async () => {
      vi.mocked(getAdminUser).mockImplementation(async (id) => (id === ada.id ? ada : grace));
      renderUsersAt('/users?q=a');
      fireEvent.click(await findProfileButton('grace@example.com'));
      await waitFor(() => expect(currentSearch().get('open')).toBe('u2'));
      expect(currentSearch().get('q')).toBe('a');
      expect(await findProfileDetailText('grace@example.com')).toBeTruthy();
      // Opening an account does not refetch the list.
      expect(listAdminUsers).toHaveBeenCalledTimes(1);
      expect(getAdminUser).toHaveBeenCalledTimes(1);
    });
  });

  describe('export and selection', () => {
    it('exports the current filter by walking pages', async () => {
      const many = Array.from({ length: 250 }, (_, i) =>
        makeProfile(`p${i}`, `User ${i}`, `user${i}@example.com`),
      );
      vi.mocked(listAdminUsers).mockImplementation(async (params) => ({
        rows: many.slice(params?.start ?? 0, params?.end ?? 50),
        total: many.length,
      }));
      renderUsersAt('/users?plan=pro');
      await findProfileButton('user0@example.com');
      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
      await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
      const [name, columns, rows] = vi.mocked(downloadCsv).mock.calls[0]!;
      expect(name).toBe('accounts');
      expect(columns.map((c) => c.header)).toContain('email');
      expect(rows).toHaveLength(250);
      expect(listAdminUsers).toHaveBeenCalledWith(
        expect.objectContaining({ plan_id: 'pro', start: 200, end: 400 }),
      );
      expect(await screen.findByText('Exported 250 accounts')).toBeTruthy();
      expect(recordConsoleExport).toHaveBeenCalledWith(
        'accounts',
        250,
        expect.objectContaining({ plan_id: 'pro' }),
      );
      expect(vi.mocked(recordConsoleExport).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(downloadCsv).mock.invocationCallOrder[0]!,
      );
    });

    it('builds no file when the export cannot be audited', async () => {
      vi.mocked(recordConsoleExport).mockRejectedValue(new Error('audit write failed'));
      renderUsersAt('/users');
      await findProfileButton('admin@linearbits.com');
      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
      expect(await screen.findByText('audit write failed')).toBeTruthy();
      expect(downloadCsv).not.toHaveBeenCalled();

      fireEvent.click(
        within(getAccountRow('grace@example.com')).getByRole('checkbox', {
          name: /^Select row .*grace@example\.com/,
        }),
      );
      fireEvent.click(screen.getByRole('button', { name: 'Export selected' }));
      await waitFor(() => expect(recordConsoleExport).toHaveBeenCalledTimes(2));
      expect(recordConsoleExport).toHaveBeenLastCalledWith('accounts', 1, { selection: true });
      expect(downloadCsv).not.toHaveBeenCalled();
    });

    it('exports and copies only the selected rows', async () => {
      renderUsersAt('/users');
      await findProfileButton('admin@linearbits.com');
      fireEvent.click(
        within(getAccountRow('grace@example.com')).getByRole('checkbox', {
          name: /^Select row .*grace@example\.com/,
        }),
      );
      const toolbar = screen.getByRole('toolbar', { name: 'Selected accounts' });
      expect(toolbar.textContent).toContain('1 selected');

      fireEvent.click(within(toolbar).getByRole('button', { name: 'Export selected' }));
      await waitFor(() =>
        expect(downloadCsv).toHaveBeenCalledWith('accounts-selected', expect.any(Array), [grace]),
      );
      expect(recordConsoleExport).toHaveBeenCalledWith('accounts', 1, { selection: true });

      fireEvent.click(within(toolbar).getByRole('button', { name: 'Copy emails' }));
      await waitFor(() => expect(copyText).toHaveBeenCalledWith('grace@example.com'));
      expect(await screen.findByText('Copied 1 emails')).toBeTruthy();

      fireEvent.click(within(toolbar).getByRole('button', { name: 'Clear selection' }));
      expect(screen.queryByRole('toolbar', { name: 'Selected accounts' })).toBeNull();
    });
  });
});
