/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { LandingPage } from './LandingPage';
import './LandingPricing';

const enterCanvas = vi.fn();
const enterProblemInMode = vi.fn();
const enterLearn = vi.fn();
const enterPlans = vi.fn();
const enterMobile = vi.fn();
const enterExperiments = vi.fn();
const enterMindMaps = vi.fn();
const enterAbout = vi.fn();
const enterProfile = vi.fn();
const enterPricing = vi.fn();
const enterCourseMap = vi.fn();
const enterBrowse = vi.fn();
const enterScenes = vi.fn();
const enterMemoryLanguage = vi.fn();
const enterMemoryRooms = vi.fn();
const enterCertifications = vi.fn();
const enterMemoryAlphabet = vi.fn();
const enterProblems = vi.fn();
const enterOnboarding = vi.fn();
const enterDojo = vi.fn();
const enterPatternVerse = vi.fn();
const enterArticles = vi.fn();
const enterJobs = vi.fn();
const openProblem = vi.fn();
const navigateToAppUrl = vi.fn();
const mediaQueryState = vi.hoisted(() => ({ reducedMotion: false }));
const trackMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/analytics/track', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/analytics/track')>()),
  track: trackMock,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceAppearance: vi.fn(),
  useWorkspaceNavigation: vi.fn(),
  readLastItemId: vi.fn(),
}));

// Plain landing links route through the optional navigation context.
vi.mock('@/store/workspace/useWorkspace', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/workspace/useWorkspace')>()),
  useOptionalWorkspaceNavigation: () => ({ navigateToAppUrl }),
}));

vi.mock('@/lib/utils/useMediaQuery', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/utils/useMediaQuery')>()),
  useIsMobile: () => true,
}));

vi.mock('@/lib/utils/useReducedMotion', () => ({
  useReducedMotion: () => mediaQueryState.reducedMotion,
  readReducedMotion: () => mediaQueryState.reducedMotion,
}));

vi.mock('@/store/persistence', () => ({
  useProgress: () => ({ stats: {}, mistakes: [] }),
  readStorageText: () => null,
  writeStorageText: () => {},
}));

vi.mock('@/shell/auth/AuthButton', () => ({
  AuthButton: () => null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: vi.fn(),
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => {
  const flagMock = vi.fn();
  return {
    useFeatureFlag: flagMock,
    // Same answers as `useFeatureFlag`, so one mock drives every gate on the page.
    useFeatureFlagReader: () => (key: string) => flagMock(key) as boolean,
    useFeatureGate: () => (keys: readonly string[]) => keys.every((key) => flagMock(key)),
  };
});

const freeSetState = vi.hoisted(() => ({ enabled: false }));
// The free-tier banner reads the viewer's premium_content entitlement, which
// would otherwise fetch /api/billing/plans for the signed-in cases below.
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/premiumFeatures')>()),
  usePremiumFeature: () => ({ allowed: false, resolved: true, loading: false }),
}));
vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => ({
    enabled: freeSetState.enabled,
    itemIds: [],
    guestTasteCount: 1,
  }),
}));

vi.mock('@/lib/search/searchEvents', () => ({
  openGlobalSearch: vi.fn(),
}));

const openInterviewCanvasTab = vi.hoisted(() => vi.fn());
vi.mock('@/lib/navigation/openInterviewCanvas', () => ({ openInterviewCanvasTab }));

// Landing pricing renders from FALLBACK_PLANS; keep the catalog fetch off the network.
vi.mock('@linearbits/shared/billing/api', () => ({
  fetchBillingCatalog: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/lib/appUrls', () => ({
  getCompanyUrl: (path = '') => `https://company.test${path}`,
}));

import { readLastItemId, useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { HOME_FAQ } from '@/lib/seo';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';
import { resetConsentForTests, setConsent } from '@/lib/consent/consentStore';
import { buildFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { FALLBACK_PLAN_ALLOWANCES } from '@/surfaces/commerce/billing/catalog/planAllowances';
import { getLiveCatalog } from '@/content/catalogStore';
import { siteStatsFromCatalog } from '@/shell/config/siteStats';

function liveFaqAnswer() {
  const { freeCount, problemCount } = siteStatsFromCatalog(getLiveCatalog());
  return buildFreeTierCopy(
    freeCount,
    FALLBACK_PLAN_ALLOWANCES.pro?.sandbox_runs ?? null,
    FALLBACK_PLAN_ALLOWANCES.pro?.debug_traces ?? null,
    problemCount,
    FALLBACK_PLAN_ALLOWANCES.free?.sandbox_runs ?? null,
  ).faqAnswer;
}

const mockUseWorkspaceAppearance = vi.mocked(useWorkspaceAppearance);
const mockUseWorkspaceNavigation = vi.mocked(useWorkspaceNavigation);
const mockReadLastItemId = vi.mocked(readLastItemId);
const mockUseAuthOptional = vi.mocked(useAuthOptional);
const mockUseFeatureFlag = vi.mocked(useFeatureFlag);

function mockWorkspace() {
  mockUseWorkspaceAppearance.mockReturnValue({
    theme: 'dark',
    setTheme: vi.fn(),
    palette: 'default',
    setPalette: vi.fn(),
    density: 'compact',
  } as unknown as ReturnType<typeof useWorkspaceAppearance>);
  mockUseWorkspaceNavigation.mockReturnValue({
    enterBrowse,
    enterCanvas,
    enterCourseMap,
    enterProblemInMode,
    enterMobile,
    enterLearn,
    enterPlans,
    enterProfile,
    enterPricing,
    enterAbout,
    enterMindMaps,
    enterExperiments,
    enterScenes,
    enterMemoryLanguage,
    enterMemoryRooms,
    enterCertifications,
    enterMemoryAlphabet,
    enterProblems,
    enterOnboarding,
    enterDojo,
    enterPatternVerse,
    enterArticles,
    enterJobs,
    openProblem,
    navigateToAppUrl,
  } as unknown as ReturnType<typeof useWorkspaceNavigation>);
}

/** Every test starts signed out, with the shipped feature flags on. */
function setNav() {
  mockWorkspace();
  mockUseAuthOptional.mockReturnValue(null as unknown as ReturnType<typeof useAuthOptional>);
  mockReadLastItemId.mockReturnValue(null);
  // Preview audience switches ship off, as they do in production.
  mockUseFeatureFlag.mockImplementation(
    (flag: Parameters<typeof useFeatureFlag>[0]) =>
      flag !== 'tech' && flag !== 'ai_coach' && flag !== 'jobs_customers',
  );
}

describe('LandingPage navigation', () => {
  beforeEach(() => {
    freeSetState.enabled = false;
    mediaQueryState.reducedMotion = false;
    vi.clearAllMocks();
    setNav();
    delete (window as unknown as Record<string, unknown>).__lpConsent;
    resetConsentForTests();
    localStorage.removeItem('linear-pad:experiment:landing-hero-copy');
  });

  /*
   * The page-level suite covers what LandingPage itself owns: the FAQ it
   * publishes as FAQPage markup, the free-tier copy switch, the footer, and
   * that every navigation callback it wires reaches the workspace router.
   * It also walks the page's bands end to end: the free-room CTAs, the
   * journey map, the feature atlas, the Jobs + Prep band and BigO City.
   */

  it('no longer exposes the retired Job Hunt Hub entry point', () => {
    render(<LandingPage />);
    expect(screen.queryByRole('button', { name: /job hunt/i })).toBeNull();
  });

  it('strengthens the landing header glass after the page begins scrolling', () => {
    const { container } = render(<LandingPage />);
    const shell = container.querySelector('.landing-experience-shell');
    const scroll = container.querySelector('.lp-scroll');
    expect(shell?.classList.contains('mk')).toBe(true);
    expect(shell?.hasAttribute('data-header-stuck')).toBe(false);
    expect(scroll).toBeTruthy();
    if (!(scroll instanceof HTMLElement)) return;

    // Every landing render reads the feature flags, so a stable call count
    // across the crossings means the flag flip did not re-render the page.
    const rendersBefore = mockUseFeatureFlag.mock.calls.length;
    scroll.scrollTop = 24;
    fireEvent.scroll(scroll);
    expect(shell?.hasAttribute('data-header-stuck')).toBe(true);

    scroll.scrollTop = 0;
    fireEvent.scroll(scroll);
    expect(shell?.hasAttribute('data-header-stuck')).toBe(false);
    expect(mockUseFeatureFlag.mock.calls.length).toBe(rendersBefore);
  });

  it('keeps a company footer below the first fold', async () => {
    render(<LandingPage />);
    expect(await screen.findByRole('contentinfo')).toBeTruthy();
  });

  it('aims every footer section jump at a band the landing paints', async () => {
    render(<LandingPage />);
    const footer = await screen.findByRole('contentinfo');
    const jumps = Array.from(footer.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
    expect(jumps.length).toBeGreaterThan(0);
    for (const jump of jumps) {
      const id = jump.getAttribute('href')!.slice(1);
      expect(document.getElementById(id), `#${id}`).toBeTruthy();
    }
  });

  it('follows a section fragment after the landing mounts', async () => {
    const previousUrl = window.location.href;
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, 'scrollIntoView');
    window.history.replaceState(null, '', '/home#features');
    try {
      render(<LandingPage />);
      await waitFor(() => {
        expect(scrollIntoView.mock.contexts).toContain(document.getElementById('features'));
      });
    } finally {
      scrollIntoView.mockRestore();
      window.history.replaceState(null, '', previousUrl);
    }
  });

  it('renders the FAQ it publishes as FAQPage markup', async () => {
    render(<LandingPage />);
    const faq = await screen.findByRole('region', { name: /frequently asked questions/i });
    for (const { question } of HOME_FAQ) {
      expect(within(faq).getByText(question)).toBeTruthy();
    }
    const tokenQuestions = within(faq)
      .getAllByRole('group')
      .map((entry) => entry.querySelector('summary')?.textContent ?? '')
      .filter((question) => /token/i.test(question));
    expect(tokenQuestions).toHaveLength(0);
    const answer = liveFaqAnswer();
    expect(within(faq).getByText(answer)).toBeTruthy();
    const schema = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
      .map((node) => node.textContent ?? '')
      .join('');
    expect(schema).toContain(JSON.stringify(answer));
  });

  it('keeps the Easy-only FAQ across legacy free-set settings', async () => {
    const { rerender } = render(<LandingPage />);
    const faq = await screen.findByRole('region', { name: /frequently asked questions/i });
    const answer = liveFaqAnswer();
    expect(answer).toContain('free Easy problems, lessons, and Memory Rooms without an account');
    expect(answer).toContain('Your progress stays in this browser');
    expect(answer).not.toMatch(/20 (core|free) problems|saved learning/i);
    expect(within(faq).getByText(answer)).toBeTruthy();

    freeSetState.enabled = true;
    rerender(<LandingPage />);
    const enabled = screen.getByRole('region', { name: /frequently asked questions/i });
    expect(within(enabled).getByText(answer)).toBeTruthy();
  });

  it('paints a remembered hero arm immediately without withholding the words', () => {
    setConsent(true);
    localStorage.setItem('linear-pad:experiment:landing-hero-copy', 'category-first');
    render(<LandingPage />);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'See the pattern. Code it from memory.',
      }),
    ).toBeTruthy();
    expect(document.querySelector('.lp-hero')?.hasAttribute('data-hero-settling')).toBe(false);
  });

  it('sends the hero CTA straight to Two Sum with the welcome dock requested', () => {
    render(<LandingPage />);
    const cta = screen.getAllByRole('link', { name: PRIMARY_CTA })[0]!;
    expect(cta.getAttribute('href')).toBe('/learn/studio?item=prep-arrays-two-sum');
    fireEvent.click(cta);
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/studio?item=prep-arrays-two-sum');
    expect(localStorage.getItem('linear-pad:welcome-dock-request')).not.toBeNull();
    // No consent at mount: the arm is the default and already settled.
    expect(trackMock).toHaveBeenCalledWith('hero_cta_click', {
      surface: 'landing',
      placement: 'hero',
      variant: 'problem-first',
    });
    expect(enterOnboarding).not.toHaveBeenCalled();
    expect(openProblem).not.toHaveBeenCalled();
  });

  it('sends the final CTA into the same free room', () => {
    render(<LandingPage />);
    const ctas = screen.getAllByRole('link', { name: PRIMARY_CTA });
    fireEvent.click(ctas.at(-1)!);
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/studio?item=prep-arrays-two-sum');
    expect(trackMock).toHaveBeenCalledWith(
      'hero_cta_click',
      expect.objectContaining({ placement: 'final' }),
    );
  });

  it('draws the journey with both memory stops marked', () => {
    render(<LandingPage />);
    const journey = screen.getByRole('region', {
      name: /from reading a problem to explaining your solution/i,
    });
    const stops = within(journey).getAllByRole('article');
    // Jobs access is off for guests (jobs_customers ships off), so seven stops.
    expect(stops.map((stop) => stop.getAttribute('aria-labelledby'))).toEqual([
      'lp-stop-read',
      'lp-stop-watch',
      'lp-stop-remember',
      'lp-stop-rebuild',
      'lp-stop-recall',
      'lp-stop-play',
      'lp-stop-rehearse',
    ]);
    const memory = journey.querySelectorAll('.lp-stop[data-memory]');
    expect(Array.from(memory, (node) => node.querySelector('h3')?.textContent)).toEqual([
      'Picture the cabinet',
      'Review the pattern',
    ]);
    const watch = within(journey).getByRole('link', { name: 'Watch Two Sum' });
    expect(watch.getAttribute('href')).toBe(
      '/learn/studio?item=prep-arrays-two-sum&mode=visualize&focus=problem',
    );
    fireEvent.click(watch);
    expect(navigateToAppUrl).toHaveBeenCalledWith(watch.getAttribute('href'));

    // The finish line starts the map at stop 01: the free room.
    fireEvent.click(within(journey).getByRole('link', { name: 'Start with Two Sum' }));
    expect(navigateToAppUrl).toHaveBeenLastCalledWith('/learn/studio?item=prep-arrays-two-sum');
    expect(trackMock).toHaveBeenCalledWith(
      'hero_cta_click',
      expect.objectContaining({ placement: 'demo' }),
    );
  });

  it('switches sample pattern tabs and practice steps inside the interactive hero demo', () => {
    render(<LandingPage />);

    const tablist = screen.getByRole('tablist', { name: 'Sample interview patterns' });
    const tabs = within(tablist).getAllByRole('tab');
    const twoSumTab = tabs[0]!;
    const bfsTab = within(tablist).getByRole('tab', { name: /Breadth-first search/ });
    expect(twoSumTab.getAttribute('aria-selected')).toBe('true');

    // Switch pattern via tab click + switch retention loop stage
    fireEvent.click(bfsTab);
    expect(bfsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/Count the nodes in the queue/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '2. Trace the steps' }));
    expect(screen.getByText('Level 0 · Visit the root')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(screen.getByText('Level 1 · Visit 9 and 20')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(screen.getByText(/Return \[\[3\], \[9, 20\], \[15\]\]/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '3. Recall the code' }));
    expect(screen.getByText(/Fill in this line/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal line' }));
    expect(screen.queryByText(/Fill in this line/i)).toBeNull();
    expect(screen.getByRole('tabpanel').textContent).toContain('size = len(q)');
  });

  it('lists every tool in the atlas and opens each in the app', () => {
    render(<LandingPage />);
    const atlas = screen.getByRole('region', {
      name: 'Tools for coding interviews',
    });
    for (const name of ['Picture a pattern', 'Study the code', 'Test your skills']) {
      expect(within(atlas).getByRole('heading', { name })).toBeTruthy();
    }
    const rooms = within(atlas).getByRole('link', { name: 'Memory Rooms' });
    expect(rooms.getAttribute('href')).toBe('/learn/memory-rooms');
    fireEvent.click(rooms);
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/memory-rooms');
    expect(within(atlas).getByRole('link', { name: 'Game Dojos' }).getAttribute('href')).toBe(
      '/learn/dojo',
    );
    // Jobs needs access the guest does not have.
    expect(within(atlas).queryByRole('link', { name: 'Jobs' })).toBeNull();
  });

  it('gates each atlas tile by the flags of the route it opens', () => {
    // Shipped flags: `tech` is off, so its tile must not open "… is unavailable".
    const { unmount } = render(<LandingPage />);
    let atlas = screen.getByRole('region', {
      name: 'Tools for coding interviews',
    });
    expect(within(atlas).queryByRole('link', { name: 'Full-Stack Hub' })).toBeNull();
    expect(within(atlas).queryByRole('link', { name: /AI Coach/ })).toBeNull();
    expect(within(atlas).getByRole('link', { name: 'My Scratch' })).toBeTruthy();
    expect(within(atlas).getByRole('link', { name: 'Analytics' })).toBeTruthy();
    unmount();

    const off = new Set(['scratch', 'learning_analytics', 'jobs_customers']);
    mockUseFeatureFlag.mockImplementation(
      (flag: Parameters<typeof useFeatureFlag>[0]) => !off.has(flag),
    );
    render(<LandingPage />);
    atlas = screen.getByRole('region', { name: 'Tools for coding interviews' });
    expect(within(atlas).getByRole('link', { name: 'Full-Stack Hub' })).toBeTruthy();
    expect(within(atlas).getByRole('link', { name: 'AI Coach · Pro' })).toBeTruthy();
    expect(within(atlas).queryByRole('link', { name: 'My Scratch' })).toBeNull();
    expect(within(atlas).queryByRole('link', { name: 'Analytics' })).toBeNull();
  });

  it('hides BigO City and the Learn tools when Learn is off', () => {
    mockUseFeatureFlag.mockImplementation(
      (flag: Parameters<typeof useFeatureFlag>[0]) =>
        flag !== 'learn' && flag !== 'tech' && flag !== 'ai_coach' && flag !== 'jobs_customers',
    );
    render(<LandingPage />);
    expect(screen.queryByRole('link', { name: 'Enter BigO City' })).toBeNull();
    const lede = document.querySelector('.lp-hero__lede')?.textContent ?? '';
    expect(lede).not.toMatch(/replays|code runner/);
    expect(lede).toMatch(/Memory Room/);
  });

  it('explains Memory Rooms with a real example', () => {
    render(<LandingPage />);
    const memory = screen.getByRole('region', { name: /inside a Memory Room/i });
    const scenes = within(memory).getByRole('list', { name: 'Memory scenes' });
    expect(within(scenes).getAllByRole('img').length).toBeGreaterThan(0);
    fireEvent.click(within(memory).getByRole('link', { name: 'Browse Memory Rooms' }));
    expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/memory-rooms');
  });

  it('opens BigO City from its own band and keeps the jobs half off for guests without access', () => {
    render(<LandingPage />);
    fireEvent.click(screen.getByRole('link', { name: 'Enter BigO City' }));
    expect(enterMemoryLanguage).toHaveBeenCalled();
    // Jobs needs access the guest does not have: the Career Companion stays off.
    expect(screen.queryByRole('search', { name: 'Search tech jobs' })).toBeNull();
    expect(
      screen.queryByRole('region', {
        name: 'Find your next engineering role',
      }),
    ).toBeNull();
    expect(document.querySelector('.lp-hero')?.getAttribute('data-hero-mode')).toBe('prep');
    expect(document.querySelector('.lp-hero__lede')?.textContent).not.toMatch(/jobs board/);
  });

  describe('with Jobs open', () => {
    beforeEach(() => {
      mockUseFeatureFlag.mockImplementation(
        (flag: Parameters<typeof useFeatureFlag>[0]) => flag !== 'tech' && flag !== 'ai_coach',
      );
    });

    it('keeps the hero anchored on Memory Language and retention even when Jobs is open', () => {
      render(<LandingPage />);
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: 'Practice for coding interviews one pattern at a time.',
        }),
      ).toBeTruthy();
      expect(screen.queryByRole('search', { name: 'Search tech jobs' })).toBeNull();
      expect(screen.getByRole('tablist', { name: 'Sample interview patterns' })).toBeTruthy();
    });

    it('links to Linear Jobs and its job search from the secondary band', () => {
      render(<LandingPage />);
      const companion = screen.getByRole('region', {
        name: 'Find your next engineering role',
      });
      expect(companion.getAttribute('data-tier')).toBe('secondary');
      const jobsCta = within(companion).getByRole('link', {
        name: /Open Linear Jobs/i,
      });
      expect(jobsCta.getAttribute('href')).toBe('/jobs');
      fireEvent.click(jobsCta);
      expect(enterJobs).toHaveBeenCalledOnce();
      expect(
        within(companion).getByRole('link', { name: 'Browse open roles' }).getAttribute('href'),
      ).toBe('/jobs/search');
    });

    it('keeps the free room primary in the hero even when Jobs is enabled', () => {
      render(<LandingPage />);
      const ctas = screen.getAllByRole('link', { name: PRIMARY_CTA });
      const heroCta = ctas.find((el) => Boolean(el.closest('.lp-hero')))!;
      expect(heroCta).toBeTruthy();
      fireEvent.click(heroCta);
      expect(navigateToAppUrl).toHaveBeenCalledWith('/learn/studio?item=prep-arrays-two-sum');
    });

    it('groups Linear Jobs tools separately from Learn', () => {
      render(<LandingPage />);
      const atlas = screen.getByRole('region', {
        name: 'Tools for coding interviews',
      });
      const secondary = atlas.querySelector('.lp-atlas-supporting[data-tier="secondary"]')!;
      expect(secondary).toBeTruthy();
      for (const [name, href] of [
        ['Find Jobs', '/jobs/search'],
        ['Résumés', '/jobs/resumes'],
        ['Pipeline', '/jobs/pipeline'],
        ['AI Apply · Pro', '/jobs/apply/ai'],
      ] as const) {
        expect(
          within(secondary as HTMLElement)
            .getByRole('link', { name })
            .getAttribute('href'),
        ).toBe(href);
      }
      const footer = screen.getByRole('contentinfo', { name: 'Site footer' });
      fireEvent.click(within(footer).getByRole('link', { name: 'Jobs' }));
      expect(enterJobs).toHaveBeenCalled();
    });

    it('answers the Jobs question in the FAQ after the core memory prep questions', () => {
      render(<LandingPage />);
      const faq = screen.getAllByRole('region', { name: /frequently asked questions/i }).at(-1)!;
      expect(within(faq).getByText('Can I search for tech jobs on LinearBits?')).toBeTruthy();
      const graphs = Array.from(
        document.querySelectorAll('script[type="application/ld+json"]'),
        (node) => node.textContent ?? '',
      ).join('');
      expect(graphs).toContain('Can I search for tech jobs on LinearBits?');
    });

    it('offers Two Sum, the problem library and Linear Jobs at the end', () => {
      render(<LandingPage />);
      const final = screen.getByRole('region', {
        name: 'Start with the Two Sum Memory Room',
      });
      expect(
        within(final).getByRole('link', { name: 'Browse problems' }).getAttribute('href'),
      ).toBe('/learn/studio');
      expect(
        within(final).getByRole('link', { name: 'Open Linear Jobs' }).getAttribute('href'),
      ).toBe('/jobs');
    });
  });

  it('offers a signed-in learner their last problem instead of the library', () => {
    mockUseAuthOptional.mockReturnValue({
      profile: { id: 'u1' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    mockReadLastItemId.mockReturnValue('two-sum-sorted');
    render(<LandingPage />);
    fireEvent.click(screen.getByRole('button', { name: /^Continue Two Sum II/ }));
    expect(enterProblemInMode).toHaveBeenCalledWith('two-sum-sorted', 'learn');
  });
});
