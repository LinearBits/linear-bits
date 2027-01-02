/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  profile: {
    id: 'admin-1',
    email: 'admin@linearbits.com',
    is_admin: true,
    admin_role: 'owner',
  } as Record<string, unknown>,
  signOut: vi.fn(),
  toggleTheme: vi.fn(),
}));

vi.mock('./adminAuth', () => ({
  useAuth: () => ({
    profile: mocks.profile,
    signOut: mocks.signOut,
  }),
}));

vi.mock('./useTheme', () => ({
  useTheme: () => ({
    dark: false,
    toggle: mocks.toggleTheme,
  }),
}));

vi.mock('./CommandPalette', () => ({
  CommandPalette: () => null,
  openAdminCommandPalette: vi.fn(),
}));

// The real launcher is the ERP suite's lazy chunk; the console only decides how leaving works.
vi.mock('@/shell/chrome/AppLauncherSlot', () => ({
  AppLauncherSlot: ({ onOpen }: { onOpen?: (href: string) => void }) => (
    <button
      tabIndex={0}
      type="button"
      data-testid="app-launcher"
      onClick={() => onOpen?.('/learn')}
    />
  ),
}));

import { AdminShell } from './AdminShell';
import { ToastProvider } from './ToastProvider';
import { useUnsavedChangesWarning } from './forms/adminFormUi';

function DirtyCanvas({ label }: { label: string }) {
  useUnsavedChangesWarning(true);
  return <div>{label}</div>;
}

function renderShell(
  path: '/' | '/content' | '/users' | '/feedback',
  options: { dirty?: boolean; state?: unknown } = {},
) {
  const canvas = (label: string) =>
    options.dirty ? <DirtyCanvas label={label} /> : <div>{label}</div>;
  const fullPath = path === '/' ? '/admin' : `/admin${path}`;
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[{ pathname: fullPath, state: options.state ?? null }]}>
        <main aria-label="Admin console">
          <Routes>
            <Route path="/admin" element={<AdminShell />}>
              <Route index element={canvas('Launcher canvas')} />
              <Route path="content" element={canvas('Content canvas')} />
              <Route path="users" element={canvas('Users canvas')} />
              <Route
                path="feedback"
                element={
                  <div>
                    Feedback canvas
                    <input aria-label="Feedback filter" />
                  </div>
                }
              />
            </Route>
          </Routes>
        </main>
      </MemoryRouter>
    </ToastProvider>,
  );
}

function signOutFromAccountMenu() {
  fireEvent.click(screen.getByRole('button', { name: /Account and settings/ }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Sign out' }));
}

describe('AdminShell', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.profile = {
      id: 'admin-1',
      email: 'admin@linearbits.com',
      is_admin: true,
      admin_role: 'owner',
    };
    vi.clearAllMocks();
  });

  afterEach(() => cleanup());

  // The launcher is exactly where an operator picks a module, and it was the
  // one route that hid the module list.
  it('keeps the module sidebar mounted on the launcher route in hover-expandable mode by default', () => {
    renderShell('/');

    const navigation = screen.getByRole('navigation', { name: 'Admin modules' });
    const sidebar = navigation.closest('aside');
    expect(sidebar?.className).toContain('admin-sidebar--persistent');
    expect(sidebar?.getAttribute('data-behavior')).toBe('expandable');
    expect(sidebar?.getAttribute('data-rail')).toBe('true');
    expect(
      within(screen.getByRole('banner')).getByRole('button', {
        name: /Search modules and records/,
      }),
    ).toBeTruthy();
    expect(screen.getByRole('banner').textContent).toContain('Admin');
    expect(screen.getByRole('banner').textContent).toContain('Home');
    expect(screen.getByText('Launcher canvas')).toBeTruthy();

    // Pinning Expanded switches to full compact rows.
    fireEvent.click(screen.getByRole('button', { name: 'Sidebar control' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Expanded/ }));
    expect(sidebar?.getAttribute('data-rail')).toBe('false');
    expect(within(navigation).getByRole('link', { name: 'Content Studio' }).className).toContain(
      'min-h-[var(--studio-row-h',
    );
  });

  it('shows the active module breadcrumb in the header and routes through the sidebar', () => {
    renderShell('/content');

    expect(screen.queryByRole('button', { name: /Admin sections/i })).toBeNull();
    expect(screen.getByRole('banner').textContent).toContain('Content Studio');

    const navigation = screen.getByRole('navigation', { name: 'Admin modules' });
    fireEvent.click(within(navigation).getByRole('link', { name: 'Home' }));
    expect(screen.getByText('Launcher canvas')).toBeTruthy();
    expect(screen.getByRole('banner').textContent).toContain('Home');
    expect(screen.queryByRole('button', { name: /Admin sections/i })).toBeNull();
  });

  it('keeps the header free of recent-module quick actions and moves Recent into the sidebar', () => {
    renderShell('/content');
    expect(
      within(screen.getByRole('banner')).queryByRole('group', { name: 'Quick actions' }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: /focus timer/i })).toBeNull();

    const navigation = screen.getByRole('navigation', { name: 'Admin modules' });
    fireEvent.click(within(navigation).getByRole('link', { name: 'Home' }));
    const recent = within(navigation).getByRole('region', { name: 'Recent' });
    expect(within(recent).getByRole('link', { name: 'Content Studio' }).getAttribute('href')).toBe(
      '/admin/content',
    );
  });

  it('pins the active module from the breadcrumb and shows filter match count with Escape clear', () => {
    localStorage.clear();
    try {
      renderShell('/content');
      const pin = within(screen.getByRole('banner')).getByRole('button', {
        name: 'Pin Content Studio to sidebar',
      });
      expect(pin.getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(pin);
      expect(
        within(screen.getByRole('banner'))
          .getByRole('button', { name: 'Unpin Content Studio from sidebar' })
          .getAttribute('aria-pressed'),
      ).toBe('true');

      const navigation = screen.getByRole('navigation', { name: 'Admin modules' });
      const pinned = within(navigation).getByRole('region', { name: 'Pinned' });
      expect(within(pinned).getByRole('link', { name: 'Content Studio' })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Sidebar control' }));
      fireEvent.click(screen.getByRole('menuitemradio', { name: /Expanded/ }));

      const filter = screen.getByRole<HTMLInputElement>('searchbox', {
        name: 'Filter admin modules',
      });
      fireEvent.change(filter, { target: { value: 'content' } });
      expect(screen.getByRole('status', { name: '1 matching module' }).textContent).toBe('1');
      fireEvent.keyDown(filter, { key: 'Escape' });
      expect(filter.value).toBe('');
      fireEvent.click(
        within(screen.getByRole('banner')).getByRole('button', {
          name: 'Unpin Content Studio from sidebar',
        }),
      );
    } finally {
      localStorage.clear();
    }
  });

  it('shows launcher and overview destinations on a module route for admins', () => {
    renderShell('/content');

    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/admin');
    expect(screen.getByRole('link', { name: 'Operations overview' }).getAttribute('href')).toBe(
      '/admin/overview',
    );
  });

  it('opens the mobile navigation as a modal dialog and restores focus after Escape', () => {
    renderShell('/content');
    const trigger = screen.getByRole('button', { name: 'Open navigation' });
    trigger.focus();

    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(within(dialog).getByRole('link', { name: 'Content Studio' }).className).toContain(
      'min-h-[var(--studio-row-h',
    );
    expect(within(dialog).getByRole('searchbox', { name: 'Filter admin modules' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: /Search modules and records/ })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Dismiss navigation' }).className).toContain(
      'size-11',
    );

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('moves focus between navigation controls when the viewport changes', async () => {
    let wide = false;
    const breakpoint = new EventTarget() as MediaQueryList;
    Object.defineProperty(breakpoint, 'matches', { get: () => wide });
    const realMatchMedia = window.matchMedia.bind(window);
    const matchMedia = vi
      .spyOn(window, 'matchMedia')
      .mockImplementation((query) =>
        query === '(min-width: 64rem)' ? breakpoint : realMatchMedia(query),
      );

    try {
      renderShell('/content');
      const drawerTrigger = screen.getByRole('button', { name: 'Open navigation' });
      drawerTrigger.focus();
      fireEvent.click(drawerTrigger);
      expect(screen.getByRole('dialog')).toBeTruthy();

      wide = true;
      act(() => {
        breakpoint.dispatchEvent(new Event('change'));
      });
      await waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('button', { name: 'Sidebar control' }),
        ),
      );
      expect(screen.queryByRole('dialog')).toBeNull();

      screen.getByRole('link', { name: 'Content Studio' }).focus();
      wide = false;
      act(() => {
        breakpoint.dispatchEvent(new Event('change'));
      });
      await waitFor(() => expect(document.activeElement).toBe(drawerTrigger));
    } finally {
      matchMedia.mockRestore();
    }
  });

  // `beforeunload` never fires for the console's own router: switching modules
  // unmounts the editor in place, which is how an operator actually loses edits.
  it('confirms before leaving a module with unsaved changes', () => {
    renderShell('/content', { dirty: true });

    fireEvent.click(screen.getByRole('link', { name: 'Accounts' }));

    const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
    expect(screen.getByText('Content canvas')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Content canvas')).toBeTruthy();

    fireEvent.click(screen.getByRole('link', { name: 'Accounts' }));
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Discard unsaved changes?' })).getByRole('button', {
        name: 'Discard changes',
      }),
    );
    expect(screen.getByText('Users canvas')).toBeTruthy();
  });

  it('asks about unsaved changes before the app launcher leaves the console', () => {
    renderShell('/content', { dirty: true });

    const launcher = screen.getByTestId('app-launcher');
    expect(screen.getByRole('banner').contains(launcher)).toBe(true);
    fireEvent.click(launcher);

    const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Content canvas')).toBeTruthy();
  });

  // Cancelling the discard is the whole point of the dialog, and the drawer the
  // operator was navigating from used to be gone by the time it appeared.
  it('keeps the mobile drawer open when the discard confirm is cancelled', () => {
    renderShell('/content', { dirty: true });
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));

    const drawer = screen.getByRole('dialog', { name: 'Admin navigation' });
    fireEvent.click(within(drawer).getByRole('link', { name: 'Accounts' }));

    const confirm = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));

    expect(screen.getByRole('dialog', { name: 'Admin navigation' })).toBeTruthy();
    expect(screen.getByText('Content canvas')).toBeTruthy();
  });

  it('closes the mobile drawer when a clean click navigates', () => {
    renderShell('/content');
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));

    const drawer = screen.getByRole('dialog', { name: 'Admin navigation' });
    fireEvent.click(within(drawer).getByRole('link', { name: 'Accounts' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Users canvas')).toBeTruthy();
  });

  // Signing out clears the session in place: no route change for the link guard
  // to see, and no document unload for `beforeunload` to catch, so a dirty Pages
  // draft used to die unprompted.
  it('confirms before signing out of a module with unsaved changes', () => {
    renderShell('/content', { dirty: true });

    signOutFromAccountMenu();

    const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
    expect(mocks.signOut).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(mocks.signOut).not.toHaveBeenCalled();

    signOutFromAccountMenu();
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Discard unsaved changes?' })).getByRole('button', {
        name: 'Discard changes',
      }),
    );
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  it('signs out straight away when nothing is dirty', () => {
    renderShell('/content');

    signOutFromAccountMenu();

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });

  // The handler used to live in the launcher, so ⌥digit did nothing once a
  // module was open — and the eleventh module onward never had a key.
  it('opens the Nth visible module with Alt+digit from any route', () => {
    renderShell('/content');

    fireEvent.keyDown(window, { key: '5', code: 'Digit5' });
    expect(screen.getByText('Content canvas')).toBeTruthy();

    // Keys count down the sidebar: Content, Pages, Interview, Jobs, Feedback, Community, Accounts.
    fireEvent.keyDown(window, { key: '7', code: 'Digit7', altKey: true });
    expect(screen.getByText('Users canvas')).toBeTruthy();

    fireEvent.keyDown(window, { key: '1', code: 'Digit1', altKey: true });
    expect(screen.getByText('Content canvas')).toBeTruthy();
  });

  it('confirms an Alt+digit jump away from unsaved changes', () => {
    renderShell('/content', { dirty: true });

    fireEvent.keyDown(window, { key: '7', code: 'Digit7', altKey: true });
    const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
    expect(screen.getByText('Content canvas')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    expect(screen.getByText('Users canvas')).toBeTruthy();
  });

  it('gives support only the keys for the modules it can open', () => {
    mocks.profile = { ...mocks.profile, id: 'support-1', is_admin: false, admin_role: 'support' };
    renderShell('/');

    // Support opens Feedback, Community and Accounts, never Revenue: ⌥3 is Accounts and ⌥5 is nothing.
    fireEvent.keyDown(window, { key: '5', code: 'Digit5', altKey: true });
    expect(screen.getByText('Launcher canvas')).toBeTruthy();
    fireEvent.keyDown(window, { key: '3', code: 'Digit3', altKey: true });
    expect(screen.getByText('Users canvas')).toBeTruthy();
  });

  it('navigates straight through when nothing is dirty', () => {
    renderShell('/content');

    fireEvent.click(screen.getByRole('link', { name: 'Accounts' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Users canvas')).toBeTruthy();
  });

  // A guard redirect is otherwise silent, so a stale bookmark, a removed module
  // and an insufficient role all look identical from the launcher.
  it('announces the reason a guard redirected the operator', async () => {
    renderShell('/', { state: { adminNotice: 'Site Config is not available for your role.' } });

    await waitFor(() =>
      expect(screen.getByText('Site Config is not available for your role.')).toBeTruthy(),
    );
  });

  // `ModuleLauncher` only records the modules opened from its own grid, so a
  // sidebar link or a ⌘K jump left the Resume card pointing somewhere else.
  it('records the module it lands on, however the operator got there', () => {
    localStorage.clear();
    const key = 'linear-pad.admin.launcher.v2.admin-1';

    renderShell('/content');
    expect(JSON.parse(localStorage.getItem(key)!).recent).toEqual(['content']);

    cleanup();
    renderShell('/users');
    expect(JSON.parse(localStorage.getItem(key)!).recent).toEqual(['users', 'content']);
  });

  // The route guard bounces a module the operator cannot open; recording the
  // bounce pushed a module they can use off the five-entry list.
  it('does not record a module the operator cannot open', () => {
    localStorage.clear();
    mocks.profile = {
      id: 'editor-1',
      email: 'editor@example.com',
      is_admin: false,
      admin_role: 'editor',
    };

    renderShell('/users');

    expect(localStorage.getItem('linear-pad.admin.launcher.v2.editor-1')).toBeNull();
  });

  it('records nothing for a route that is not a module', () => {
    localStorage.clear();

    renderShell('/');

    expect(localStorage.getItem('linear-pad.admin.launcher.v2.admin-1')).toBeNull();
  });

  it('restores the document title when the console unmounts', () => {
    document.title = 'LinearBits';
    const view = renderShell('/content');
    expect(document.title).toBe('Content Studio · LinearBits Admin');

    view.unmount();
    expect(document.title).toBe('LinearBits');
  });

  it('does not expose Operations overview to support users', () => {
    mocks.profile = {
      id: 'support-1',
      email: 'support@example.com',
      is_admin: false,
      admin_role: 'support',
    };

    renderShell('/users');

    expect(screen.queryByRole('link', { name: 'Operations overview' })).toBeNull();
  });

  it('labels the environment in the shared header and the drawer', () => {
    renderShell('/content');

    const header = screen.getByRole('banner');
    expect(header.querySelector('[data-environment="local"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(screen.getByRole('dialog').querySelector('[data-environment="local"]')).toBeTruthy();
  });

  it('switches sidebar modes from the bottom Sidebar control menu and remembers them', () => {
    localStorage.clear();
    renderShell('/content');

    const navigation = () => screen.getByRole('navigation', { name: 'Admin modules' });
    const aside = () => navigation().closest('aside')!;

    fireEvent.click(screen.getByRole('button', { name: 'Sidebar control' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Collapsed/ }));
    expect(aside().getAttribute('data-rail')).toBe('true');
    expect(aside().getAttribute('data-behavior')).toBe('closed');
    const link = within(navigation()).getByRole('link', { name: 'Content Studio' });
    expect(link.textContent).toContain('Content Studio');
    expect(localStorage.getItem('linear-pad.admin.sidebar.behavior.v1')).toBe('closed');
    expect(localStorage.getItem('linear-pad.admin.sidebar.rail.v1')).toBe('1');

    cleanup();
    renderShell('/content');
    expect(aside().getAttribute('data-rail')).toBe('true');
    expect(aside().getAttribute('data-behavior')).toBe('closed');

    fireEvent.click(screen.getByRole('button', { name: 'Sidebar control' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /Expanded/ }));
    expect(aside().getAttribute('data-rail')).toBe('false');
    expect(localStorage.getItem('linear-pad.admin.sidebar.behavior.v1')).toBe('open');
    expect(localStorage.getItem('linear-pad.admin.sidebar.rail.v1')).toBeNull();
  });

  it('pins the launcher favorites at the top of the sidebar', () => {
    localStorage.clear();
    localStorage.setItem(
      'linear-pad.admin.launcher.v2.admin-1',
      JSON.stringify({ favorites: ['users', 'missing'], recent: [], sort: 'recommended' }),
    );
    renderShell('/');

    const navigation = screen.getByRole('navigation', { name: 'Admin modules' });
    const pinned = within(navigation).getByRole('region', { name: 'Pinned' });
    expect(
      within(pinned)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Accounts']);
    localStorage.clear();
  });

  it('returns focus to the account button when the menu closes', async () => {
    renderShell('/content');
    const trigger = screen.getByRole('button', { name: /Account and settings/ });
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Dark mode' }));
    expect(document.activeElement).toBe(trigger);
  });

  it('leaves focus to an outside click but hands Tab back to the trigger', () => {
    renderShell('/content');
    const trigger = screen.getByRole('button', { name: /Account and settings/ });
    const outside = screen.getByRole('button', { name: 'Sidebar control' });

    fireEvent.click(trigger);
    outside.focus();
    fireEvent.pointerDown(outside);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(outside);

    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Dark mode' }), { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps Help and Shortcuts inside the mobile drawer footer while Account stays in the header', () => {
    renderShell('/content');
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('button', { name: /Account and settings/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    const drawer = screen.getByRole('dialog', { name: 'Admin navigation' });
    expect(within(drawer).queryByRole('button', { name: /Account and settings/ })).toBeNull();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Help & support' }));

    const menu = screen.getByRole('menu', { name: 'Help & support' });
    expect(drawer.contains(menu)).toBe(true);
    expect(within(menu).getByRole('menuitem', { name: 'Keyboard shortcuts' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Back to LinearBits' })).toBeTruthy();
  });

  it('lists the Platform group modules, including the audit log', () => {
    renderShell('/');
    const platform = within(screen.getByRole('navigation', { name: 'Admin modules' })).getByRole(
      'region',
      { name: 'Platform' },
    );
    expect(within(platform).getByRole('link', { name: 'Audit log' })).toBeTruthy();
  });

  it('splits Account (theme & sign out) to the header and Help (shortcuts & back) to the sidebar footer', () => {
    localStorage.setItem('linear-pad.admin.sidebar.behavior.v1', 'open');
    renderShell('/content');
    const trigger = within(screen.getByRole('banner')).getByRole('button', {
      name: /Account and settings/,
    });
    expect(trigger.textContent).toContain('admin@linearbits.com');
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu', { name: 'Account and settings' });
    expect(menu.textContent).toContain('Platform owner');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Dark mode', 'Sign out']);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Dark mode' }));
    expect(mocks.toggleTheme).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Help & support' }));
    const helpMenu = screen.getByRole('menu', { name: 'Help & support' });
    expect(
      within(helpMenu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual(['Keyboard shortcuts?', 'Back to LinearBits']);
  });

  it('opens the shortcuts overlay on ? outside fields only', () => {
    renderShell('/content');

    const search = screen.getByRole('button', { name: /Search modules and records/ });
    fireEvent.keyDown(search, { key: '?' });
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(within(dialog).getByText('Command palette')).toBeTruthy();
    expect(within(dialog).getByText('Content Studio')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
  });

  it('stands down while a popover or menu is open', () => {
    renderShell('/content');
    for (const role of ['dialog', 'menu']) {
      const overlay = document.createElement('div');
      overlay.setAttribute('role', role);
      document.body.appendChild(overlay);
      fireEvent.keyDown(window, { key: '?' });
      expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
      overlay.remove();
    }
    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy();
  });

  it('leaves ? to Feedback on its route and to fields everywhere', () => {
    renderShell('/feedback');

    fireEvent.keyDown(window, { key: '?' });
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();

    cleanup();
    renderShell('/content');
    const field = document.createElement('input');
    document.body.appendChild(field);
    fireEvent.keyDown(field, { key: '?' });
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull();
    field.remove();
  });
});
