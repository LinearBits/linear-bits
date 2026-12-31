// @vitest-environment happy-dom

import { fireEvent, render, screen, within } from '@testing-library/react';
import { Gamepad2Icon } from 'lucide-react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAppSidebarPrefsForTests } from '@/store/user-prefs/appSidebarPrefs';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { LearnHeaderDestinationsProvider } from '@/shell/learnHeaderDestinations';
import { LearnPageHistory } from './useLearnPages';
import type { NavItem } from './navItems';

const tracksMock = vi.hoisted(() => ({
  tracks: [] as { id: string; title: string; icon?: string }[],
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    route: 'learn',
    hubPage: 'dashboard',
    problemFocused: false,
    activeItemId: null,
    activeTrackId: null,
    activeCategoryId: null,
    enterBrowse: vi.fn(),
    openProblem: vi.fn(),
  }),
  useWorkspaceAppearance: () => ({ density: 'compact' }),
}));

vi.mock('@/content/taxonomy', () => ({
  useContentTracks: () => tracksMock.tracks,
  getCategoriesForTrack: () => [],
}));
vi.mock('./AppSidebarContinue', () => ({
  ContinueRow: () => <div data-testid="continue-row" />,
}));
vi.mock('./AppSidebarReviews', () => ({
  ReviewsSection: () => <div data-testid="reviews-section" />,
}));

const item = (id: string, label: string): NavItem => ({
  id,
  label,
  icon: Gamepad2Icon,
  active: false,
  onSelect: vi.fn(),
});
const registry = {
  primary: [item('courses', 'Courses')],
  sidebar: [item('scratch', 'My Scratch')],
  groups: [
    { id: 'practice' as const, label: 'Practice', items: [item('dojo', 'Game Dojos')] },
    { id: 'account' as const, label: 'Account', items: [item('profile', 'Profile')] },
    {
      id: 'support' as const,
      label: 'Help & support',
      items: [item('shortcuts', 'Keyboard shortcuts')],
    },
  ],
};
vi.mock('@/shell/navRegistryContext', () => ({ useNavRegistry: () => registry }));

const presence = vi.hoisted(() => ({ calls: 0 }));
vi.mock('@/shell/learnMapPresence', () => ({
  useLearnMapPresence: () => {
    presence.calls += 1;
  },
}));

import { AppSidebarLearnSections } from './AppSidebarLearnSections';

describe('AppSidebarLearnSections', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAppSidebarPrefsForTests();
    tracksMock.tracks = [];
    presence.calls = 0;
  });

  it("renders Learn's compact sidebar body with Continue/Reviews and keeps Help docked out of the scrolling tree", () => {
    render(<AppSidebarLearnSections />);
    const learn = screen.getByRole('group', { name: 'Learn' });
    expect(within(learn).getByTestId('continue-row')).toBeTruthy();
    expect(within(learn).getByTestId('reviews-section')).toBeTruthy();
    expect(within(learn).getByText('My Scratch')).toBeTruthy();
    expect(within(learn).getByRole('group', { name: 'Explore' })).toBeTruthy();
    expect(within(learn).getByText('Game Dojos')).toBeTruthy();
    // Help & support lives in the footer `?` popover instead of consuming scrolling rows.
    expect(within(learn).queryByRole('group', { name: 'Help & support' })).toBeNull();
    expect(within(learn).queryByText('Keyboard shortcuts')).toBeNull();
    // Account stays in the account menu; header pills never repeat here.
    expect(within(learn).queryByText('Profile')).toBeNull();
    expect(within(learn).queryByText('Courses')).toBeNull();
    expect(learn.classList.contains('app-sidebar')).toBe(true);
    expect(presence.calls).toBeGreaterThan(0);
  });

  it('moves header-owned destinations back into the rail when the header navigation disappears', () => {
    const dojo = registry.groups[0]!.items[0]!;
    const courses = registry.primary[0]!;
    const previous = registry.primary;
    registry.primary = [{ ...courses, menu: [dojo] }];
    localStorage.setItem(STORAGE_KEYS.APP_SIDEBAR, JSON.stringify({ pinnedPages: ['courses'] }));
    resetAppSidebarPrefsForTests();
    const frame = (visible: boolean) => (
      <LearnHeaderDestinationsProvider visible={visible}>
        <AppSidebarLearnSections />
      </LearnHeaderDestinationsProvider>
    );
    try {
      const view = render(frame(true));
      expect(screen.queryByRole('group', { name: 'Explore' })).toBeNull();
      expect(screen.queryByRole('group', { name: 'Pinned pages' })).toBeNull();
      expect(screen.getByText('My Scratch')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Find a page' }));
      expect(
        within(screen.getByRole('group', { name: 'Pinned pages' })).getByText('Courses'),
      ).toBeTruthy();
      fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Escape' });
      view.rerender(frame(false));
      expect(
        within(screen.getByRole('group', { name: 'Pinned pages' })).getByText('Courses'),
      ).toBeTruthy();
      expect(
        within(screen.getByRole('group', { name: 'Explore' })).getByText('Game Dojos'),
      ).toBeTruthy();
    } finally {
      registry.primary = previous;
    }
  });

  it('shows only the finder on immersive routes and keeps the drawer navigation contract', () => {
    const onNavigate = vi.fn();
    render(<AppSidebarLearnSections finderOnly onNavigate={onNavigate} />);
    const learn = screen.getByRole('group', { name: 'Learn' });
    expect(within(learn).queryByTestId('continue-row')).toBeNull();
    expect(within(learn).queryByRole('group', { name: 'Explore' })).toBeNull();
    const trigger = within(learn).getByRole('button', { name: 'Find a page' });
    fireEvent.click(trigger);
    const input = screen.getByRole('searchbox', { name: 'Search Learn pages' });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'dojo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Game Dojos' }));
    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it('closes the overlay drawer once a destination is chosen', () => {
    const onNavigate = vi.fn();
    render(<AppSidebarLearnSections onNavigate={onNavigate} />);
    expect(screen.getByTestId('continue-row')).toBeTruthy();
    expect(screen.getByTestId('reviews-section')).toBeTruthy();
    fireEvent.click(screen.getByText('Game Dojos'));
    expect(onNavigate).toHaveBeenCalledOnce();
  });

  it('selects a page before closing the drawer for pointer and keyboard navigation', () => {
    const selected = registry.groups[0]!.items[0]!.onSelect;
    const onNavigate = vi.fn();
    render(<AppSidebarLearnSections onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Find a page' }));
    const input = screen.getByRole('searchbox', { name: 'Search Learn pages' });
    fireEvent.change(input, { target: { value: 'dojo' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(selected).toHaveBeenCalledBefore(onNavigate);
    expect(onNavigate).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Game Dojos' }));
    expect(vi.mocked(selected).mock.invocationCallOrder.at(-1)).toBeLessThan(
      onNavigate.mock.invocationCallOrder.at(-1)!,
    );
    expect(onNavigate).toHaveBeenCalledTimes(2);
  });

  it('keeps a section heading a disclosure, not a destination', () => {
    const onNavigate = vi.fn();
    render(<AppSidebarLearnSections onNavigate={onNavigate} />);
    const heading = screen.getByRole('button', { name: 'Explore' });
    fireEvent.click(heading);
    expect(heading.getAttribute('aria-expanded')).toBe('false');
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('finds a page, pins it across remounts and keeps pin actions inside the drawer', () => {
    const onNavigate = vi.fn();
    const view = render(<AppSidebarLearnSections onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Find a page' }));
    const input = screen.getByRole('searchbox', { name: 'Search Learn pages' });
    fireEvent.change(input, { target: { value: '  DOJO ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pin Game Dojos' }));
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Escape' });
    view.unmount();
    render(<AppSidebarLearnSections onNavigate={onNavigate} />);
    const pinned = screen.getByRole('group', { name: 'Pinned pages' });
    fireEvent.click(within(pinned).getByRole('button', { name: 'Game Dojos' }));
    expect(onNavigate).toHaveBeenCalledOnce();
    fireEvent.click(within(pinned).getByRole('button', { name: 'Unpin Game Dojos' }));
    expect(screen.queryByRole('group', { name: 'Pinned pages' })).toBeNull();
  });

  it('records navigation while the drawer is unmounted and excludes the current page', () => {
    const scratch = registry.sidebar[0]!;
    const courses = registry.primary[0]!;
    scratch.active = true;
    const view = render(<LearnPageHistory />);
    scratch.active = false;
    courses.active = true;
    view.rerender(<LearnPageHistory />);
    view.unmount();
    render(<AppSidebarLearnSections />);
    fireEvent.click(screen.getByRole('button', { name: 'Find a page' }));
    const recent = within(screen.getByRole('group', { name: 'Recent pages' }));
    expect(recent.getByText('My Scratch')).toBeTruthy();
    expect(recent.queryByText('Courses')).toBeNull();
    expect(screen.getByRole('button', { name: 'Courses' }).getAttribute('aria-current')).toBe(
      'page',
    );
    courses.active = false;
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Profile' } });
    expect(screen.getByText('No matching pages')).toBeTruthy();
  });

  it('filters operator and other product destinations without deleting stored pins', () => {
    const mastery = item('mastery', 'Mastery');
    mastery.menu = [
      item('admin', 'Admin Panel'),
      { ...item('ext-career-nav', 'Career'), productMode: 'jobs' },
      { ...item('ext-ops-nav', 'Operations'), productMode: 'erp' },
      { ...item('ext-company-nav', 'Company'), productMode: null },
      { ...item('ext-study-nav', 'Study tools'), productMode: 'learn' },
    ];
    registry.primary.push(mastery);
    const pinnedPages = mastery.menu.map(({ id }) => id);
    localStorage.setItem(STORAGE_KEYS.APP_SIDEBAR, JSON.stringify({ pinnedPages }));
    resetAppSidebarPrefsForTests();
    const view = render(<AppSidebarLearnSections />);
    registry.primary.pop();
    const pinned = within(screen.getByRole('group', { name: 'Pinned pages' }));
    expect(pinned.getByText('Study tools')).toBeTruthy();
    expect(pinned.getAllByRole('button')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Find a page' }));
    expect(screen.queryByText('Admin Panel')).toBeNull();
    expect(screen.queryByText('Career')).toBeNull();
    expect(screen.queryByText('Operations')).toBeNull();
    expect(screen.queryByText('Company')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pin Courses' }));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.APP_SIDEBAR)!).pinnedPages).toEqual([
      'courses',
      ...pinnedPages,
    ]);
    view.unmount();
  });

  it('keeps Courses & tracks collapsed by default and expands on click', () => {
    tracksMock.tracks = [{ id: 'algorithms', title: 'Algorithms' }];
    render(<AppSidebarLearnSections />);
    const disclosure = screen.getByRole('button', { name: /Courses & tracks/ });
    expect(disclosure.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Algorithms')).toBeNull();

    fireEvent.click(disclosure);
    expect(disclosure.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Algorithms')).toBeTruthy();
  });
});
