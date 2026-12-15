/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { DOJO_HUB_TITLE } from '@/surfaces/learning/dojo/dojoHubCopy';
import { useNavItems } from './navItems';

const nav = vi.hoisted(() => ({
  route: 'workspace' as string,
  hubPage: 'gallery' as string,
  problemFocused: false,
  enterLearn: vi.fn(),
  enterResume: vi.fn(),
  enterJobs: vi.fn(),
  enterBrowse: vi.fn(),
  enterPlans: vi.fn(),
  enterScratch: vi.fn(),
  enterCourseMap: vi.fn(),
  enterDojo: vi.fn(),
  enterScenes: vi.fn(),
  enterMindMaps: vi.fn(),
  enterMobile: vi.fn(),
  enterGames: vi.fn(),
  enterTech: vi.fn(),
  enterCertifications: vi.fn(),
  enterProblems: vi.fn(),
  enterMemoryLanguage: vi.fn(),
  enterArticles: vi.fn(),
  enterRoomsStudio: vi.fn(),
  enterMemoryRooms: vi.fn(),
  enterMemoryAlphabet: vi.fn(),
  enterExperiments: vi.fn(),
  enterInterviews: vi.fn(),
  enterCalendly: vi.fn(),
  enterStore: vi.fn(),
  enterPricing: vi.fn(),
  enterProfile: vi.fn(),
  enterAbout: vi.fn(),
  enterAdmin: vi.fn(),
  enterErp: vi.fn(),
}));

const flags = vi.hoisted(() => ({
  learn: true,
  plans: true,
  billing: true,
  mobile: true,
  interview: true,
  dojo: true,
  games: false,
  scenes: true,
  memory_rooms: false,
  memory_alphabet: false,
  mind_maps: true,
  tech: true,
  certifications: false,
  experiments: true,
  feedback: true,
  articles: true,
  scratch: true,
  learn_tour: true,
  memory_language: true,
  rooms_studio: true,
  learning_analytics: true,
  referrals: false,
  resume_studio: true,
  jobs: true,
  jobs_customers: false,
  erp: false,
}));

const mockAuth = vi.hoisted(() => ({
  present: false as boolean,
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: true,
  profile: null as {
    id: string;
    email?: string;
    is_anonymous?: boolean;
    admin_role?: string;
    admin_modules?: Record<string, string>;
  } | null,
}));

function signIn() {
  mockAuth.present = true;
  mockAuth.configured = true;
  mockAuth.loading = false;
  mockAuth.authUnavailable = false;
  mockAuth.isAnonymous = false;
  mockAuth.profile = { id: 'u1' };
}

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: keyof typeof flags) => flags[key],
  useFeatureGate: () => (keys: readonly (keyof typeof flags)[]) => keys.every((key) => flags[key]),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    mockAuth.present
      ? {
          configured: mockAuth.configured,
          loading: mockAuth.loading,
          authUnavailable: mockAuth.authUnavailable,
          isAnonymous: mockAuth.isAnonymous,
          profile: mockAuth.profile,
        }
      : null,
}));

const perms = vi.hoisted(() => ({ adminRole: null as string | null }));
const entitlements = vi.hoisted(() => ({
  present: false,
  loading: false,
  me: {} as object | null,
  isAdmin: false,
  can: (feature: string) => feature !== 'personalization',
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    entitlements.present
      ? {
          loading: entitlements.loading,
          me: entitlements.me,
          isAdmin: entitlements.isAdmin,
          can: entitlements.can,
          fullCatalog: null,
        }
      : null,
}));
const premium = vi.hoisted(() => ({ allowed: true }));

// Only resolveAdminRole is overridden — the admin-console entry is driven from
// a fixture role here. The rest of the module stays real so the feedback
// entry's label is decided by the actual grant logic rather than by a stub of
// it, which is the whole thing those tests are checking.
vi.mock('@linearbits/shared/permissions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/shared/permissions')>();
  return { ...actual, resolveAdminRole: () => perms.adminRole };
});

vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  PROBLEM_SCENES: 'problem_scenes',
  usePremiumFeature: () => ({ allowed: premium.allowed }),
}));

const planLocks = vi.hoisted(() => new Set<string>());
vi.mock('@/surfaces/learning/learn/premium/featurePlanLock', () => ({
  useFeaturePlanAccess: (feature: string) => ({
    open: !planLocks.has(feature),
    locked: planLocks.has(feature),
    minPlan: 'pro',
    sessionExpired: false,
  }),
}));

vi.mock('@/shell/workspace/ShortcutsOverlay', () => ({
  openShortcutsHelp: vi.fn(),
}));

const requestLearnTourReplay = vi.hoisted(() => vi.fn());
const requestPageTour = vi.hoisted(() => vi.fn());

vi.mock('@/surfaces/learning/learn/tour', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/tour')>()),
  requestLearnTourReplay,
  requestPageTour,
}));

const prefetchMemoryRooms = vi.hoisted(() => vi.fn());
const prefetchMemoryAlphabetPage = vi.hoisted(() => vi.fn());
const prefetchMemoryAlphabetContent = vi.hoisted(() => vi.fn());

vi.mock('@/shell/prefetchRouteChunks', () => ({
  prefetchWorkspaceRoute: vi.fn(),
  prefetchLearnDashboard: vi.fn(),
  prefetchPlansSurface: vi.fn(),
  prefetchScratchPad: vi.fn(),
  prefetchCertificationsPage: vi.fn(),
  prefetchPublicProblemsPage: vi.fn(),
  prefetchDojoRouteRoot: vi.fn(),
  prefetchMemoryRooms,
  prefetchMemoryAlphabetPage,
  prefetchMemoryAlphabetContent,
}));

vi.mock('@/lib/appUrls', () => ({
  getCompanyUrl: (path = '') => `https://company.test${path}`,
}));

vi.mock('@/lib/featureFlags', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/featureFlags')>();
  return {
    ...actual,
    isExtendedFeatureFlagEnabled: (
      ...args: Parameters<typeof actual.isExtendedFeatureFlagEnabled>
    ) => (args[1] === 'erp' ? flags.erp : actual.isExtendedFeatureFlagEnabled(...args)),
  };
});

vi.mock('@/lib/featureFlags/experimentsAccess', () => ({
  isExperimentsEnabled: () => flags.experiments,
}));

// The real hook lazy-imports every installed pack after mount; that import can
// outlive this file and trip Vitest's environment teardown.
vi.mock('@/lib/extensions/navStore', () => ({
  useLoadedExtensionNavItems: () => [],
}));

describe('useNavItems', () => {
  beforeEach(() => {
    perms.adminRole = null;
    flags.learn = true;
    flags.plans = true;
    flags.billing = true;
    flags.mobile = true;
    flags.interview = true;
    flags.dojo = true;
    flags.games = false;
    flags.scenes = true;
    flags.memory_rooms = false;
    flags.memory_alphabet = false;
    flags.mind_maps = true;
    flags.tech = true;
    flags.certifications = false;
    flags.experiments = true;
    flags.feedback = true;
    flags.articles = true;
    flags.scratch = true;
    flags.learn_tour = true;
    flags.memory_language = true;
    flags.rooms_studio = true;
    flags.learning_analytics = true;
    flags.resume_studio = true;
    flags.jobs = true;
    flags.jobs_customers = false;
    flags.erp = false;
    premium.allowed = true;
    mockAuth.present = false;
    mockAuth.configured = true;
    mockAuth.loading = false;
    mockAuth.authUnavailable = false;
    mockAuth.isAnonymous = true;
    mockAuth.profile = null;
    for (const value of Object.values(nav)) {
      if (typeof value === 'function') (value as ReturnType<typeof vi.fn>).mockClear?.();
    }
    requestLearnTourReplay.mockClear();
    requestPageTour.mockClear();
    planLocks.clear();
  });

  it('marks plan-held destinations locked wherever the registry lists them', () => {
    signIn();
    planLocks.add('plans');
    planLocks.add('canvas');
    const { result } = renderHook(() => useNavItems());

    const practice = result.current.primary.find((item) => item.id === 'plans');
    expect(practice?.planLocked).toBe(true);
    const toolsMenu = result.current.primary.find((item) => item.id === 'tools')?.menu ?? [];
    expect(toolsMenu.find((item) => item.id === 'interviews')?.planLocked).toBe(true);
    // Games stay open on this plan, so the Dojo entry carries no lock.
    expect(toolsMenu.find((item) => item.id === 'dojo')?.planLocked).toBeUndefined();
    const problems = result.current.primary
      .find((item) => item.id === 'courses')
      ?.menu?.find((item) => item.id === 'library');
    expect(problems).toBeDefined();
    expect(problems?.planLocked).toBeUndefined();
  });

  it('draws no lock while the plan holds every destination', () => {
    signIn();
    const { result } = renderHook(() => useNavItems());
    const everyItem = [
      ...result.current.primary.flatMap((item) => [item, ...(item.menu ?? [])]),
      ...result.current.groups.flatMap((group) => group.items),
    ];
    expect(everyItem.some((item) => item.planLocked)).toBe(false);
  });

  it('hides Articles from a regular signed-in learner', () => {
    signIn();
    const { result } = renderHook(() => useNavItems());
    const knowledge = result.current.groups.find((group) => group.id === 'knowledge');
    expect(knowledge?.items.map((item) => item.id)).not.toContain('articles');
  });

  it.each(['owner', 'admin'])('offers Articles to a %s', (role) => {
    signIn();
    perms.adminRole = role;
    mockAuth.profile = { id: 'u1', email: 'ops@linearbits.com', admin_role: role };
    const { result } = renderHook(() => useNavItems());
    const items = result.current.groups.find((group) => group.id === 'knowledge')?.items;
    const articles = items?.find((item) => item.id === 'articles');
    expect(articles?.label).toBe('Articles');
    act(() => articles?.onSelect());
    expect(nav.enterArticles).toHaveBeenCalledOnce();
  });

  it('marks the destination active before enter* settles', () => {
    nav.route = 'workspace';
    nav.hubPage = 'gallery';
    nav.problemFocused = false;
    nav.enterPlans.mockImplementation(() => {});
    const { result } = renderHook(() => useNavItems());
    expect(result.current.primary.find((item) => item.id === 'plans')?.active).toBe(false);
    act(() => {
      result.current.primary.find((item) => item.id === 'plans')?.onSelect();
    });
    expect(result.current.primary.find((item) => item.id === 'plans')?.active).toBe(true);
    expect(nav.enterPlans).toHaveBeenCalledOnce();
  });

  it('clears the ERP highlight after Back from ERP to a problem page', () => {
    signIn();
    flags.erp = true;
    nav.route = 'workspace';
    nav.hubPage = 'gallery';
    nav.problemFocused = true;
    const erp = (items: ReturnType<typeof useNavItems>) =>
      items.primary.find((item) => item.id === 'erp');
    const { result, rerender } = renderHook(() => useNavItems());
    act(() => erp(result.current)?.onSelect());
    nav.route = 'erp';
    rerender();
    expect(erp(result.current)?.active).toBe(true);

    nav.route = 'workspace';
    rerender();
    expect(erp(result.current)?.active).toBe(false);
  });

  it('re-enters the library overview when Problems is picked again from the Courses menu', () => {
    nav.route = 'workspace';
    nav.hubPage = 'gallery';
    nav.problemFocused = false;
    nav.enterBrowse.mockImplementation(() => {});
    const { result } = renderHook(() => useNavItems());
    act(() => {
      result.current.primary
        .find((item) => item.id === 'courses')
        ?.menu?.find((item) => item.id === 'library')
        ?.onSelect();
    });
    expect(nav.enterBrowse).toHaveBeenCalledOnce();
    expect(nav.enterBrowse).toHaveBeenCalledWith();
  });

  it('puts My Learning first in the header primary row', () => {
    signIn();
    nav.route = 'workspace';
    nav.hubPage = 'gallery';
    nav.problemFocused = false;
    flags.learn = true;
    flags.dojo = true;

    const { result } = renderHook(() => useNavItems());

    expect(result.current.primary.map((item) => item.id)).toEqual([
      'my-learning',
      'courses',
      'plans',
      'memory-language',
      'tools',
    ]);
    const practice = result.current.primary.find((item) => item.id === 'plans');
    expect(practice).toMatchObject({ label: 'Practice' });
    // Same header pill chrome as Library — no smaller “featured” variant.
    expect(practice).not.toHaveProperty('featured');
  });

  it('offers no Memory Language or Memory Rooms entry in a detached build', () => {
    signIn();
    flags.memory_rooms = true;
    vi.stubEnv('VITE_MEMORY_LANGUAGE_ATTACHED', 'false');
    try {
      const { result } = renderHook(() => useNavItems());
      const ids = result.current.primary.flatMap((item) => [
        item.id,
        ...(item.menu ?? []).map((entry) => entry.id),
      ]);
      expect(ids).not.toContain('memory-language');
      expect(ids).not.toContain('memory-rooms');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('hides My Learning from a guest', () => {
    mockAuth.present = true;
    mockAuth.isAnonymous = true;
    flags.learn = true;

    const { result: guest } = renderHook(() => useNavItems());
    expect(guest.current.primary.map((item) => item.id)).not.toContain('my-learning');
    expect(nav.enterLearn).not.toHaveBeenCalled();
  });

  it('shows Learning first once the guest signs in', () => {
    signIn();
    flags.learn = true;

    const { result } = renderHook(() => useNavItems());

    expect(result.current.primary.map((item) => item.id)).toEqual([
      'my-learning',
      'courses',
      'plans',
      'memory-language',
      'tools',
    ]);
    const me = result.current.primary.find((item) => item.id === 'my-learning');
    expect(me?.menu).toBeUndefined();
    const tools = result.current.primary.find((item) => item.id === 'tools');
    expect(tools?.menuLabel).toBe('More tools & workspaces');
    expect(tools?.menu?.map((item) => item.id)).toContain('interviews');
    expect(tools?.menu?.map((item) => item.id)).toContain('calendly');
    expect(tools?.menu?.map((item) => item.id)).toContain('mind-maps');
    expect(tools?.menu?.map((item) => item.id)).toContain('dojo');
    expect(result.current.groups.find((group) => group.id === 'interviews')).toBeUndefined();
  });

  it('keeps Résumé Studio inside Jobs rather than the Dev menu', () => {
    mockAuth.profile = { id: 'a', admin_role: 'admin' };
    const { result } = renderHook(() => useNavItems());
    const dev = result.current.primary.find((item) => item.id === 'dev');
    expect((dev?.menu ?? []).some((item) => item.id === 'resume' || item.id === 'jobs')).toBe(
      false,
    );
  });

  it('puts a Jobs pill right after Dev for the admin tier, and for everyone once customers are let in', () => {
    const header = () => {
      const { result } = renderHook(() => useNavItems());
      return result.current.primary.map((item) => item.id);
    };
    signIn();
    expect(header()).not.toContain('jobs');
    mockAuth.profile = { id: 'a', admin_role: 'admin' };
    const ids = header();
    expect(ids).toContain('jobs');
    if (ids.includes('dev')) expect(ids.indexOf('jobs')).toBe(ids.indexOf('dev') + 1);
    const { result } = renderHook(() => useNavItems());
    result.current.primary.find((item) => item.id === 'jobs')?.onSelect();
    expect(nav.enterJobs).toHaveBeenCalledOnce();
    flags.jobs = false;
    expect(header()).not.toContain('jobs');
    flags.jobs = true;
    mockAuth.profile = { id: 'u1' };
    flags.jobs_customers = true;
    expect(header()).toContain('jobs');
  });

  it('sends Scheduling through /calendly, which hands Jobs viewers to the Jobs scheduler', () => {
    signIn();
    mockAuth.profile = { id: 'a', admin_role: 'admin' };
    renderHook(() => useNavItems())
      .result.current.primary.find((item) => item.id === 'tools')
      ?.menu?.find((item) => item.id === 'calendly')
      ?.onSelect();
    expect(nav.enterCalendly).toHaveBeenCalledOnce();
  });

  it('merges Courses and Problems into one header pill with a dropdown', () => {
    flags.learn = true;
    flags.dojo = true;

    const { result } = renderHook(() => useNavItems());

    expect(result.current.sidebar).toEqual([]);
    const ids = result.current.primary.map((item) => item.id);
    expect(ids).toContain('courses');
    expect(ids).not.toContain('library');
    const courses = result.current.primary.find((item) => item.id === 'courses');
    expect(courses).toMatchObject({ label: 'Courses', menuLabel: 'Courses and problems' });
    expect(courses?.menu?.map((item) => [item.id, item.label, item.sameAsParent])).toEqual([
      ['course-map', 'Courses', true],
      ['library', 'Problems', undefined],
    ]);
    act(() => courses?.onSelect());
    expect(nav.enterCourseMap).toHaveBeenCalledWith();
    expect(
      result.current.groups.flatMap((group) => group.items).map((item) => item.id),
    ).not.toContain('library');
  });

  it('lights the Courses pill and its Courses row on the course pages', () => {
    nav.route = 'course';
    const { result } = renderHook(() => useNavItems());
    const courses = result.current.primary.find((item) => item.id === 'courses');
    expect(courses?.active).toBe(true);
    expect(courses?.menu?.find((item) => item.id === 'course-map')?.active).toBe(true);
    expect(courses?.menu?.find((item) => item.id === 'library')?.active).toBe(false);
    nav.route = 'workspace';
  });

  it('groups active practice modes while keeping Swipe in the header', () => {
    flags.learn = true;

    const { result } = renderHook(() => useNavItems());

    // Scene Book was the only Practice row. Dojo, Mind maps, and Swipe stay out of it.
    expect(result.current.groups.find((group) => group.id === 'practice')).toBeUndefined();
    expect(result.current.sidebar).toEqual([]);
    const tools = result.current.primary.find((item) => item.id === 'tools');
    expect(tools?.menu?.map((item) => item.id)).toContain('swipe');
  });

  it('keeps Mind maps in the More Tools menu and off the My Learning caret', () => {
    signIn();
    nav.route = 'mind-maps';
    flags.learn = true;

    const { result } = renderHook(() => useNavItems());
    const tools = result.current.primary.find((item) => item.id === 'tools');
    const myLearning = result.current.primary.find((item) => item.id === 'my-learning');

    expect(result.current.groups.find((group) => group.id === 'practice')).toBeUndefined();
    expect(myLearning?.menu).toBeUndefined();
    expect(tools?.menu?.find((item) => item.id === 'mind-maps')).toMatchObject({
      label: 'Mind Maps',
      description: 'Visual topic maps and pattern breakdowns',
      active: true,
    });
    nav.route = 'workspace';
  });

  it('marks Library active while browsing the gallery hub page', () => {
    signIn();
    nav.route = 'workspace';
    nav.hubPage = 'gallery';
    nav.problemFocused = false;

    const { result } = renderHook(() => useNavItems());
    const courses = result.current.primary.find((item) => item.id === 'courses');
    const library = courses?.menu?.find((item) => item.id === 'library');

    // Problems is the current page; the Courses pill is only lit as its area.
    expect(courses?.active).toBe(false);
    expect(courses?.activeArea).toBe(true);
    expect(library?.active).toBe(true);
    expect(courses?.menu?.find((item) => item.id === 'course-map')?.active).toBe(false);
    expect(result.current.primary.find((item) => item.id === 'my-learning')?.active).toBe(false);
  });

  it('drops the gated Learn destinations when the learn flag is off', () => {
    flags.learn = false;

    const { result } = renderHook(() => useNavItems());

    expect(result.current.primary.map((item) => item.id)).toEqual(['tools']);
    const tools = result.current.primary.find((item) => item.id === 'tools');
    expect(tools?.menu?.map((item) => item.id)).toContain('swipe');
    expect(result.current.sidebar).toEqual([]);
    flags.learn = true;
  });

  it('hides Practice, Swipe, and Interviews when their flags are off', () => {
    flags.learn = true;
    flags.plans = false;
    flags.mobile = false;
    flags.interview = false;
    flags.mind_maps = false;
    flags.dojo = false;
    flags.tech = false;
    flags.experiments = false;

    const { result } = renderHook(() => useNavItems());

    expect(result.current.primary.map((item) => item.id)).toEqual([
      'courses',
      'memory-language',
      'tools',
    ]);
    expect(result.current.groups.map((group) => group.id)).not.toContain('interviews');

    flags.plans = true;
    flags.mobile = true;
    flags.interview = true;
    flags.mind_maps = true;
    flags.dojo = true;
  });

  it('keeps account actions separate from help and support', () => {
    flags.experiments = true;
    flags.interview = true;
    const { result } = renderHook(() => useNavItems());
    const groupIds = result.current.groups.map((group) => group.id);

    expect(groupIds).toEqual(['knowledge', 'account', 'support']);

    const knowledge = result.current.groups.find((group) => group.id === 'knowledge');
    expect(knowledge?.items.map((item) => item.id)).toContain('experiments');

    const account = result.current.groups.find((group) => group.id === 'account');
    expect(account?.items.map((item) => item.id)).toEqual(['profile', 'store', 'pricing']);
    expect(account?.items.map((item) => item.id)).not.toContain('admin');

    const support = result.current.groups.find((group) => group.id === 'support');
    expect(support?.items.map((item) => item.id)).toEqual([
      'feedback',
      'page-tour',
      'shortcuts',
      'about',
      'company',
    ]);
  });

  it('hides Experiments Lab from customer nav outside local development', () => {
    flags.experiments = false;
    const { result } = renderHook(() => useNavItems());
    const knowledge = result.current.groups.find((group) => group.id === 'knowledge');

    expect(knowledge?.items.map((item) => item.id)).toEqual(['problems', 'tech']);
    flags.experiments = true;
  });

  it('lists Articles in Knowledge, not the header primary row', () => {
    signIn();
    perms.adminRole = 'admin';
    mockAuth.profile = { id: 'u1', email: 'ops@linearbits.com', admin_role: 'admin' };
    const { result } = renderHook(() => useNavItems());
    const row = result.current.groups
      .find((group) => group.id === 'knowledge')
      ?.items.find((item) => item.id === 'articles');
    expect(row?.label).toBe('Articles');
    expect(result.current.primary.map((item) => item.id)).not.toContain('articles');
    act(() => row?.onSelect());
    expect(nav.enterArticles).toHaveBeenCalledOnce();
  });

  it('offers the memory gallery in Knowledge and opens the public directory', () => {
    const { result } = renderHook(() => useNavItems());
    const knowledge = result.current.groups.find((group) => group.id === 'knowledge');
    const row = knowledge?.items.find((item) => item.id === 'problems');
    expect(row?.label).toBe('Memory gallery');
    expect(result.current.primary.map((item) => item.id)).not.toContain('problems');
    nav.route = 'problems';
    const onProblems = renderHook(() => useNavItems());
    expect(
      onProblems.result.current.groups
        .find((group) => group.id === 'knowledge')
        ?.items.find((item) => item.id === 'problems')?.active,
    ).toBe(true);
    nav.route = 'workspace';

    act(() => row?.onSelect());
    expect(nav.enterProblems).toHaveBeenCalledOnce();
  });

  it('keeps Game Dojos in the More Tools menu and off the My Learning caret', () => {
    signIn();
    flags.dojo = true;
    nav.route = 'dojo';

    const { result } = renderHook(() => useNavItems());
    const knowledge = result.current.groups.find((group) => group.id === 'knowledge');
    expect(knowledge?.items.map((item) => item.id)).not.toContain('dojo');
    const myLearning = result.current.primary.find((item) => item.id === 'my-learning');
    expect(myLearning?.menu).toBeUndefined();
    const tools = result.current.primary.find((item) => item.id === 'tools');
    const row = tools?.menu?.find((item) => item.id === 'dojo');
    expect(row).toMatchObject({
      label: DOJO_HUB_TITLE,
      description: 'Algorithm arcade, pattern games & drills',
      active: true,
    });
    expect(result.current.primary.map((item) => item.id)).not.toContain('dojo');

    act(() => row?.onSelect());
    expect(nav.enterDojo).toHaveBeenCalledOnce();

    nav.route = 'workspace';
  });

  it('puts Certifications in the More Tools menu and lights that row on its route', () => {
    flags.learn = true;
    flags.certifications = true;
    signIn();
    nav.route = 'certifications';

    const { result } = renderHook(() => useNavItems());
    expect(result.current.primary.map((item) => item.id)).not.toContain('certifications');
    expect(result.current.primary.find((item) => item.id === 'my-learning')?.active).toBe(false);
    const knowledge = result.current.groups.find((group) => group.id === 'knowledge');
    expect(knowledge?.items.map((item) => item.id)).not.toContain('certifications');
    const tools = result.current.primary.find((item) => item.id === 'tools');
    const row = tools?.menu?.find((item) => item.id === 'certifications');
    expect(row).toMatchObject({
      label: 'Certifications',
      description: 'Track credentials, claimable certificates & awards',
      active: true,
    });

    act(() => row?.onSelect());
    expect(nav.enterCertifications).toHaveBeenCalledOnce();

    nav.route = 'workspace';
    flags.certifications = false;
  });

  it('gives signed-in learners a My Scratch More Tools menu row that owns its route', () => {
    flags.learn = true;
    signIn();
    nav.route = 'scratch';

    const { result } = renderHook(() => useNavItems());
    const tools = result.current.primary.find((item) => item.id === 'tools');
    const row = tools?.menu?.find((item) => item.id === 'scratch');
    expect(row?.label).toBe('My Scratch');
    // The row is the destination on its own route — single-active-id model, so
    // the My Learning pill hands the light over to it.
    expect(row?.active).toBe(true);
    expect(result.current.primary.find((item) => item.id === 'my-learning')?.active).toBe(false);
    expect(result.current.sidebar).toEqual([]);

    row?.onSelect();
    expect(nav.enterScratch).toHaveBeenCalled();

    nav.route = 'workspace';
  });

  it('keeps My Scratch off the More Tools menu for guests', () => {
    flags.learn = true;
    const { result } = renderHook(() => useNavItems());
    const tools = result.current.primary.find((item) => item.id === 'tools');
    expect(tools?.menu?.find((item) => item.id === 'scratch')).toBeUndefined();
  });

  it('shows the Memory Language pill as a labeled core Learn destination', () => {
    flags.learn = true;

    const { result } = renderHook(() => useNavItems());
    const pill = result.current.primary.find((item) => item.id === 'memory-language');
    expect(pill).toMatchObject({ label: 'Memory Language', skin: 'memory', tier: 'core' });
    expect(pill).not.toHaveProperty('iconOnly', true);

    pill?.onSelect();
    expect(nav.enterMemoryLanguage).toHaveBeenCalledOnce();

    flags.learn = false;
    const { result: hidden } = renderHook(() => useNavItems());
    expect(hidden.current.primary.map((item) => item.id)).not.toContain('memory-language');
    flags.learn = true;
  });

  it('drops the Certifications pill with the rest of Learn when the product flag is off', () => {
    flags.learn = false;
    flags.certifications = true;

    const { result } = renderHook(() => useNavItems());
    expect(result.current.primary.map((item) => item.id)).not.toContain('certifications');

    flags.learn = true;
    flags.certifications = false;
  });

  it('gives every destination a distinct icon so menu rows stay tellable apart', () => {
    flags.certifications = true;
    flags.learn = true;
    flags.dojo = true;
    flags.memory_rooms = true;
    perms.adminRole = 'owner';
    signIn();

    const { result } = renderHook(() => useNavItems());
    const items = [
      ...new Map(
        [
          ...result.current.primary.flatMap((item) => [item, ...(item.menu ?? [])]),
          ...result.current.sidebar,
          ...result.current.groups.flatMap((g) => g.items),
        ].map((item) => [item.id, item]),
      ).values(),
    ];
    const byIcon = new Map<unknown, string[]>();
    for (const item of items) byIcon.set(item.icon, [...(byIcon.get(item.icon) ?? []), item.id]);
    const collisions = [...byIcon.values()].filter((ids) => ids.length > 1);

    expect(collisions).toEqual([]);
    expect(items.map((item) => item.id)).toContain('memory-rooms');

    perms.adminRole = null;
    flags.certifications = false;
    flags.memory_rooms = false;
  });

  it('calls onSelect through to the matching navigation action', () => {
    const { result } = renderHook(() => useNavItems());
    const tools = result.current.primary.find((item) => item.id === 'tools');
    const mindMaps = tools?.menu?.find((item) => item.id === 'mind-maps');

    mindMaps?.onSelect();
    expect(nav.enterMindMaps).toHaveBeenCalledOnce();
  });

  it('hangs Memory Rooms inside Memory Language and promotes it when Memory Language is off', () => {
    flags.learn = true;
    flags.memory_rooms = true;

    const { result } = renderHook(() => useNavItems());
    const pill = result.current.primary.find((item) => item.id === 'memory-language');
    expect(pill).toMatchObject({ label: 'Memory Language', skin: 'memory' });
    const roomsEntry = pill?.menu?.find((item) => item.id === 'memory-rooms');
    expect(roomsEntry).toMatchObject({
      label: 'Memory Rooms',
      description: 'Walkable visual rooms for every problem',
    });
    const studioEntry = pill?.menu?.find((item) => item.id === 'rooms-studio');
    expect(studioEntry).toMatchObject({
      label: '3D Rooms',
      description: 'Walk a spatial room and reconstruct the pattern',
    });
    studioEntry?.onSelect();
    expect(nav.enterRoomsStudio).toHaveBeenCalledOnce();
    roomsEntry?.onSelect();
    expect(nav.enterMemoryRooms).toHaveBeenCalledOnce();

    // When memory-language flag is off, Memory Rooms promotes to top-level core pill.
    flags.memory_language = false;
    const { result: promoted } = renderHook(() => useNavItems());
    const roomsPill = promoted.current.primary.find((item) => item.id === 'memory-rooms');
    expect(roomsPill).toMatchObject({ label: 'Memory Rooms', skin: 'memory', tier: 'core' });
    roomsPill?.onSelect();
    expect(nav.enterMemoryRooms).toHaveBeenCalledTimes(2);

    // When both memory-language and memory-rooms are off, 3D Rooms promotes cleanly.
    flags.memory_rooms = false;
    const { result: hidden } = renderHook(() => useNavItems());
    expect(hidden.current.primary.map((item) => item.id)).not.toContain('memory-rooms');
    expect(hidden.current.primary.map((item) => item.id)).toContain('rooms-studio');
    flags.memory_language = true;
  });

  it('keeps Memory Rooms in Memory menu when scenes is off', () => {
    flags.learn = true;
    flags.scenes = false;
    flags.memory_rooms = true;

    const { result } = renderHook(() => useNavItems());
    const memoryPill = result.current.primary.find((item) => item.id === 'memory-language');
    expect(memoryPill?.menu?.map((item) => item.id)).toContain('memory-rooms');

    flags.scenes = true;
    flags.memory_rooms = false;
  });

  it('drops Memory rooms with the rest of Learn when the product flag is off', () => {
    flags.learn = false;
    flags.memory_rooms = true;

    const { result } = renderHook(() => useNavItems());
    expect(result.current.primary.map((item) => item.id)).not.toContain('memory-rooms');
    expect(result.current.primary.map((item) => item.id)).not.toContain('memory-language');

    flags.learn = true;
    flags.memory_rooms = false;
  });

  it('warms the Memory rooms chunk from its menu entry for a guest preview', () => {
    flags.learn = true;
    flags.memory_rooms = true;
    premium.allowed = false;
    prefetchMemoryRooms.mockClear();

    const { result } = renderHook(() => useNavItems());
    const memoryPill = result.current.primary.find((item) => item.id === 'memory-language');
    memoryPill?.menu?.find((item) => item.id === 'memory-rooms')?.onWarm?.();
    expect(prefetchMemoryRooms).toHaveBeenCalledOnce();

    flags.memory_rooms = false;
  });

  it('hangs Memory alphabet off Memory Language only when its flag is on', () => {
    flags.learn = true;
    flags.memory_rooms = true;
    flags.memory_alphabet = false;

    const { result } = renderHook(() => useNavItems());
    const pill = result.current.primary.find((item) => item.id === 'memory-language');
    expect(pill?.menu?.map((item) => item.id)).toEqual(['memory-rooms', 'rooms-studio']);

    flags.memory_alphabet = true;
    const { result: shown } = renderHook(() => useNavItems());
    const withMenu = shown.current.primary.find((item) => item.id === 'memory-language');
    expect(withMenu?.menu).toEqual([
      expect.objectContaining({ id: 'memory-rooms', label: 'Memory Rooms' }),
      expect.objectContaining({ id: 'rooms-studio', label: '3D Rooms' }),
      expect.objectContaining({
        id: 'memory-alphabet',
        label: 'Memory Alphabet',
        description: 'Choose one picture for every digit and letter',
      }),
    ]);
    withMenu?.menu?.[2]?.onSelect();
    expect(nav.enterMemoryAlphabet).toHaveBeenCalledOnce();

    flags.memory_alphabet = false;
    flags.memory_rooms = false;
  });

  it('keeps Memory Alphabet reachable when Memory Language and Memory Rooms are off', () => {
    flags.learn = true;
    flags.memory_language = false;
    flags.memory_rooms = false;
    flags.memory_alphabet = true;

    const { result } = renderHook(() => useNavItems());
    expect(result.current.primary.find((item) => item.id === 'memory-rooms')).toBeUndefined();
    const alphabet = result.current.primary.find((item) => item.id === 'memory-alphabet');
    expect(alphabet).toEqual(
      expect.objectContaining({
        id: 'memory-alphabet',
        label: 'Memory Alphabet',
      }),
    );
    alphabet?.onSelect();
    expect(nav.enterMemoryAlphabet).toHaveBeenCalledOnce();
    prefetchMemoryAlphabetPage.mockClear();
    prefetchMemoryAlphabetContent.mockClear();
    alphabet?.onWarm?.();
    expect(prefetchMemoryAlphabetPage).toHaveBeenCalledOnce();
    expect(prefetchMemoryAlphabetContent).toHaveBeenCalledOnce();

    flags.memory_alphabet = false;
    flags.memory_language = true;
  });

  it('no longer offers a Pattern Verse pill — the city lives on the landing page', () => {
    const { result } = renderHook(() => useNavItems());
    expect(result.current.primary.find((item) => item.id === 'pattern-verse')).toBeUndefined();
  });

  describe('the Admin panel entry in the More Tools menu', () => {
    // The suite stubs resolveAdminRole; each case states the role it signs in with.
    afterEach(() => {
      perms.adminRole = null;
    });

    function toolsMenuItem(id: string) {
      const { result } = renderHook(() => useNavItems());
      const tools = result.current.primary.find((item) => item.id === 'tools');
      return tools?.menu?.find((item) => item.id === id);
    }

    function accountGroupItem(id: string) {
      const { result } = renderHook(() => useNavItems());
      return result.current.groups
        .find((group) => group.id === 'account')
        ?.items.find((item) => item.id === id);
    }

    it('keeps Admin Panel in More Tools and off Account', () => {
      signIn();
      perms.adminRole = 'owner';
      mockAuth.profile = {
        id: 'u1',
        email: 'admin@linearbits.com',
        is_anonymous: false,
        admin_role: 'owner',
      };
      const adminItem = toolsMenuItem('admin');
      expect(adminItem?.label).toBe('Admin Panel');
      expect(adminItem?.badge).toBe('Admin');
      adminItem?.onSelect();
      expect(nav.enterAdmin).toHaveBeenCalledOnce();

      expect(accountGroupItem('admin')).toBeUndefined();
    });

    it('is absent from More Tools and Account for readers and non-admin roles', () => {
      signIn();
      mockAuth.profile = { id: 'u1', email: 'ada@example.com', is_anonymous: false };
      expect(toolsMenuItem('admin')).toBeUndefined();
    });
  });

  describe('the feedback entry', () => {
    afterEach(() => {
      perms.adminRole = null;
    });

    function feedbackItem() {
      const { result } = renderHook(() => useNavItems());
      return result.current.groups
        .flatMap((group) => group.items)
        .find((item) => item.id === 'feedback');
    }

    it('reads "Send feedback" for an ordinary reader', () => {
      signIn();
      mockAuth.profile = { id: 'u1', email: 'ada@example.com', is_anonymous: false };
      expect(feedbackItem()?.label).toBe('Send feedback');
    });

    it('names the form it actually opens for an operator', () => {
      signIn();
      // This entry raises whichever dialog FeedbackHost mounted. Labelled "Send
      // feedback" for an operator, it would open a triage form nobody asked for.
      mockAuth.profile = {
        id: 'u1',
        email: 'admin@linearbits.com',
        is_anonymous: false,
        admin_role: 'owner',
      };
      expect(feedbackItem()?.label).toBe('Report a task');
    });

    it('follows the feedback grant, not the admin role alone', () => {
      signIn();
      perms.adminRole = 'admin';
      mockAuth.profile = {
        id: 'u1',
        email: 'ops@linearbits.com',
        is_anonymous: false,
        admin_role: 'admin',
        admin_modules: {},
      };
      expect(feedbackItem()?.label).toBe('Send feedback');

      mockAuth.profile = {
        id: 'u1',
        email: 'ops@linearbits.com',
        is_anonymous: false,
        admin_role: 'admin',
        admin_modules: { feedback: 'view' },
      };
      expect(feedbackItem()?.label).toBe('Report a task');
    });

    it('disappears when feedback is off rather than opening nothing', () => {
      signIn();
      mockAuth.profile = { id: 'u1', email: 'ada@example.com', is_anonymous: false };
      flags.feedback = false;
      try {
        // With the flag off App.tsx unmounts the only FeedbackHost, so this row
        // would push into a bus with zero listeners: a click that does nothing,
        // reports nothing, and cannot be told apart from a broken build.
        expect(feedbackItem()).toBeUndefined();
        const { result } = renderHook(() => useNavItems());
        const support = result.current.groups.find((group) => group.id === 'support');
        // The rest of Help is unaffected — only the feedback action is flagged.
        expect(support?.items.map((item) => item.id)).toEqual([
          'replay-walkthrough',
          'page-tour',
          'shortcuts',
          'about',
          'company',
        ]);
      } finally {
        flags.feedback = true;
      }
    });
  });

  describe('the replay-walkthrough entry', () => {
    function supportIds() {
      const { result } = renderHook(() => useNavItems());
      return result.current.groups
        .find((group) => group.id === 'support')
        ?.items.map((item) => item.id);
    }

    it('stays off Help for a guest, who could not open the console it explains', () => {
      expect(supportIds()).not.toContain('replay-walkthrough');
    });

    it('sits between feedback and shortcuts once the learner signs in', () => {
      signIn();
      expect(supportIds()).toEqual([
        'feedback',
        'replay-walkthrough',
        'page-tour',
        'shortcuts',
        'about',
        'company',
      ]);
    });

    it('follows the My Learning gate, so it leaves with the learn flag', () => {
      signIn();
      flags.learn = false;
      try {
        expect(supportIds()).not.toContain('replay-walkthrough');
      } finally {
        flags.learn = true;
      }
    });

    it('asks for the replay before landing the learner on the dashboard', () => {
      signIn();
      const { result } = renderHook(() => useNavItems());
      const item = result.current.groups
        .flatMap((group) => group.items)
        .find((entry) => entry.id === 'replay-walkthrough');

      act(() => item?.onSelect());

      expect(requestLearnTourReplay).toHaveBeenCalledTimes(1);
      expect(nav.enterLearn).toHaveBeenCalledTimes(1);
      expect(requestLearnTourReplay.mock.invocationCallOrder[0]).toBeLessThan(
        nav.enterLearn.mock.invocationCallOrder[0] ?? -1,
      );
    });
  });

  describe('the page-tour entry', () => {
    const onLibrary = () => {
      nav.route = 'workspace';
      nav.hubPage = 'gallery';
      nav.problemFocused = false;
    };
    beforeEach(onLibrary);
    afterEach(onLibrary);

    function supportIds() {
      const { result } = renderHook(() => useNavItems());
      return result.current.groups
        .find((group) => group.id === 'support')
        ?.items.map((item) => item.id);
    }

    it('is offered on a screen that has a tour, guests included', () => {
      expect(supportIds()).toContain('page-tour');
    });

    it('is offered on an open problem, which is its own screen', () => {
      nav.problemFocused = true;
      expect(supportIds()).toContain('page-tour');
    });

    it('stays off Help on a screen without a tour', () => {
      nav.route = 'about';
      expect(supportIds()).not.toContain('page-tour');
    });

    it('leaves with the learn_tour flag', () => {
      flags.learn_tour = false;
      try {
        expect(supportIds()).not.toContain('page-tour');
      } finally {
        flags.learn_tour = true;
      }
    });

    it('asks for the current screen tour without navigating', () => {
      const { result } = renderHook(() => useNavItems());
      const item = result.current.groups
        .flatMap((group) => group.items)
        .find((entry) => entry.id === 'page-tour');

      act(() => item?.onSelect());

      expect(requestPageTour).toHaveBeenCalledTimes(1);
      expect(nav.enterLearn).not.toHaveBeenCalled();
      expect(nav.enterBrowse).not.toHaveBeenCalled();
    });
  });
});

describe('the Invite friends row', () => {
  beforeEach(() => {
    mockAuth.present = false;
    mockAuth.isAnonymous = true;
    mockAuth.profile = null;
  });

  afterEach(() => {
    flags.referrals = false;
  });

  it('offers signed-in members a way into the referral card', async () => {
    flags.referrals = true;
    const { result: guest } = renderHook(() => useNavItems());
    expect(
      guest.current.groups.find((group) => group.id === 'account')?.items.map((item) => item.id),
    ).not.toContain('invite-friends');

    signIn();
    const { result } = renderHook(() => useNavItems());
    const account = result.current.groups.find((group) => group.id === 'account');
    expect(account?.items.map((item) => item.id).slice(0, 2)).toEqual([
      'profile',
      'invite-friends',
    ]);
    const row = account?.items.find((item) => item.id === 'invite-friends');
    expect(row?.label).toBe('Invite friends');
    nav.enterProfile.mockClear();
    act(() => row?.onSelect());
    expect(nav.enterProfile).toHaveBeenCalledOnce();
    const { consumeReferralFocus } = await import('@/lib/navigation/referralFocus');
    expect(consumeReferralFocus()).toBe(true);
  });

  it('stays hidden while the referrals switch is off', () => {
    signIn();
    const { result } = renderHook(() => useNavItems());
    expect(
      result.current.groups.find((group) => group.id === 'account')?.items.map((item) => item.id),
    ).not.toContain('invite-friends');
  });
});

describe('the pricing row as an upgrade', () => {
  beforeEach(() => {
    entitlements.present = false;
    entitlements.loading = false;
    entitlements.me = { effective_plan_id: 'free' };
    entitlements.isAdmin = false;
    entitlements.can = (feature: string) => feature !== 'personalization';
    flags.billing = true;
  });

  it('reads "Pricing" for a guest and while billing has not answered', () => {
    const { result: guest } = renderHook(() => useNavItems());
    const guestRow = guest.current.groups
      .find((group) => group.id === 'account')
      ?.items.find((item) => item.id === 'pricing');
    expect(guestRow?.label).toBe('Pricing');

    signIn();
    entitlements.present = true;
    entitlements.me = null;
    const { result: unread } = renderHook(() => useNavItems());
    expect(
      unread.current.groups
        .find((group) => group.id === 'account')
        ?.items.find((item) => item.id === 'pricing')?.label,
    ).toBe('Pricing');
  });

  it('reads "Upgrade to Pro" for a Free member who can already save learning', () => {
    signIn();
    entitlements.present = true;
    entitlements.can = (feature: string) => feature === 'personalization';
    const { result } = renderHook(() => useNavItems());
    expect(
      result.current.groups
        .find((group) => group.id === 'account')
        ?.items.find((item) => item.id === 'pricing')?.label,
    ).toBe('Upgrade to Pro');
  });

  it('opens pricing from the upgrade row for a signed-in Free member', () => {
    signIn();
    entitlements.present = true;
    const { result } = renderHook(() => useNavItems());
    const row = result.current.groups
      .find((group) => group.id === 'account')
      ?.items.find((item) => item.id === 'pricing');
    expect(row?.label).toMatch(/^Upgrade to /);
    expect(row?.label).not.toBe('Pricing');
    row?.onSelect();
    expect(nav.enterPricing).toHaveBeenCalled();
  });

  it('keeps "Pricing" for a paying member and for staff', () => {
    signIn();
    entitlements.present = true;
    entitlements.me = { effective_plan_id: 'pro' };
    entitlements.can = () => true;
    const { result: paying } = renderHook(() => useNavItems());
    expect(
      paying.current.groups
        .find((group) => group.id === 'account')
        ?.items.find((item) => item.id === 'pricing')?.label,
    ).toBe('Pricing');

    entitlements.can = () => false;
    entitlements.me = { effective_plan_id: 'free' };
    entitlements.isAdmin = true;
    const { result: staff } = renderHook(() => useNavItems());
    expect(
      staff.current.groups
        .find((group) => group.id === 'account')
        ?.items.find((item) => item.id === 'pricing')?.label,
    ).toBe('Pricing');
  });
});
