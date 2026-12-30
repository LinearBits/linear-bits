// @vitest-environment happy-dom

import {
  act,
  fireEvent,
  render as rtlRender,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildCatalog } from '@/content/catalog';
import { setLiveCatalog } from '@/content/catalogStore';
import { setLiveTaxonomy } from '@/content/taxonomyLive';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';

let runtime: AppRuntime;
const render = (ui: ReactElement) =>
  rtlRender(<RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>);

vi.mock(
  '@/content/companyInterviewData',
  () => import('@/content/companyInterviewData.testSupport'),
);
import {
  clearGalleryPagerSession,
  readGalleryPagerSession,
  recordGalleryPagerSession,
  subscribeGalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import {
  closeDojo,
  getDojoDialogState,
  resetDojoDialogForTests,
} from '@/store/dojo/dojoDialogStore';
import { bookmarksSnapshot, setBookmarks } from '@/store/persistence/bookmarks';
import { resetProblemTagsForTests, setItemTags } from '@/store/persistence/problemTags';
import { StudioGallery } from './StudioBrowser';
import { STUDIO_GALLERY_COMPACT_QUERY } from './StudioLibraryFilterRail';

const nav = vi.hoisted(() => ({
  activeTrackId: null as string | null,
  activeCategoryId: null as string | null,
  enterBrowse: vi.fn(),
  openProblem: vi.fn(),
  enterCourseMap: vi.fn(),
  problemSourceNotice: null as { itemId: string; itemTitle: string } | null,
}));

vi.mock('@/shell/config/loadProblemVerifications', () => ({
  ensureProblemVerificationsLoaded: () => undefined,
}));
vi.mock('@/hooks/useDojoProgressSync', () => ({
  useDojoProgressSync: () => undefined,
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));

const billingHold = vi.hoisted(() => ({ unread: false }));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () => {
      if (billingHold.unread) return { me: null, meError: false };
      return actual.useOptionalEntitlements();
    },
  };
});

const authState = vi.hoisted(() => ({
  value: null as null | {
    userId: string | null;
    isAnonymous: boolean;
    loading?: boolean;
    configured?: boolean;
    profile?: {
      id: string;
      email?: string;
      admin_role?: string;
      admin_modules?: Record<string, string>;
    } | null;
  },
}));
const libraryLeadApi = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn(),
}));

vi.mock('@linearbits/shared/api/adminUsersApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared/api/adminUsersApi')>();
  return {
    ...actual,
    getAdminSiteConfig: () => libraryLeadApi.read(),
    putAdminSiteConfig: (patch: unknown) => libraryLeadApi.write(patch),
  };
});
const openAuthDialog = vi.hoisted(() => vi.fn());

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => authState.value,
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));

vi.mock('@/store/study', async () => {
  const actual = await vi.importActual<typeof import('@/store/study')>('@/store/study');
  return {
    ...actual,
    useLearningStateResolver: () => () => ({
      attempted: false,
      completed: false,
      mastered: false,
      status: 'not-started',
      countsTowardCompletion: false,
    }),
  };
});

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  const { getLiveCatalog } = await import('@/content/catalogStore');
  return {
    ...actual,
    useIsPracticeBlocked: () => () => false,
    useCatalogItemVerdict: () => (id: string) => {
      const item = getLiveCatalog(runtime).getItem(id);
      return item?.locked ? { locked: true, reason: 'plan' as const } : { locked: false };
    },
  };
});

vi.mock('@/surfaces/learning/learn/premium/freeTier', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/freeTier')>();
  return {
    ...actual,
    useFreeTierHighlight: () => ({
      enabled: false,
      showBadges: false,
      difficulties: [],
      courseIds: [],
      courseTitles: [],
      isFree: () => false,
      sentence: '',
    }),
  };
});

vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    catalog: [],
    loading: false,
    can: () => false,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));

vi.mock('@/store/learn/prefetchStudioBodies', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/learn/prefetchStudioBodies')>()),
  prefetchStudioItem: vi.fn(),
  prefetchStudioHoverItem: vi.fn(),
}));

function goCourseDef({ locked = false } = {}) {
  return {
    id: 'golang-tiny',
    title: 'Micro Coding',
    topics: [
      {
        id: 'go-values-types',
        title: 'Values & Types',
        items: [
          {
            id: 'go-values-types-zero-values',
            kind: 'reading' as const,
            title: 'Zero values',
            ...(locked ? { locked: true, unlock: { required_plan: 'pro' } } : {}),
          },
        ],
      },
    ],
  };
}

function makeCatalog({ locked = false } = {}) {
  return buildCatalog([goCourseDef({ locked })]);
}

function arraysCourseDef(count = 2) {
  return {
    id: 'arrays',
    title: 'Arrays',
    topics: [
      {
        id: 'searching',
        title: 'Searching',
        items: Array.from({ length: count }, (_, index) => ({
          id:
            index === 0
              ? 'two-sum-sorted'
              : index === 1
                ? 'valid-palindrome'
                : `array-drill-${index}`,
          kind: 'problem' as const,
          pluginId:
            index === 0
              ? 'two-sum-sorted'
              : index === 1
                ? 'valid-palindrome'
                : `array-drill-${index}`,
          title:
            index === 0
              ? 'Two sum II (sorted)'
              : index === 1
                ? 'Valid palindrome'
                : `Array drill ${index}`,
          summary:
            index === 1 ? 'Skip non-letters and walk inward from both ends.' : 'Two pointers.',
          difficulty: index === 0 ? ('Medium' as const) : ('Easy' as const),
          accessTier: 'free' as const,
        })),
      },
    ],
  };
}

function makeArraysCatalog(count = 2) {
  return buildCatalog([arraysCourseDef(count)]);
}

function stubMatchMedia(overrides: Record<string, boolean>) {
  const original = window.matchMedia.bind(window);
  window.matchMedia = ((query: string) => {
    if (query in overrides) {
      return {
        matches: overrides[query],
        media: query,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      } as MediaQueryList;
    }
    return original(query);
  }) as typeof window.matchMedia;
  return () => {
    window.matchMedia = original;
  };
}

beforeEach(() => {
  runtime = createTestRuntime();
  // The library remembers its view per tab; every test starts from a fresh tab.
  sessionStorage.clear();
  window.history.replaceState(null, '', '/learn/studio?page=gallery');
  nav.activeTrackId = null;
  nav.activeCategoryId = null;
  nav.problemSourceNotice = null;
  nav.enterBrowse.mockClear();
  nav.enterCourseMap.mockClear();
  nav.openProblem.mockClear();
  billingHold.unread = false;
  authState.value = null;
  libraryLeadApi.read.mockReset();
  libraryLeadApi.write.mockReset();
  openAuthDialog.mockReset();
  setBookmarks([]);
  setLiveTaxonomy(null, runtime);
  setLiveCatalog(makeCatalog(), 'static', runtime);
});

describe('StudioGallery library table', () => {
  it('lets a Site Config manager change the live Recommended lead without changing other pins', async () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    authState.value = {
      userId: 'staff',
      isAnonymous: false,
      profile: {
        id: 'staff',
        email: 'editor@linearbits.com',
        admin_role: 'admin',
        admin_modules: { config: 'manage' },
      },
    };
    libraryLeadApi.read.mockResolvedValue({
      configVersion: 'v7',
      libraryPins: ['two-sum-sorted', 'three-sum-core'],
    });
    libraryLeadApi.write.mockResolvedValue({ ok: true, data: {} });
    render(<StudioGallery query="" />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Make Valid palindrome first in Recommended' }),
    );
    await waitFor(() => {
      expect(libraryLeadApi.write).toHaveBeenCalledWith({
        expectedVersion: 'v7',
        libraryPins: ['valid-palindrome', 'two-sum-sorted', 'three-sum-core'],
      });
    });
  });

  it('hides the Recommended lead control from learners and view-only admins', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    authState.value = {
      userId: 'staff',
      isAnonymous: false,
      profile: {
        id: 'staff',
        email: 'editor@linearbits.com',
        admin_role: 'admin',
        admin_modules: { config: 'view' },
      },
    };
    const view = render(<StudioGallery query="" />);
    expect(screen.queryByRole('button', { name: /first in Recommended/ })).toBeNull();
    authState.value = null;
    view.rerender(<StudioGallery query="" />);
    expect(screen.queryByRole('button', { name: /first in Recommended/ })).toBeNull();
  });

  it('opens as a library table with compact filters', () => {
    render(<StudioGallery query="" />);

    expect(document.title).toBe('Library · Studio · LinearBits');
    expect(screen.getByRole('heading', { level: 1, name: 'Studio library' })).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Library items' })).toBeTruthy();
    const rail = screen.getByTestId('studio-gallery-facets');
    expect(rail.tagName).toBe('ASIDE');
    expect(rail.getAttribute('aria-label')).toBe('Library filters');
    expect(rail.parentElement?.className.split(/\s+/)).toContain('studio-gallery-shell');
    expect(rail.parentElement?.firstElementChild).toBe(rail);
    expect(
      screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' }),
    ).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Status' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Difficulty' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Course' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Course map' })).toBeTruthy();
    expect(screen.queryByTestId('course-grid')).toBeNull();
    expect(screen.queryByTestId('studio-gallery-statement')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /Compact cards|Comfortable cards/ })).toBeNull();
  });

  it('names the table for the selected content type', () => {
    setLiveCatalog(buildCatalog([arraysCourseDef(), goCourseDef()]), 'static', runtime);
    render(<StudioGallery query="" />);
    const type = screen.getByRole('group', { name: 'Type' });
    expect(
      within(type)
        .getByRole('button', { name: /Problems/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(within(type).getByRole('button', { name: /Lessons/ }));
    expect(screen.getByRole('table', { name: 'Library lessons' })).toBeTruthy();
  });

  it('hides the type switch when the scope holds one kind', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    expect(screen.queryByRole('group', { name: 'Type' })).toBeNull();
  });

  it('opens the public Course map from Library before a course filter', () => {
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Course map' }));
    expect(nav.enterCourseMap).toHaveBeenCalledWith();
  });

  it('opens that course on the map when a course filter is active', () => {
    nav.activeTrackId = 'algorithm-patterns';
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Course map' }));
    expect(nav.enterCourseMap).toHaveBeenCalledWith('algorithm-patterns');
  });

  it('lets the table pane fill the main column beside the filter rail', () => {
    render(<StudioGallery query="" />);
    const pane = screen.getByTestId('studio-gallery-pane');
    expect(pane.className.split(/\s+/)).toContain('studio-gallery-pane');
    expect(pane.className.split(/\s+/)).not.toContain('lg:overflow-hidden');
    expect(screen.getByTestId('studio-gallery-facets').nextElementSibling?.contains(pane)).toBe(
      true,
    );
  });

  it('shows curriculum lessons when the selected course has no problems', () => {
    nav.activeTrackId = 'golang-tiny';
    render(<StudioGallery query="" />);
    const link = screen.getByRole('link', { name: /Open Zero values/ });
    expect(link).toBeTruthy();
    expect(link.querySelector('[data-testid="lesson-mark"]')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not open a topic-intro dialog when a course or topic filter is set', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    nav.activeTrackId = 'data-structures';
    nav.activeCategoryId = 'arrays';
    render(<StudioGallery query="" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('table')).toBeTruthy();
  });

  it('filters rows when the live catalog search query matches a lesson', () => {
    render(<StudioGallery query="zero values" />);
    expect(screen.getByRole('link', { name: /Open Zero values/ })).toBeTruthy();
    expect(screen.queryByTestId('studio-gallery-lock')).toBeNull();
  });

  it('paints a lock chip when the live catalog swaps in locked flags', () => {
    render(<StudioGallery query="zero values" />);
    expect(screen.queryByTestId('studio-gallery-lock')).toBeNull();
    act(() => setLiveCatalog(makeCatalog({ locked: true }), 'api', runtime));
    const chip = screen.getByTestId('studio-gallery-lock');
    expect(chip.querySelector('svg')).toBeTruthy();
    expect(chip.textContent?.trim()).toBe('');
  });

  it('does not price a locked row in the hover while the plan has not loaded', async () => {
    billingHold.unread = true;
    authState.value = {
      userId: 'learner-1',
      isAnonymous: false,
      profile: { id: 'learner-1' },
    };
    setLiveCatalog(makeCatalog({ locked: true }), 'static', runtime);
    render(<StudioGallery query="zero values" />);
    const chip = screen.getByTestId('studio-gallery-lock');
    expect(chip.getAttribute('title')).toMatch(/checking/i);
    fireEvent.mouseEnter(chip.closest('.studio-library-hover')!);
    await waitFor(() => {
      expect(screen.getByTestId('library-hover-card').textContent).toMatch(/checking your plan/i);
    });
    expect(screen.getByTestId('library-hover-card').textContent).not.toMatch(/token|Pro/);
  });

  it('shows library problems without a solve-time column', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    const library = within(screen.getByRole('table', { name: 'Library problems' }));
    expect(library.getByRole('link', { name: /Open Valid palindrome/ })).toBeTruthy();
    expect(library.getByRole('link', { name: /Open Two sum II/ })).toBeTruthy();
    expect(library.queryByRole('columnheader', { name: 'Your estimated solve time' })).toBeNull();
  });

  it('opens a table row in studio', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('link', { name: /Open Valid palindrome/ }));
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
  });

  it('browsing the library leaves a Practice set in charge until a row opens', () => {
    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: ['valid-palindrome'],
      filterDescription: 'Weekend drill',
    });
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    expect(readGalleryPagerSession()).toMatchObject({ source: 'practice', planId: 'plan-1' });

    fireEvent.click(screen.getByRole('link', { name: /Open Valid palindrome/ }));
    expect(readGalleryPagerSession()?.source).toBe('library');
    expect(readGalleryPagerSession()?.itemIds.length).toBeGreaterThan(1);
    clearGalleryPagerSession();
  });

  it('keeps a Practice set when a typeahead pick is outside the filtered rows', () => {
    recordGalleryPagerSession({
      source: 'practice',
      planId: 'plan-1',
      itemIds: ['valid-palindrome', 'two-sum-sorted'],
      filterDescription: 'Weekend drill',
    });
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    nav.activeTrackId = 'golang-tiny';
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    fireEvent.change(search, { target: { value: 'palindrome' } });
    fireEvent.click(screen.getByRole('option', { name: /Skip non-letters|Valid palindrome/ }));
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
    expect(readGalleryPagerSession()).toMatchObject({ source: 'practice', planId: 'plan-1' });
    clearGalleryPagerSession();
  });

  it('records the passive pager list once per search, named after the rows it holds', () => {
    clearGalleryPagerSession();
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    const writes = vi.fn();
    const unsubscribe = subscribeGalleryPagerSession(writes);
    fireEvent.change(search, { target: { value: 'palindrome' } });
    unsubscribe();

    expect(writes).toHaveBeenCalledTimes(1);
    expect(readGalleryPagerSession()?.filterDescription).toContain('“palindrome”');
    expect(readGalleryPagerSession()?.itemIds).toContain('valid-palindrome');
    clearGalleryPagerSession();
  });

  it('saves from the library for a guest without opening sign-in', () => {
    authState.value = { userId: 'guest-1', isAnonymous: true, loading: false, configured: true };
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Save Valid palindrome' }));
    expect(bookmarksSnapshot().itemIds).toEqual(['valid-palindrome']);
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('blocks a row save while a signed-in session is still booting', () => {
    setBookmarks(['valid-palindrome']);
    authState.value = { userId: null, isAnonymous: true, loading: true, configured: false };
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    const button = screen.getByRole('button', { name: 'Sign in to save Valid palindrome' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button);
    expect(bookmarksSnapshot().itemIds).toEqual(['valid-palindrome']);
    setBookmarks([]);
  });

  it('live-filters the table as the search box changes', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    fireEvent.change(search, { target: { value: 'palindrome' } });
    expect(screen.getByRole('link', { name: /Open Valid palindrome/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Open Two sum II/ })).toBeNull();
  });

  it('keeps learner-tag matches when the search is committed', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    setItemTags('valid-palindrome', ['revisit']);
    try {
      render(<StudioGallery />);
      const search = screen.getByRole('combobox', {
        name: 'Search lessons, problems, and topics',
      });
      fireEvent.change(search, { target: { value: 'revisit' } });
      fireEvent.keyDown(search, { key: 'Enter' });
      expect(screen.getByRole('link', { name: /Open Valid palindrome/ })).toBeTruthy();
    } finally {
      resetProblemTagsForTests();
    }
  });

  it('opens a typeahead problem hit instead of peeking its topic', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    fireEvent.change(search, { target: { value: 'palindrome' } });
    fireEvent.click(screen.getByRole('option', { name: /Skip non-letters|Valid palindrome/ }));
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
  });

  it('applies a typeahead topic hit as a course/topic filter', () => {
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    fireEvent.change(search, { target: { value: 'arrays' } });
    fireEvent.click(screen.getAllByRole('option', { name: /Arrays/ })[0]!);
    expect(nav.enterBrowse).toHaveBeenCalled();
  });

  it('filters the table from the course rail', () => {
    render(<StudioGallery query="" />);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Course' })).getByRole('button', {
        name: 'Go (Micro)',
      }),
    );
    expect(nav.enterBrowse).toHaveBeenCalledWith('golang-tiny', null);
  });

  it('clears a topic, then its course, by picking each again', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    nav.activeTrackId = 'data-structures';
    nav.activeCategoryId = 'arrays';
    const view = render(<StudioGallery query="" />);
    const course = () => screen.getByRole('group', { name: 'Course' });
    fireEvent.click(within(course()).getByRole('button', { name: 'Arrays' }));
    expect(nav.enterBrowse).toHaveBeenLastCalledWith('data-structures', null);

    nav.activeCategoryId = null;
    view.rerender(<StudioGallery query="" />);
    fireEvent.click(within(course()).getByRole('button', { name: 'Data Structures' }));
    expect(nav.enterBrowse).toHaveBeenLastCalledWith(null, null);
  });

  it('opens a hashed library deep link as the problem itself', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    window.history.replaceState(null, '', '/learn/studio?page=gallery#p/two-sum-sorted');
    render(<StudioGallery query="" />);
    expect(nav.openProblem).toHaveBeenCalledWith('two-sum-sorted', { returnToLibrary: true });
    expect(nav.enterBrowse).not.toHaveBeenCalled();
  });

  it('pages a long problem list', () => {
    setLiveCatalog(makeArraysCatalog(51), 'static', runtime);
    render(<StudioGallery query="" />);
    expect(screen.getByRole('navigation', { name: 'Library pages' })).toBeTruthy();
    expect(screen.getByText('1–50 of 51')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('51–51 of 51')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: /Open / })).toHaveLength(1);
  });

  it('lets a narrow library jump directly to any page and step back', () => {
    setLiveCatalog(makeArraysCatalog(351), 'static', runtime);
    render(<StudioGallery query="" />);
    const jump = screen.getByRole('combobox', { name: 'Go to library page' });
    fireEvent.change(jump, { target: { value: '7' } });
    expect(screen.getByText('351–351 of 351')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect((jump as HTMLSelectElement).value).toBe('6');
    expect(screen.getByText('301–350 of 351')).toBeTruthy();
  });

  it('keeps keyboard focus on the pager when it reaches either end', () => {
    setLiveCatalog(makeArraysCatalog(51), 'static', runtime);
    render(<StudioGallery query="" />);
    const next = screen.getByRole('button', { name: 'Next page' });
    next.focus();
    fireEvent.click(next);
    expect(screen.getByText('51–51 of 51')).toBeTruthy();
    // `disabled` here would drop the focus to <body>.
    expect(next.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(next);
    fireEvent.click(next);
    expect(screen.getByText('51–51 of 51')).toBeTruthy();
  });

  it('keeps the page 1 button, and its focus, as it moves into the page window', () => {
    setLiveCatalog(makeArraysCatalog(351), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Last page' }));
    const pageOne = screen.getByRole('button', { name: 'Page 1' });
    pageOne.focus();
    fireEvent.click(pageOne);
    expect(screen.getByText('1–50 of 351')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Page 1' })).toBe(pageOne);
    expect(pageOne.getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(pageOne);
  });

  it('names an empty Solved filter', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Solved' }),
    );
    expect(screen.getByText(/Nothing matches “Solved”/)).toBeTruthy();
  });

  it('refreshes course options when the live taxonomy swaps', () => {
    render(<StudioGallery query="" />);
    expect(
      within(screen.getByRole('group', { name: 'Course' })).getByRole('button', {
        name: 'Go (Micro)',
      }),
    ).toBeTruthy();

    act(() =>
      setLiveTaxonomy(
        {
          tracks: [
            {
              id: 'golang-tiny',
              title: 'Go (Micro) (Live)',
              summary: 'Go lessons',
              icon: 'Braces',
              categoryIds: ['go-values-types'],
            },
          ],
          categories: [
            {
              id: 'go-values-types',
              title: 'Values & Types',
              sources: [{ courseId: 'golang-tiny', topicIds: ['go-values-types'] }],
            },
          ],
        },
        runtime,
      ),
    );

    expect(
      within(screen.getByRole('group', { name: 'Course' })).getByRole('button', {
        name: 'Go (Micro) (Live)',
      }),
    ).toBeTruthy();
  });

  it('shows a removable chip for an active difficulty filter', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Difficulty' })).getByRole('button', {
        name: 'Easy',
      }),
    );
    expect(screen.getByRole('button', { name: 'Remove Easy filter' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Easy filter' }));
    expect(screen.queryByRole('button', { name: 'Remove Easy filter' })).toBeNull();
  });

  it('moves keyboard focus to the next chip, then the search box, as focused chips go', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Solved' }),
    );
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Difficulty' })).getByRole('button', {
        name: 'Easy',
      }),
    );
    const solved = screen.getByRole('button', { name: 'Remove Solved filter' });
    solved.focus();
    fireEvent.click(solved);
    const easy = screen.getByRole('button', { name: 'Remove Easy filter' });
    expect(document.activeElement).toBe(easy);
    fireEvent.click(easy);
    expect(screen.queryByRole('button', { name: /^Remove .* filter$/ })).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' }),
    );
  });

  it('filters from a topic cell and opens a row click', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getAllByRole('button', { name: /Filter to / })[0]!);
    expect(nav.enterBrowse).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: /Open Valid palindrome/ }).closest('tr')!);
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
  });

  it('saves a row from the hover bookmark control', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Save Valid palindrome' }));
    expect(screen.getByRole('button', { name: 'Unsave Valid palindrome' })).toBeTruthy();
  });

  it('shows a hover popover with the problem summary', async () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.mouseEnter(screen.getByRole('link', { name: /Open Valid palindrome/ }));
    expect((await screen.findByTestId('library-hover-card')).textContent).toMatch(
      /Valid palindrome|Skip non-letters/,
    );
  });

  it('clears an empty Solved filter from the empty state', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Solved' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByRole('table', { name: 'Library problems' })).toBeTruthy();
  });

  it('names the searched phrase when it returns no results', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="zzz-no-match" />);
    const empty = within(screen.getByTestId('studio-library-empty'));
    expect(empty.getByText('No results for “zzz-no-match”')).toBeTruthy();
    expect(empty.getByText('Try another search or clear your filters.')).toBeTruthy();
  });

  it('keeps the same filters behind one Filters button on a narrow screen', () => {
    const restore = stubMatchMedia({ [STUDIO_GALLERY_COMPACT_QUERY]: true });
    try {
      render(<StudioGallery query="" />);
      expect(screen.queryByRole('group', { name: 'Status' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Collapse filters' })).toBeNull();
      const toggle = screen.getByRole('button', { name: /^Filters/ });
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      fireEvent.click(toggle);
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Course' })).getByRole('button', {
          name: 'Go (Micro)',
        }),
      );
      expect(nav.enterBrowse).toHaveBeenCalledWith('golang-tiny', null);
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      expect(screen.queryByRole('group', { name: 'Status' })).toBeNull();
      expect(document.activeElement).toBe(toggle);
    } finally {
      restore();
    }
  });

  it('dismisses the phone sheet without opening the row under the tap', () => {
    const restore = stubMatchMedia({ [STUDIO_GALLERY_COMPACT_QUERY]: true });
    try {
      setLiveCatalog(makeArraysCatalog(), 'static', runtime);
      render(<StudioGallery query="" />);
      const toggle = screen.getByRole('button', { name: /^Filters/ });
      fireEvent.click(toggle);
      const find = screen.getByRole('searchbox', { name: 'Find topic' });
      fireEvent.change(find, { target: { value: 'tree' } });
      // Escape in a filled find box belongs to the box, not the sheet.
      fireEvent.keyDown(find, { key: 'Escape' });
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      expect((find as HTMLInputElement).value).toBe('');
      fireEvent.click(document.querySelector('.studio-gallery-rail__backdrop')!);
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(nav.openProblem).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it('applies a status filter from the compact panel', () => {
    const restore = stubMatchMedia({ [STUDIO_GALLERY_COMPACT_QUERY]: true });
    try {
      setLiveCatalog(makeArraysCatalog(), 'static', runtime);
      render(<StudioGallery query="" />);
      fireEvent.click(screen.getByRole('button', { name: /^Filters/ }));
      fireEvent.click(
        within(screen.getByRole('group', { name: 'Status' })).getByRole('button', {
          name: 'Solved',
        }),
      );
      expect(screen.getByText(/Nothing matches “Solved”/)).toBeTruthy();
    } finally {
      restore();
    }
  });
});

function pressKey(key: string) {
  act(() => {
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
  });
}

function focusedLabel() {
  return document.activeElement?.getAttribute('aria-label') ?? null;
}

describe('StudioGallery library features', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    resetDojoDialogForTests();
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers each problem's own Game Dojo in its row", () => {
    render(<StudioGallery query="" />);
    expect(screen.getByRole('columnheader', { name: /Game/ })).toBeTruthy();
    const game = screen.getByRole('button', { name: /Pincer, the Game Dojo for Two sum II/ });
    expect(game.closest('tr')?.textContent).toContain('Two sum II (sorted)');
    expect(within(game).getAllByText('Pincer')).toHaveLength(1);
    // A problem with no authored game says so instead of offering a dead button.
    const palindromeRow = screen
      .getByRole('link', { name: /Open Valid palindrome/ })
      .closest('tr')!;
    expect(within(palindromeRow).getByText('No game')).toBeTruthy();
  });

  it('opens the row game over the library instead of navigating', () => {
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: /Pincer, the Game Dojo for Two sum II/ }));
    expect(getDojoDialogState(runtime)).toMatchObject({
      open: true,
      mode: 'game',
      gameId: 'problem-arcade:two-sum-sorted',
    });
    expect(nav.openProblem).not.toHaveBeenCalled();
  });

  it('filters rows by their game stage', () => {
    render(<StudioGallery query="" />);
    const games = screen.getByRole('group', { name: 'Game Dojo' });
    expect(within(games).getByRole('button', { name: /Unplayed/ }).textContent).toBe('Unplayed1');
    fireEvent.click(within(games).getByRole('button', { name: /Unplayed/ }));
    expect(screen.getByRole('link', { name: /Open Two sum II/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Open Valid palindrome/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove Game: Unplayed filter' })).toBeTruthy();
    fireEvent.click(within(games).getByRole('button', { name: /Cleared/ }));
    expect(screen.getByText(/Nothing matches “Game cleared”/)).toBeTruthy();
  });

  it('filters rows by interview company', () => {
    render(<StudioGallery query="" />);
    const companies = screen.getByRole('group', { name: 'Company' });
    fireEvent.click(within(companies).getByRole('button', { name: /^Google/ }));
    expect(screen.getByRole('link', { name: /Open Two sum II/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Open Valid palindrome/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Google filter' }));
    expect(screen.getByRole('link', { name: /Open Valid palindrome/ })).toBeTruthy();
  });

  it('shows progress for the scope and filters from a difficulty meter', () => {
    render(<StudioGallery query="" />);
    const progress = screen.getByTestId('library-progress');
    expect(progress.textContent).toContain('0/2problems solved');
    expect(progress.textContent).toContain('0/5 game levels');
    const medium = within(progress).getByRole('button', { name: /Medium: 0 of 1 solved/ });
    fireEvent.click(medium);
    expect(medium.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Remove Medium filter' })).toBeTruthy();
  });

  it('sorts from the Status, Topic and Game headers', () => {
    render(<StudioGallery query="" />);
    const topic = screen.getByRole('columnheader', { name: /Topic/ });
    fireEvent.click(within(topic).getByRole('button'));
    expect(topic.getAttribute('aria-sort')).toBe('ascending');
    fireEvent.click(within(topic).getByRole('button'));
    expect(topic.getAttribute('aria-sort')).toBe('descending');
    const game = screen.getByRole('columnheader', { name: /Game/ });
    fireEvent.click(within(game).getByRole('button'));
    expect(game.getAttribute('aria-sort')).toBe('ascending');
    expect(topic.getAttribute('aria-sort')).toBe('none');
    // Rows without a game sink below the rest whichever way the column points.
    const firstTitle = () => screen.getAllByRole('link', { name: /Open / })[0]!.textContent;
    expect(firstTitle()).toBe('Two sum II (sorted)');
    fireEvent.click(within(game).getByRole('button'));
    expect(firstTitle()).toBe('Two sum II (sorted)');
    const status = screen.getByRole('button', { name: 'Status' });
    fireEvent.click(status);
    expect(status.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
  });

  it('links each title to its own problem page for new-tab opens', () => {
    render(<StudioGallery query="" />);
    const link = screen.getByRole('link', { name: /Open Valid palindrome/ });
    expect(link.getAttribute('href')).toContain('item=valid-palindrome');
    fireEvent.click(link, { metaKey: true });
    expect(nav.openProblem).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
  });

  it('colors each problem title like its difficulty chip', () => {
    setLiveCatalog(
      buildCatalog([
        {
          id: 'arrays',
          title: 'Arrays',
          topics: [
            {
              id: 'searching',
              title: 'Searching',
              items: [
                {
                  id: 'two-sum-sorted',
                  kind: 'problem' as const,
                  pluginId: 'two-sum-sorted',
                  title: 'Two sum II (sorted)',
                  difficulty: 'Medium' as const,
                },
                {
                  id: 'valid-palindrome',
                  kind: 'problem' as const,
                  pluginId: 'valid-palindrome',
                  title: 'Valid palindrome',
                  difficulty: 'Easy' as const,
                },
                {
                  id: 'merge-k-lists',
                  kind: 'problem' as const,
                  pluginId: 'merge-k-lists',
                  title: 'Merge k lists',
                  difficulty: 'Hard' as const,
                },
              ],
            },
          ],
        },
      ]),
      'static',
      runtime,
    );
    render(<StudioGallery query="" />);

    expect(screen.getByRole('link', { name: /Open Two sum II/ }).className).toContain(
      'studio-library-table__open--medium',
    );
    expect(
      screen
        .getByRole('link', { name: /Open Two sum II/ })
        .querySelector('.studio-library-table__open-text')?.textContent,
    ).toBe('Two sum II (sorted)');
    expect(
      screen
        .getByRole('link', { name: /Open Two sum II/ })
        .querySelector('[data-testid="problem-mark"]'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open Valid palindrome/ }).className).toContain(
      'studio-library-table__open--easy',
    );
    expect(screen.getByRole('link', { name: /Open Merge k lists/ }).className).toContain(
      'studio-library-table__open--hard',
    );
  });

  it('moves between rows and pages from the keyboard', () => {
    setLiveCatalog(makeArraysCatalog(51), 'static', runtime);
    render(<StudioGallery query="" />);
    pressKey('j');
    const first = focusedLabel();
    expect(first).toMatch(/^Open /);
    pressKey('j');
    expect(focusedLabel()).not.toBe(first);
    pressKey('k');
    expect(focusedLabel()).toBe(first);
    pressKey('n');
    expect(screen.getByText('51–51 of 51')).toBeTruthy();
    expect(focusedLabel()).toMatch(/^Open /);
    pressKey('k');
    expect(screen.getByText('1–50 of 51')).toBeTruthy();
    const rows = screen.getAllByRole('link', { name: /Open / });
    expect(document.activeElement).toBe(rows[rows.length - 1]);
  }, 45000);

  it('opens, saves and plays the focused row from the keyboard', () => {
    render(<StudioGallery query="" />);
    pressKey('j');
    expect(focusedLabel()).toBe('Open Two sum II (sorted)');
    pressKey('s');
    expect(bookmarksSnapshot().itemIds).toContain('two-sum-sorted');
    pressKey('g');
    expect(getDojoDialogState(runtime).gameId).toBe('problem-arcade:two-sum-sorted');
    // The open dialog owns the keyboard.
    pressKey('o');
    expect(nav.openProblem).not.toHaveBeenCalled();
    act(() => closeDojo(runtime));
    pressKey('o');
    expect(nav.openProblem).toHaveBeenCalledWith('two-sum-sorted', { returnToLibrary: true });
  });

  it('leaves row keys alone while the search box has focus', () => {
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    search.focus();
    fireEvent.keyDown(search, { key: 'j' });
    expect(document.activeElement).toBe(search);
  });

  it('picks a random unsolved problem from the results', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Pick one' }));
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
    nav.openProblem.mockClear();
    pressKey('r');
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
  });

  it('comes back to the same page, filters and row after opening a problem', () => {
    setLiveCatalog(makeArraysCatalog(51), 'static', runtime);
    const first = render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    fireEvent.click(screen.getByRole('link', { name: /Open Valid palindrome/ }));
    expect(nav.openProblem).toHaveBeenCalledWith('valid-palindrome', { returnToLibrary: true });
    first.unmount();

    render(<StudioGallery query="" />);
    expect(screen.getByText('51–51 of 51')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: /Open Valid palindrome/ }).closest('tr')?.className,
    ).toContain('is-last-opened');
    // A new filter is a new result set: back to page one.
    fireEvent.click(
      within(screen.getByRole('group', { name: 'Difficulty' })).getByRole('button', {
        name: /Easy/,
      }),
    );
    expect(screen.getByText('1–50 of 50')).toBeTruthy();
  });

  it('shows summaries under titles in comfortable rows', () => {
    render(<StudioGallery query="" />);
    expect(screen.queryByText('Skip non-letters and walk inward from both ends.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show summaries under titles' }));
    expect(screen.getByText('Skip non-letters and walk inward from both ends.')).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Show summaries under titles' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('offers this tab’s recent searches while the search box is empty', async () => {
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    search.focus();
    fireEvent.change(search, { target: { value: 'palindrome' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    await waitFor(() =>
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Open Valid palindrome'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    fireEvent.focus(search);
    fireEvent.click(screen.getByRole('option', { name: /palindrome.*Search again/ }));
    expect((search as HTMLInputElement).value).toBe('palindrome');
  });

  it('lists the keyboard shortcuts on demand', () => {
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    expect(screen.getByTestId('library-shortcuts').textContent).toContain('Play its Game Dojo');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('library-shortcuts')).toBeNull();
  });

  it('opens another course at page one, without the search it was left with', () => {
    setLiveCatalog(makeArraysCatalog(51), 'static', runtime);
    const saved = {
      scope: '/',
      facets: { difficulty: 'Easy' },
      page: 1,
      query: 'drill',
      lastOpenedId: 'valid-palindrome',
    };
    sessionStorage.setItem('linear-pad:studio-library-view', JSON.stringify(saved));
    nav.activeTrackId = 'data-structures';
    nav.activeCategoryId = 'arrays';
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    expect((search as HTMLInputElement).value).toBe('');
    // Filter chips travel with the learner; the page, search and place stay behind.
    expect(screen.getByRole('button', { name: 'Remove Easy filter' })).toBeTruthy();
    expect(screen.getByText('1–50 of 50')).toBeTruthy();
    expect(document.querySelector('.is-last-opened')).toBeNull();
  });

  it('restores the page and search in the course it was saved under', () => {
    setLiveCatalog(makeArraysCatalog(51), 'static', runtime);
    sessionStorage.setItem(
      'linear-pad:studio-library-view',
      JSON.stringify({ scope: 'data-structures/arrays', page: 1, query: '' }),
    );
    nav.activeTrackId = 'data-structures';
    nav.activeCategoryId = 'arrays';
    render(<StudioGallery />);
    expect(screen.getByText('51–51 of 51')).toBeTruthy();
  });

  it('keeps library keys and / working under the non-modal cookie banner', () => {
    render(
      <>
        <div role="dialog" aria-modal="false" aria-label="Cookie preferences">
          <button tabIndex={0} type="button">
            Accept
          </button>
        </div>
        <StudioGallery query="" />
      </>,
    );
    pressKey('j');
    expect(focusedLabel()).toMatch(/^Open /);
    pressKey('/');
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' }),
    );
  });

  it('leaves row keys to an open menu', () => {
    render(
      <>
        <div role="menu">
          <button tabIndex={0} type="button" role="menuitem">
            Rename
          </button>
        </div>
        <StudioGallery query="" />
      </>,
    );
    const item = screen.getByRole('menuitem', { name: 'Rename' });
    item.focus();
    fireEvent.keyDown(item, { key: 'r' });
    fireEvent.keyDown(item, { key: 'j' });
    expect(nav.openProblem).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(item);
    // Even with focus elsewhere, an open menu owns the keyboard.
    item.blur();
    pressKey('j');
    expect(focusedLabel()).toBeNull();
  });

  it('cycles a header through ascending, descending and back to library order', () => {
    render(<StudioGallery query="" />);
    const title = screen.getByRole('button', { name: /^Title/ });
    const header = title.closest('th')!;
    fireEvent.click(title);
    expect(header.getAttribute('aria-sort')).toBe('ascending');
    fireEvent.click(title);
    expect(header.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(title);
    expect(header.getAttribute('aria-sort')).toBe('none');
    expect(
      screen
        .getByRole('button', { name: '# Recommended order' })
        .closest('th')
        ?.getAttribute('aria-sort'),
    ).toBe('ascending');
  });

  it('drops a remembered sort whose column this layout hides', () => {
    sessionStorage.setItem(
      'linear-pad:studio-library-view',
      JSON.stringify({ scope: '/', sort: { key: 'game', dir: 'desc' } }),
    );
    setLiveCatalog(makeCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    // Lessons only: no Game column, so the table falls back to library order.
    expect(screen.queryByRole('columnheader', { name: /Game/ })).toBeNull();
    expect(
      screen
        .getByRole('button', { name: '# Recommended order' })
        .closest('th')
        ?.getAttribute('aria-sort'),
    ).toBe('ascending');
  });

  it('collapses and expands the filter rail smoothly', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    expect(screen.getByRole('group', { name: 'Status' })).toBeTruthy();
    const collapseBtn = screen.getByRole('button', { name: 'Collapse filters' });
    fireEvent.click(collapseBtn);
    expect(screen.queryByRole('group', { name: 'Status' })).toBeNull();
    const expandBtn = screen.getByRole('button', { name: 'Expand filters' });
    expect(document.activeElement).toBe(expandBtn);
    fireEvent.click(expandBtn);
    expect(screen.getByRole('group', { name: 'Status' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Collapse filters' }));
  });

  it('offers each filter once and counts only the learner’s own choices', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    const rail = screen.getByTestId('studio-gallery-facets');
    // The default Problems view is not a filter the learner set.
    const badge = () => rail.querySelector('.studio-gallery-rail__badge')?.textContent ?? null;
    expect(badge()).toBeNull();
    expect(within(rail).queryByRole('button', { name: 'Reset' })).toBeNull();
    expect(within(rail).getAllByRole('button', { name: 'Easy' })).toHaveLength(1);
    // Counts are shown, and spoken as each control's description.
    const easy = within(rail).getByRole('button', { name: 'Easy' });
    expect(document.getElementById(easy.getAttribute('aria-describedby')!)?.textContent).toBe('1');
    expect(within(rail).getAllByRole('button', { name: 'Saved' })).toHaveLength(1);
    expect(within(rail).queryByRole('toolbar')).toBeNull();

    fireEvent.click(within(rail).getByRole('button', { name: 'Easy' }));
    expect(badge()).toBe('1 active');
    expect(screen.getByRole('link', { name: /Open Valid palindrome/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Open Two sum II/ })).toBeNull();
    fireEvent.click(within(rail).getByRole('button', { name: 'Reset' }));
    expect(screen.getByRole('link', { name: /Open Two sum II/ })).toBeTruthy();
  });

  it('clears multiple active filter chips atomically via Clear all without re-applying course scope', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    nav.activeTrackId = 'arrays';
    nav.activeCategoryId = 'searching';
    render(<StudioGallery query="" />);

    const activeBar = screen.getByLabelText('Active filters');
    expect(within(activeBar).getByText('2 active')).toBeTruthy();
    fireEvent.click(within(activeBar).getByRole('button', { name: 'Clear all' }));
    expect(nav.enterBrowse).toHaveBeenCalledTimes(1);
    expect(nav.enterBrowse).toHaveBeenCalledWith();
  });

  it('switches to grouped view and updates row bookmark and list badges cleanly', () => {
    setLiveCatalog(makeArraysCatalog(), 'static', runtime);
    render(<StudioGallery query="" />);
    fireEvent.click(screen.getByRole('button', { name: 'Group problems by topic' }));
    const grouped = screen.getByTestId('studio-library-grouped-view');
    expect(within(grouped).getByText('Two sum II (sorted)')).toBeTruthy();
    fireEvent.click(within(grouped).getByRole('button', { name: 'Save Valid palindrome' }));
    expect(bookmarksSnapshot().itemIds).toEqual(['valid-palindrome']);
  });

  it('starts keyboard suggestions on the first hit and moves back to the last', () => {
    render(<StudioGallery />);
    const search = screen.getByRole('combobox', { name: 'Search lessons, problems, and topics' });
    fireEvent.change(search, { target: { value: 'arrays' } });
    const options = screen.getAllByRole('option');
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(search.getAttribute('aria-activedescendant')).toBe(options[0]?.id);
    fireEvent.keyDown(search, { key: 'Escape' });
    fireEvent.change(search, { target: { value: 'sum' } });
    const matches = screen.getAllByRole('option');
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    expect(search.getAttribute('aria-activedescendant')).toBe(matches.at(-1)?.id);
  });
});
