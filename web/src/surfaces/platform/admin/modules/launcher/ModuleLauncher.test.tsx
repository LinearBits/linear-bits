/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { Profile } from '@linearbits/shared/api/types';
import { memoryStorage } from '@admin/test/memoryStorage';
import { useUnsavedChangesWarning } from '@admin/shell/forms/adminFormUi';
import { AdminNavigationGuard } from '@admin/shell/navigationGuard';
import { adminModules } from '@admin/shell/adminRegistry';
import { chordHint } from '@/lib/utils/keyboard';
import { ModuleLauncher } from './ModuleLauncher';

const STORAGE_KEY = 'linear-pad.admin.launcher.v2.admin-1';
const launcherMocks = vi.hoisted(() => ({
  statsHook: vi.fn(),
  stats: {} as Record<string, { label: string; loading: boolean; error?: boolean }>,
}));
const moduleTitles = [
  'Content Studio',
  'Pages & Docs',
  'Interview ops',
  'Jobs',
  'Feedback',
  'Community',
  'Accounts',
  'People',
  'Revenue',
  'Billing Catalog',
  'Company Plans',
  'Free Access',
  'Growth',
  'Product Analytics',
  'ML Lab',
  'Site Config',
  'Feature Flags',
  'Templates',
  'Admin Access',
  'System',
  'Modules',
  'Error reporting',
  'Database',
  'Audit log',
  'Docs',
  'ERP Platform Ops',
  'Study Journal Ops',
];

let mockProfile: Profile | null = null;

vi.mock('@admin/shell/adminAuth', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));

vi.mock('@admin/modules/dashboard/useDashboardStats', () => ({
  useDashboardStats: (moduleIds: string[], allowGlobalMetrics: boolean) => {
    launcherMocks.statsHook(moduleIds, allowGlobalMetrics);
    return launcherMocks.stats;
  },
}));

function fullAdminProfile(): Profile {
  return {
    id: 'admin-1',
    email: 'admin@linearbits.com',
    display_name: 'Ada',
    avatar_seed: 'ada',
    is_admin: true,
    admin_role: 'owner',
    is_anonymous: false,
    xp: 0,
    level: 1,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  };
}

function launcherRoutes() {
  return (
    <Routes>
      <Route path="/admin" element={<ModuleLauncher />} />
      <Route path="/admin/content" element={<h1>Content admin canvas</h1>} />
      <Route path="/admin/pages" element={<h1>Pages admin canvas</h1>} />
    </Routes>
  );
}

function renderLauncher() {
  return render(<MemoryRouter initialEntries={['/admin']}>{launcherRoutes()}</MemoryRouter>);
}

/** Stands in for a dirty editor elsewhere in the console. */
function DirtyOwner() {
  useUnsavedChangesWarning(true);
  return null;
}

function renderGuardedLauncher() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <AdminNavigationGuard>
        <DirtyOwner />
        {launcherRoutes()}
      </AdminNavigationGuard>
    </MemoryRouter>,
  );
}

function storePreferences(recent: string[], favorites: string[] = []) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ favorites, recent, density: 'compact' }));
}

function storedPreferences() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as {
    recent?: string[];
    favorites?: string[];
  };
}

function visibleModuleLinks() {
  return screen.queryAllByRole('link', { name: /^Open / });
}

/** The card label carries status and stats now, so compare on the title alone. */
function visibleModuleTitles() {
  return visibleModuleLinks().map(
    (link) =>
      link
        .getAttribute('aria-label')
        ?.replace(/^Open /, '')
        .split(' — ')[0],
  );
}

describe('ModuleLauncher', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    mockProfile = fullAdminProfile();
    localStorage.clear();
    launcherMocks.statsHook.mockClear();
    launcherMocks.stats = Object.fromEntries(
      adminModules.map(({ id }) => [id, { label: `${id} ready`, loading: false }]),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders every accessible module, grouped like the sidebar', () => {
    renderLauncher();

    expect(visibleModuleLinks()).toHaveLength(moduleTitles.length);
    expect(visibleModuleTitles()).toEqual(expect.arrayContaining(moduleTitles));
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['Content', 'Operations', 'Customers', 'Insights', 'Settings', 'Platform']);
    const content = within(screen.getByRole('region', { name: 'Content' }));
    expect(content.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/admin/content',
      '/admin/pages',
    ]);
    // No second set of filters to learn: the groups are the page.
    expect(screen.queryByRole('group', { name: 'Filter modules' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Sort modules' })).toBeNull();
    const moduleStatus = screen.getByText('Module stats live');
    expect(moduleStatus.getAttribute('role')).toBe('status');
    expect(moduleStatus.getAttribute('aria-live')).toBe('polite');
    expect(launcherMocks.statsHook).toHaveBeenLastCalledWith(
      expect.arrayContaining(['content', 'users', 'billing', 'feedback']),
      true,
    );
  });

  it('keeps launcher actions large enough for touch input', () => {
    storePreferences(['pages']);
    renderLauncher();

    expect(screen.getByRole('link', { name: 'Overview' }).className).toContain('min-h-11');
    expect(screen.getByRole('link', { name: 'Pages & Docs' }).className).toContain('min-h-11');
    expect(screen.getByRole('searchbox', { name: 'Search modules' }).className).toContain('h-11');
    expect(screen.getByRole('button', { name: 'Pin Content Studio' }).className).toContain(
      'size-11',
    );
  });

  it('contains header, search, and readable cards inside a 390px launcher', () => {
    vi.stubGlobal('innerWidth', 390);
    const { container } = renderLauncher();

    const root = container.querySelector('.module-launcher');
    expect(root?.className).toContain('max-w-full');
    expect(root?.className).toContain('overflow-hidden');
    const header = container.querySelector('.module-launcher__header');
    expect(header?.className).toContain('admin-module-header');
    expect(screen.getByRole('link', { name: 'Overview' }).getAttribute('href')).toBe(
      '/admin/overview',
    );

    const searchShortcut = screen.getByText(chordHint('⌘/'));
    expect(searchShortcut.className).toContain('right-2');
    expect(screen.getByRole('searchbox', { name: 'Search modules' }).className).toContain('pe-12');

    const content = screen.getByRole('link', { name: /^Open Content Studio/ });
    expect(within(content).getByText('Content Studio').className).toContain('truncate');
    expect(within(content).getByText('⌥1').className).toContain('hidden');
    // The description rides on the card's title (hover + accessible description).
    expect(content.getAttribute('title')).toBe(
      adminModules.find((module) => module.id === 'content')!.description,
    );
    expect(content.closest('article')?.className).toContain('max-w-full');
    const grid = content.closest('article')?.parentElement?.className;
    expect(grid).toContain('grid-cols-1');
    expect(grid).toContain('md:grid-cols-2');
  });

  it('searches titles and capabilities into one flat result list', () => {
    renderLauncher();

    fireEvent.change(screen.getByRole('searchbox', { name: /^Search modules/ }), {
      target: { value: 'Stripe' },
    });
    expect(visibleModuleTitles()).toEqual(['Revenue']);
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    expect(screen.getByRole('region', { name: 'Matching modules' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear module search' }));
    expect(visibleModuleLinks()).toHaveLength(moduleTitles.length);
  });

  it('narrows search to pinned modules and recovers when the last pin is removed', () => {
    storePreferences([], ['pages']);
    renderLauncher();
    const pinned = screen.getByRole('button', { name: 'Pinned 1' });
    fireEvent.click(pinned);
    expect(pinned.getAttribute('aria-pressed')).toBe('true');
    expect(visibleModuleLinks()).toHaveLength(1);
    const search = screen.getByRole('searchbox', { name: 'Search modules' });
    fireEvent.change(search, { target: { value: 'Content Studio' } });
    expect(screen.getByText('No modules match')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all modules' }));
    expect(document.activeElement).toBe(search);
    expect(visibleModuleLinks()).toHaveLength(moduleTitles.length);
    fireEvent.click(pinned);
    fireEvent.click(screen.getByRole('button', { name: 'Unpin Pages & Docs' }));
    expect(visibleModuleLinks()).toHaveLength(moduleTitles.length);
    expect(screen.queryByRole('button', { name: 'Pinned 1' })).toBeNull();
  });

  it('loads persisted pins and saves pin changes for the sidebar', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ favorites: ['content'], recent: [], density: 'comfortable' }),
    );
    renderLauncher();

    const contentPin = screen.getByRole('button', { name: 'Unpin Content Studio' });
    expect(contentPin.getAttribute('aria-pressed')).toBe('true');
    expect(contentPin.getAttribute('title')).toBe('Unpin from the sidebar');
    fireEvent.click(contentPin);
    fireEvent.click(screen.getByRole('button', { name: 'Pin Pages & Docs' }));

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}').favorites).toEqual(['pages']);
    // Pinning never duplicates a card: the directory keeps each module once.
    expect(visibleModuleLinks()).toHaveLength(moduleTitles.length);
  });

  it('limits support operators to customer modules', () => {
    mockProfile = {
      ...fullAdminProfile(),
      id: 'support-1',
      email: 'support@example.com',
      display_name: 'Support',
      is_admin: false,
      admin_role: 'support',
    };
    renderLauncher();

    expect(visibleModuleTitles()).toEqual(['Feedback', 'Community', 'Accounts', 'People']);
    expect(screen.queryByRole('link', { name: /^Open Billing Catalog/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Open Content Studio/ })).toBeNull();
    expect(launcherMocks.statsHook).toHaveBeenLastCalledWith(
      ['feedback', 'community', 'users', 'people'],
      false,
    );
    expect(screen.queryByRole('link', { name: 'Overview' })).toBeNull();
  });

  // Four teasers share one /api/admin/metrics round-trip, so a failed fetch used
  // to condemn four healthy modules with "Needs attention" and declare a
  // console-wide incident. It reports the teaser, not the module.
  it('reports a failed teaser as a degraded stat rather than module health', () => {
    launcherMocks.stats.content = { label: 'Stats unavailable', loading: false, error: true };
    renderLauncher();

    expect(screen.getByText('Some module stats are unavailable')).toBeTruthy();
    const content = screen.getByRole('link', { name: /^Open Content Studio/ });
    expect(content.textContent).toContain('Stat unavailable');
    expect(content.querySelector('.lucide-circle-alert')).toBeTruthy();
  });

  // An explicit aria-label replaces the name from contents, and every piece of
  // per-module state lives inside the link.
  it('names each card with its status, live stat and shortcut', () => {
    launcherMocks.stats.pages = { label: 'Stats unavailable', loading: false, error: true };
    renderLauncher();

    expect(
      screen.getByRole('link', { name: /^Open Content Studio/ }).getAttribute('aria-label'),
    ).toBe('Open Content Studio — Content. Full access. Ready. content ready. Shortcut Alt 1');
    expect(
      screen.getByRole('link', { name: /^Open Pages & Docs/ }).getAttribute('aria-label'),
    ).toBe(
      'Open Pages & Docs — Content. Full access. Stat unavailable. Stats unavailable. Shortcut Alt 2',
    );
  });

  it('marks view-only modules on the card and nowhere else', () => {
    mockProfile = {
      ...fullAdminProfile(),
      admin_role: 'admin',
      admin_modules: { users: 'view', feedback: 'manage' },
    } as Profile;
    renderLauncher();

    const accounts = screen.getByRole('link', { name: /^Open Accounts/ });
    expect(within(accounts).getByText('View only')).toBeTruthy();
    const feedback = screen.getByRole('link', { name: /^Open Feedback/ });
    expect(within(feedback).queryByText('View only')).toBeNull();
  });

  it('requires modifiers for launcher search and numeric navigation shortcuts', () => {
    renderLauncher();
    const search = screen.getByRole('searchbox', { name: 'Search modules' });

    fireEvent.keyDown(window, { key: '/', code: 'Slash' });
    expect(document.activeElement).not.toBe(search);
    fireEvent.keyDown(window, { key: '/', code: 'Slash', metaKey: true });
    expect(document.activeElement).toBe(search);
  });

  it('numbers shortcuts down the visible modules for the role', () => {
    mockProfile = {
      ...fullAdminProfile(),
      id: 'support-1',
      is_admin: false,
      admin_role: 'support',
    };
    renderLauncher();
    expect(screen.getByRole('link', { name: /^Open Feedback/ }).getAttribute('aria-label')).toMatch(
      /Shortcut Alt 1$/,
    );
    expect(screen.getByRole('link', { name: /^Open Accounts/ }).getAttribute('aria-label')).toMatch(
      /Shortcut Alt 3$/,
    );
  });

  // More than ten modules, ten typeable keys. The eleventh is openable by click and by
  // ⌘K; what it must not do is print "⌥11" — a chord that cannot be pressed —
  // or announce one to a screen reader.
  it('advertises no key past the tenth module', () => {
    renderLauncher();
    const badges = Array.from(document.querySelectorAll('kbd'))
      .map((node) => node.textContent?.trim() ?? '')
      .filter((text) => text.startsWith('⌥'));

    expect(badges).not.toContain('⌥11');
    expect(badges.every((text) => /^⌥[0-9]$/.test(text))).toBe(true);

    const beyond = adminModules.slice(10);
    expect(
      beyond.length,
      'this test only means something once a module exceeds ten',
    ).toBeGreaterThan(0);
    const card = screen.getByRole('link', { name: new RegExp(`^Open ${beyond[0]!.title} `) });
    expect(card.getAttribute('aria-label')).not.toMatch(/Shortcut Alt/);
    expect(card.querySelector('kbd')).toBeNull();
  });

  it('names the search when nothing matches', () => {
    renderLauncher();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search modules' }), {
      target: { value: 'nothing matches this' },
    });
    expect(screen.getByText('No modules match')).toBeTruthy();
    expect(screen.getByText(/nothing matches this/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all modules' }));
    expect(visibleModuleLinks()).toHaveLength(moduleTitles.length);
  });

  // A delegated admin whose grants were all withdrawn still passes the gate,
  // and was told to clear a search they never ran.
  it('explains an admin with no granted modules has no console access', () => {
    mockProfile = { ...fullAdminProfile(), admin_role: 'admin', admin_modules: {} };
    renderLauncher();

    expect(visibleModuleTitles()).toEqual([]);
    expect(screen.getByText('No modules granted')).toBeTruthy();
  });

  it('navigates to Content Studio and leaves the recent record to the shell', () => {
    // The shell records whatever module the route lands on, which covers the
    // sidebar, ⌘K and a restored bookmark too; a second write from this click
    // could only ever restate the narrower case.
    storePreferences(['pages']);
    renderLauncher();

    fireEvent.click(screen.getByRole('link', { name: /^Open Content Studio/ }));
    expect(screen.getByRole('heading', { name: 'Content admin canvas' })).toBeTruthy();
    expect(storedPreferences().recent).toEqual(['pages']);
  });

  it('lists the recents held in the store, and a pin leaves them alone', () => {
    storePreferences(['pages', 'content']);
    renderLauncher();

    const recent = within(screen.getByRole('region', { name: 'Recently opened modules' }));
    expect(recent.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Pages & Docs',
      'Content Studio',
    ]);

    // A pin writes the whole preference blob, and this screen's copy of the
    // recents is now a read-only cache the shell can outdate underneath it.
    storePreferences(['users', 'pages', 'content']);
    fireEvent.click(screen.getByRole('button', { name: 'Pin Content Studio' }));

    expect(storedPreferences().favorites).toEqual(['content']);
    expect(storedPreferences().recent).toEqual(['users', 'pages', 'content']);
  });

  it('asks before leaving the launcher with unsaved changes', () => {
    storePreferences(['pages']);
    renderGuardedLauncher();

    fireEvent.click(screen.getByRole('link', { name: /^Open Content Studio/ }));
    expect(screen.getByRole('dialog', { name: /unsaved changes/i })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Content admin canvas' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    // The recent chip takes the same way out; the ⌥digit shortcut lives in the
    // shell now and is covered by AdminShell.test.
    fireEvent.click(screen.getByRole('link', { name: 'Pages & Docs' }));
    expect(screen.getByRole('dialog', { name: /unsaved changes/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Pages admin canvas' })).toBeNull();
  });
});
