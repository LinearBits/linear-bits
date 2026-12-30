/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { companyInterviewData } from '@/content/companyInterviewData';
import type { PrepPlanSummary } from './data/prepPlansApi';

const extraCompanies = vi.hoisted(() => ({ ids: [] as string[] }));
const billingHold = vi.hoisted(() => ({ signedIn: false, unread: false }));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    billingHold.signedIn ? { profile: { id: 'learner-1' }, isAnonymous: false } : null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () =>
      billingHold.unread ? { me: null, meError: false } : actual.useOptionalEntitlements(),
  };
});

vi.mock('./data/planTemplatesApi', () => ({
  FALLBACK_TINTS: ['#3b82f6'],
  findPlanIdFromTemplate: (plans: readonly PrepPlanSummary[], templateId: string) =>
    plans.find(
      (plan) => plan.sourceTemplateId === templateId && plan.completedCount < plan.itemCount,
    )?.id ?? null,
  isFreePracticeTemplate: (view: { id: string; isFreeSet?: boolean }) =>
    view.isFreeSet === true || view.id === 'free-practice',
  usePlanTemplates: () => ({
    templates: [
      ...extraCompanies.ids.map((companyId) => ({
        id: `company-${companyId}`,
        companyId,
        title: `${companyId} Interview Practice`,
        tagline: 'Reported interview problems.',
        icon: 'Building2',
        itemIds: ['two-sum-sorted'],
        problemCount: 1,
        totalEstimatedMinutes: 25,
        difficulty: { Easy: 1, Medium: 0, Hard: 0 },
      })),
      {
        id: 'free-practice',
        title: 'Free Practice Plan',
        tagline: 'One hand-picked problem per pattern.',
        icon: 'Sparkles',
        isFreeSet: true,
        itemIds: ['two-sum-sorted', 'binary-search'],
        problemCount: 2,
        totalEstimatedMinutes: 30,
        difficulty: { Easy: 2, Medium: 0, Hard: 0 },
      },
      {
        id: 'graphs-deep-dive',
        title: 'Graphs Deep Dive',
        tagline: 'BFS to Dijkstra',
        icon: 'Network',
        itemIds: ['number-of-islands'],
        problemCount: 1,
        totalEstimatedMinutes: 45,
        difficulty: { Easy: 1, Medium: 0, Hard: 0 },
        accent: undefined,
      },
      {
        id: 'company-google',
        companyId: 'google',
        title: 'Google Interview Practice',
        tagline: 'Reported interview problems, from warm-ups to deeper challenges.',
        icon: 'Building2',
        itemIds: ['binary-search'],
        problemCount: 1,
        totalEstimatedMinutes: 25,
        difficulty: { Easy: 1, Medium: 0, Hard: 0 },
      },
    ],
    loading: false,
  }),
}));

vi.mock('./planArt', () => ({
  PlanArt: ({ fit }: { fit?: 'cover' | 'contain' }) => (
    <svg
      data-testid="plan-art"
      preserveAspectRatio={fit === 'contain' ? 'xMidYMid meet' : 'xMidYMid slice'}
    />
  ),
}));

const freeSetRules = vi.hoisted(() => ({
  value: undefined as
    | { difficulties?: string[]; courseIds?: string[]; courseTitles?: Record<string, string> }
    | undefined,
}));
vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => ({
    enabled: true,
    itemIds: ['two-sum-sorted'],
    guestTasteCount: 1,
    rules: freeSetRules.value,
  }),
}));

// Locked verdicts drive the "needs a free account" copy on the hero and the
// lock counter on every starter card.
const lockedItems = vi.hoisted(() => ({ ids: {} as Record<string, 'sign-in' | 'plan'> }));
const useCatalogItemVerdict = vi.hoisted(() =>
  vi.fn(() => (itemId: string) => {
    const reason = lockedItems.ids[itemId];
    return reason
      ? { locked: true, read: false, practice: false, reason }
      : { locked: false, read: true, practice: true };
  }),
);
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => ({ useCatalogItemVerdict }));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({
    catalog: {
      getItem: (id: string) => ({
        id,
        title: id === 'binary-search' ? 'Binary search' : 'Two Sum Sorted',
        difficulty: 'Easy',
      }),
    },
  }),
}));

vi.mock('./session/SessionBuilder', () => ({
  SessionBuilder: () => <div data-testid="session-builder">Today's session</div>,
}));

import { PlansHub } from './PlansHub';

function renderHub(overrides: Partial<Parameters<typeof PlansHub>[0]> = {}) {
  const props = {
    loading: false,
    plans: [],
    fetching: false,
    creatingTemplate: null,
    onUseTemplate: vi.fn(),
    onOpenProblem: vi.fn(),
    onOpenCompanyLoop: vi.fn(),
    onOpenPlan: vi.fn(),
    onStartPlan: vi.fn(),
    onDeletePlan: vi.fn(),
    onSessionPlanCreated: vi.fn(),
    onSessionStartRun: vi.fn(),
    ...overrides,
  };
  render(<PlansHub {...props} />);
  return props;
}

function openCompany(name = 'Google') {
  fireEvent.click(screen.getByRole('button', { name }));
  return within(screen.getByRole('dialog', { name: 'Company problem set' }));
}

function closeSheet() {
  fireEvent.click(screen.getByRole('button', { name: 'Close practice details' }));
}

function selectView(name: 'Companies' | 'Problem sets' | 'Sessions') {
  fireEvent.click(screen.getByRole('button', { name, pressed: false }));
  expect(screen.getByRole('button', { name, pressed: true })).toBeTruthy();
}

describe('PlansHub', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/plans');
    freeSetRules.value = undefined;
    lockedItems.ids = {};
    extraCompanies.ids = [];
    billingHold.signedIn = false;
    billingHold.unread = false;
    useCatalogItemVerdict.mockClear();
  });

  it('opens the free plan overview for a mock without starting a practice run', () => {
    window.history.replaceState(null, '', '/learn/plans?practiceView=sets&mock=1');
    const props = renderHub();
    fireEvent.click(screen.getByRole('button', { name: 'Preview this mock interview set' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use this set for a mock interview' }));
    expect(props.onUseTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'free-practice' }),
      'overview',
    );
    expect(props.onStartPlan).not.toHaveBeenCalled();
  });

  it('opens on company problems and exposes only the selected view', () => {
    const props = renderHub();

    expect(screen.getByRole('heading', { name: /Interview practice/i, level: 1 })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Companies', pressed: true })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Practice by company' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Google' }).getAttribute('aria-haspopup')).toBe(
      'dialog',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Start practicing' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Your practice' })).toBeNull();
    expect(screen.queryByTestId('session-builder')).toBeNull();

    selectView('Problem sets');
    expect(screen.getByRole('region', { name: 'Start practicing' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Practice by company' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Your practice' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'LinearBits problem sets' })).toBeTruthy();
    expect(screen.getByText('Graphs Deep Dive')).toBeTruthy();

    selectView('Sessions');
    expect(screen.getByRole('button', { name: /Build a drill/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Practice by company' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Start practicing' })).toBeNull();
    expect(screen.getByText('No sessions yet')).toBeTruthy();
    expect(screen.getByText(/Build a session, or start a curated set/i)).toBeTruthy();
    // The empty queue offers the free set straight away, not just a sentence about it.
    fireEvent.click(screen.getByRole('button', { name: 'Explore the free set' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    expect(props.onUseTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'free-practice' }),
    );
    expect(screen.queryByText('New plan')).toBeNull();
    expect(screen.queryByPlaceholderText(/Comcast interview/i)).toBeNull();
  });

  it('keeps the free-practice promise while the plan has not loaded', () => {
    billingHold.signedIn = true;
    billingHold.unread = true;
    renderHub();
    selectView('Problem sets');
    expect(screen.getByText(/Every problem in the library is free with an account/)).toBeTruthy();
    expect(screen.queryByText(/Pro never counts|token opens/)).toBeNull();
  });

  it('keeps saved sessions first and opens the drill builder on demand', () => {
    renderHub();
    selectView('Sessions');
    const build = screen.getByRole('button', { name: /Build a drill/ });
    const queue = screen.getByRole('heading', { name: 'Your sessions' });
    expect(queue.compareDocumentPosition(build) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(build);
    expect(
      within(screen.getByRole('dialog', { name: 'Build a drill' })).getByTestId('session-builder'),
    ).toBeTruthy();
    closeSheet();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Plan a schedule/ }));
    expect(
      within(screen.getByRole('dialog')).getByTestId('multi-week-schedule-builder'),
    ).toBeTruthy();
  });

  it('lists saved plans in Sessions and keeps the starter grid separate', () => {
    renderHub({
      plans: [
        {
          id: 'plan-1',
          title: 'My graphs',
          itemCount: 9,
          completedCount: 3,
          updatedAt: '2026-08-13T00:00:00Z',
        },
      ],
    });

    selectView('Sessions');
    const yours = screen.getByRole('region', { name: 'Your practice' });
    expect(yours.textContent).toMatch(/My graphs/);
    expect(yours.textContent).toMatch(/3\/9/);
    expect(screen.getByText('3/9 solved')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Open session: My graphs/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Resume My graphs, updated/ })).toBeTruthy();

    selectView('Problem sets');
    const starters = screen
      .getByRole('heading', { name: 'LinearBits problem sets' })
      .closest('section');
    expect(starters?.textContent).not.toMatch(/My graphs/);
  });

  it('combines progress with session search and resets both filters without opening a plan', () => {
    renderHub({
      plans: ['Arrays', 'Lists', 'Graphs', 'Trees'].map((title, index) => ({
        title,
        id: title,
        itemCount: index === 3 ? 0 : 2,
        completedCount: index,
        updatedAt: '2026-10-26T00:00:00Z',
      })),
    });
    selectView('Sessions');
    const progress = screen.getByRole('combobox', { name: 'Filter sessions by progress' });
    const search = screen.getByRole('searchbox', { name: 'Find a session' });
    const cards = () => screen.queryAllByRole('button', { name: /^Open session:/ });
    fireEvent.change(progress, { target: { value: 'new' } });
    expect(cards()).toHaveLength(2);
    fireEvent.change(progress, { target: { value: 'started' } });
    expect(cards()).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Open session: Lists/ })).toBeTruthy();
    fireEvent.change(search, { target: { value: 'graph' } });
    expect(screen.getByText('No sessions match these filters.')).toBeTruthy();
    fireEvent.change(progress, { target: { value: 'complete' } });
    selectView('Companies');
    selectView('Sessions');
    expect(screen.getByRole('button', { name: /Open session: Graphs/ })).toBeTruthy();
    expect(cards()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear session filters' }));
    expect(cards()).toHaveLength(4);
  });

  it('keeps a long session queue browsable without burying practice tools', () => {
    renderHub({
      plans: Array.from({ length: 8 }, (_, index) => ({
        id: `plan-${index + 1}`,
        title: `Session ${index + 1}`,
        itemCount: 2,
        completedCount: 0,
        updatedAt: '2026-10-26T00:00:00Z',
      })),
    });

    selectView('Sessions');
    const openCards = () => screen.getAllByRole('button', { name: /^Open session:/ });
    expect(openCards()).toHaveLength(5);
    expect(screen.queryByRole('button', { name: /Open session: Session 8/ })).toBeNull();

    const search = screen.getByRole('searchbox', { name: 'Find a session' });
    fireEvent.change(search, { target: { value: 'Session 8' } });
    expect(openCards()).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Open session: Session 8/ })).toBeTruthy();

    fireEvent.change(search, { target: { value: 'missing' } });
    expect(screen.getByText('No sessions match your search.')).toBeTruthy();

    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Show more sessions (3 remaining)' }));
    expect(openCards()).toHaveLength(8);
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer sessions' }));
    expect(openCards()).toHaveLength(5);
  });

  it('offers company practices once and creates the selected sourced template', () => {
    const props = renderHub();
    const shelf = screen.getByRole('region', { name: 'Practice by company' });
    const sheet = openCompany();
    const button = sheet.getByRole('button', { name: /Use plan: Google Interview Practice/ });
    expect(
      screen.getAllByRole('button', { name: /Use plan: Google Interview Practice/ }),
    ).toHaveLength(1);
    expect(shelf.textContent).toMatch(/historical community reports/);
    expect(button.querySelector('button, a, summary')).toBeNull();
    fireEvent.click(button);
    expect(props.onUseTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'company-google', itemIds: ['binary-search'] }),
    );
  });

  it('lists every company and switches the visible problems and playbook without creating a plan', () => {
    extraCompanies.ids = [
      'meta',
      'amazon',
      'apple',
      'netflix',
      'microsoft',
      'uber',
      'adobe',
      'bloomberg',
      'airbnb',
      'linkedin',
      'oracle',
    ];
    const props = renderHub();
    const directory = within(screen.getByRole('group', { name: 'Choose a company' }));
    expect(directory.getByRole('button', { name: 'Meta' })).toBeTruthy();
    expect(openCompany('Meta').getByRole('button', { name: 'Open Two Sum Sorted' })).toBeTruthy();
    closeSheet();
    const sheet = openCompany();
    expect(sheet.queryByRole('button', { name: 'Open Two Sum Sorted' })).toBeNull();
    fireEvent.click(sheet.getByRole('button', { name: 'Open Binary search' }));
    expect(props.onOpenProblem).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'company-google' }),
      'binary-search',
    );
    fireEvent.click(sheet.getByRole('button', { name: 'Explore Google interview loop playbook' }));
    expect(props.onOpenCompanyLoop).toHaveBeenCalledWith('google');
    expect(props.onUseTemplate).not.toHaveBeenCalled();
  });

  it('restores a direct collection link and clears only its selection when closed', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/plans?practiceSet=company-google&practiceView=companies',
    );
    renderHub();
    expect(screen.getByRole('dialog', { name: 'Company problem set' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open Binary search' })).toBeTruthy();
    closeSheet();
    expect(new URLSearchParams(location.search).get('practiceSet')).toBeNull();
    expect(screen.getByRole('button', { name: 'Companies', pressed: true })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('restores the sessions view without displaying an unrelated company sheet', () => {
    window.history.replaceState(
      null,
      '',
      '/learn/plans?practiceSet=company-google&practiceView=sessions',
    );
    renderHub();
    expect(screen.getByRole('button', { name: 'Sessions', pressed: true })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    selectView('Companies');
    openCompany();
    expect(new URLSearchParams(location.search).get('practiceSet')).toBe('company-google');
  });

  it('sends locked problems through the access check without creating a plan', () => {
    lockedItems.ids = { 'binary-search': 'plan' };
    const props = renderHub();
    fireEvent.click(openCompany().getByRole('button', { name: 'Open Binary search, locked' }));
    expect(props.onOpenProblem).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'company-google' }),
      'binary-search',
    );
    expect(props.onUseTemplate).not.toHaveBeenCalled();
  });

  it('places the study tools after the prep queue in Sessions', () => {
    renderHub({ studyTools: <section aria-label="Study tools fixture" /> });
    expect(screen.queryByRole('region', { name: 'Study tools fixture' })).toBeNull();
    selectView('Sessions');
    const tools = screen.getByRole('region', { name: 'Study tools fixture' });
    const yours = screen.getByRole('region', { name: 'Your practice' });
    expect(yours.contains(tools)).toBe(true);
    expect(
      screen.getByRole('heading', { name: 'Your sessions' }).compareDocumentPosition(tools) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('exposes company names when saved practice cards use logos', () => {
    renderHub({
      plans: [
        {
          id: 'company-plan',
          title: 'My interview practice',
          sourceTemplateId: 'company-google',
          itemIds: ['merge-intervals-core'],
          itemCount: 1,
          completedCount: 0,
          updatedAt: '2026-08-13T00:00:00Z',
        },
      ],
    });
    selectView('Sessions');
    const name = /Open session: My interview practice/;
    expect(screen.getByRole('button', { name })).toBeTruthy();
    const tagged = screen.queryByRole('button', {
      name,
      description: /Companies reported for problems in this session:.*Google/,
    });
    expect(Boolean(tagged)).toBe(Boolean(companyInterviewData));
  });

  it('keeps company access requirements visible and prevents duplicate creation while busy', () => {
    lockedItems.ids = { 'binary-search': 'plan' };
    const props = renderHub({ creatingTemplate: 'company-google' });
    const sheet = openCompany();
    const button = sheet.getByRole('button', {
      name: /Use plan: Google Interview Practice.*1 locked/,
    });
    expect(screen.getByRole('dialog').textContent).toMatch(/1 problem · 1 locked/);
    expect(button.hasAttribute('disabled')).toBe(true);
    fireEvent.click(button);
    expect(props.onUseTemplate).not.toHaveBeenCalled();
  });

  it('opens Problem sets with the free plan banner ahead of the starter grid', () => {
    const props = renderHub();
    expect(screen.queryByRole('region', { name: 'Free Practice Plan' })).toBeNull();
    selectView('Problem sets');

    const hero = screen.getByRole('region', { name: 'Free Practice Plan' });
    const start = screen.getByRole('region', { name: 'Start practicing' });
    expect(start.contains(hero)).toBe(true);
    expect(
      hero.compareDocumentPosition(
        screen.getByRole('heading', { name: 'LinearBits problem sets' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(hero.className).toMatch(/plans-hub__free-hero/);
    // Landscape scene stays whole — the old 7.25rem rail sliced SceneBg.
    expect(hero.querySelector('.plans-hub__hero-art')).toBeTruthy();
    expect(hero.querySelector('svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    // One card only — a second grid tile would read as a second plan.
    expect(screen.getAllByRole('region', { name: 'Free Practice Plan' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Explore set: Free Practice Plan/ })).toBeNull();
    const startFree = screen.getByRole('button', { name: 'Explore the free plan' });
    expect(hero.contains(startFree)).toBe(true);
    expect(startFree.className).toMatch(/plans-hub__free-hero-cta/);

    const starterGrid = screen
      .getByRole('heading', { name: 'LinearBits problem sets' })
      .closest('section');
    expect(starterGrid?.contains(hero)).toBe(false);

    fireEvent.click(startFree);
    expect(props.onUseTemplate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    expect(props.onUseTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'free-practice' }),
    );
  });

  it('never claims the rest of the library stays free to read (no category policy)', () => {
    // catalogAccessVerdict ties read and practice together — a locked item is
    // a hard content wall, not read-only. This hero must not promise
    // otherwise, with or without a published category policy.
    renderHub();
    selectView('Problem sets');
    expect(screen.queryByText(/stays free to read/)).toBeNull();
  });

  it('never claims the rest of the library stays free to read (with a category policy)', () => {
    freeSetRules.value = { courseIds: ['design'], courseTitles: { design: 'System Design' } };
    renderHub();
    selectView('Problem sets');
    expect(screen.queryByText(/stays free to read/)).toBeNull();
  });

  it('describes Easy-only free access even when legacy category settings are present', () => {
    freeSetRules.value = {
      difficulties: ['Easy'],
      courseIds: ['design'],
      courseTitles: { design: 'System Design' },
    };
    renderHub();
    selectView('Problem sets');
    expect(
      screen.getByText(
        /Every problem in the library is free with an account, with progress saved in this browser; Pro adds hosted runs/,
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Plus Easy problems and System Design/)).toBeNull();
  });

  it('tells a guest how much of the free plan needs an account', () => {
    lockedItems.ids = { 'binary-search': 'sign-in' };
    renderHub();
    selectView('Problem sets');

    const hero = screen.getByRole('region', { name: 'Free Practice Plan' });
    // The whole plan is advertised; the locked half is named, not hidden.
    expect(hero.textContent).toMatch(/2 problems/);
    expect(hero.textContent).toMatch(/1 problem needs a free account/);
  });

  it('says nothing about locks when the viewer can open everything', () => {
    renderHub();
    selectView('Problem sets');

    const hero = screen.getByRole('region', { name: 'Free Practice Plan' });
    expect(hero.textContent).not.toMatch(/free account/);
    expect(screen.queryByTestId('plan-template-locked')).toBeNull();
  });

  it('resolves the viewer verdict once for the whole hub, not once per card', () => {
    extraCompanies.ids = ['meta', 'amazon', 'apple', 'netflix', 'microsoft', 'uber', 'adobe'];
    lockedItems.ids = { 'two-sum-sorted': 'plan', 'number-of-islands': 'plan' };
    renderHub();

    expect(screen.getByTestId('plan-template-locked').textContent).toMatch(/1/);
    expect(
      within(screen.getByRole('group', { name: 'Choose a company' })).getAllByRole('button').length,
    ).toBeGreaterThan(7);
    expect(useCatalogItemVerdict).toHaveBeenCalledTimes(1);
  });

  it('counts the locked problems on a starter card', () => {
    lockedItems.ids = { 'number-of-islands': 'plan' };
    renderHub();
    selectView('Problem sets');

    const chip = screen.getByTestId('plan-template-locked');
    expect(chip.textContent).toMatch(/1/);
    expect(chip.getAttribute('title')).toBe('1 problem needs Pro');
    expect(
      screen.getByRole('button', { name: /Explore set: Graphs Deep Dive.*1 locked/ }),
    ).toBeTruthy();
  });

  it('does not name a token on a starter card while the plan has not loaded', () => {
    billingHold.signedIn = true;
    billingHold.unread = true;
    lockedItems.ids = { 'number-of-islands': 'plan' };
    renderHub();
    selectView('Problem sets');

    const chip = screen.getByTestId('plan-template-locked');
    expect(chip.getAttribute('title')).toBe('1 problem needs the plan to finish loading');
    expect(chip.getAttribute('title')).not.toMatch(/token|Pro/);
  });

  it('shows a retry when the queue failed to load instead of an empty session list', () => {
    const onRetryLoad = vi.fn();
    renderHub({ loadFailed: true, onRetryLoad });
    selectView('Sessions');
    expect(screen.getByText("Couldn't load your sessions")).toBeTruthy();
    expect(screen.queryByText('No sessions yet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetryLoad).toHaveBeenCalledOnce();
  });

  it('hides archived sessions from the queue and keeps them under Archived', () => {
    const props = renderHub({
      onArchivePlan: vi.fn(),
      plans: [
        {
          id: 'plan-active',
          title: 'Active graphs',
          itemCount: 4,
          completedCount: 1,
          updatedAt: '2026-11-01T00:00:00Z',
        },
        {
          id: 'plan-filed',
          title: 'Filed arrays',
          itemCount: 3,
          completedCount: 3,
          updatedAt: '2026-10-01T00:00:00Z',
          archivedAt: '2026-11-02T00:00:00Z',
        },
      ],
    });

    selectView('Sessions');
    expect(screen.getByRole('button', { name: /Open session: Active graphs/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Open session: Filed arrays/ })).toBeNull();
    expect(screen.getByText('1 session')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Archive session: Active graphs' }));
    expect(props.onArchivePlan).toHaveBeenCalledWith('plan-active', true);
    expect(props.onDeletePlan).not.toHaveBeenCalled();

    const archivedFilter = screen.getByTestId('plans-filter-archived');
    expect(archivedFilter.getAttribute('aria-pressed')).toBe('false');
    expect(archivedFilter.textContent).toMatch(/Archived\s*1/);
    fireEvent.click(archivedFilter);
    expect(archivedFilter.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: /Open session: Active graphs/ })).toBeNull();

    // Archived sessions still open and restore, but never offer a resume.
    fireEvent.click(screen.getByRole('button', { name: /Open session: Filed arrays/ }));
    expect(props.onOpenPlan).toHaveBeenCalledWith('plan-filed');
    expect(screen.queryByRole('button', { name: /Resume Filed arrays/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Restore session: Filed arrays' }));
    expect(props.onArchivePlan).toHaveBeenCalledWith('plan-filed', false);
    expect(screen.getByRole('button', { name: /Delete session: Filed arrays/ })).toBeTruthy();
  });

  it('shows the Archived filter only when something is archived or it is selected', () => {
    renderHub({
      onArchivePlan: vi.fn(),
      plans: [
        {
          id: 'plan-filed',
          title: 'Filed arrays',
          itemCount: 3,
          completedCount: 0,
          updatedAt: '2026-10-01T00:00:00Z',
          archivedAt: '2026-11-02T00:00:00Z',
        },
      ],
    });
    selectView('Sessions');
    // Every session archived: the queue explains where they went, not "No sessions yet".
    expect(screen.queryByText('No sessions yet')).toBeNull();
    expect(screen.getByText(/No active sessions/)).toBeTruthy();
    expect(screen.getByTestId('plans-filter-archived')).toBeTruthy();
  });

  it('has no Archived filter when nothing is archived', () => {
    renderHub({
      onArchivePlan: vi.fn(),
      plans: [
        {
          id: 'plan-1',
          title: 'My graphs',
          itemCount: 9,
          completedCount: 3,
          updatedAt: '2026-08-13T00:00:00Z',
        },
      ],
    });
    selectView('Sessions');
    expect(screen.queryByTestId('plans-filter-archived')).toBeNull();
  });

  it('filters companies in the rail and resets cleanly on empty matches', () => {
    extraCompanies.ids = [
      'meta',
      'amazon',
      'apple',
      'microsoft',
      'uber',
      'adobe',
      'bloomberg',
      'airbnb',
      'linkedin',
      'salesforce',
      'oracle',
      'nvidia',
    ];
    const props = renderHub();
    const search = screen.getByRole('searchbox', { name: 'Filter companies' });
    fireEvent.change(search, { target: { value: 'app' } });
    const group = within(screen.getByRole('group', { name: 'Choose a company' }));
    expect(group.getByRole('button', { name: 'Apple' })).toBeTruthy();
    expect(group.queryByRole('button', { name: 'Google' })).toBeNull();
    expect(screen.getByText('1 match')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'net' } });
    expect(screen.getByText('1 match')).toBeTruthy();
    fireEvent.click(group.getByRole('button', { name: 'Explore Netflix interview loop playbook' }));
    expect(props.onOpenCompanyLoop).toHaveBeenCalledWith('netflix');

    fireEvent.change(search, { target: { value: 'zzzz' } });
    expect(screen.getByText('0 matches')).toBeTruthy();
    expect(screen.getByText(/No companies match/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all companies' }));
    expect(group.getByRole('button', { name: 'Google' })).toBeTruthy();
  });

  it('opens the same real set from the keyboard-accessible free plan shortcut', () => {
    renderHub();
    const shortcut = screen.getByRole('button', { name: 'Free Practice Plan' });
    expect(shortcut.tabIndex).toBe(0);
    fireEvent.click(shortcut);
    const sheet = within(screen.getByRole('dialog', { name: 'LinearBits problem set' }));
    expect(sheet.getByRole('button', { name: 'Open Two Sum Sorted' })).toBeTruthy();
    expect(sheet.getByRole('button', { name: 'Open Binary search' })).toBeTruthy();
  });

  it('shows the company tagline and study-order playbook bridge', () => {
    const props = renderHub();
    const shelf = openCompany();
    expect(
      shelf.getByText('Reported interview problems, from warm-ups to deeper challenges.'),
    ).toBeTruthy();
    expect(shelf.getByText('Suggested study order for Google')).toBeTruthy();
    fireEvent.click(shelf.getByRole('button', { name: 'View Google loop rounds' }));
    expect(props.onOpenCompanyLoop).toHaveBeenCalledWith('google');
  });
});
