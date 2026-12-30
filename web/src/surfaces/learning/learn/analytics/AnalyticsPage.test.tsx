// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { buildCatalog } from '@/content/catalog';
import { resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { staticCatalog } from '@/content/staticCatalog';
import { registerCoachHighlights } from '@/store/user-prefs/coachHighlights';
import { useCollabBridgeStore } from '@/store/collab';
import { AnalyticsPage } from './AnalyticsPage';

const enterLearn = vi.hoisted(() => vi.fn());
const enterCourseMap = vi.hoisted(() => vi.fn());
const openProblem = vi.hoisted(() => vi.fn());
const enterPlans = vi.hoisted(() => vi.fn());
const entitlement = vi.hoisted(() => ({ resolved: true, allowed: true, planUnavailable: false }));
const personalization = vi.hoisted(() => ({ canMark: true, planUnresolved: false }));
const startReviewSession = vi.hoisted(() => vi.fn((ids: string[]) => ids[0] ?? null));
const continueReviewSession = vi.hoisted(() => vi.fn(() => null));
vi.mock('@/surfaces/learning/learn/premium/useMemorizationEntitlement', () => ({
  useMemorizationEntitlement: () => entitlement,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));
vi.mock('@/store/study/reviewSession', () => ({ startReviewSession, continueReviewSession }));
vi.mock('@/platform/api/calendlyApi', () => ({ listEventTypes: async () => [] }));
vi.mock('@/platform/api/learningMistakeApi', () => ({
  getStreakFreezes: async () => ({ ok: true, data: { freezes: [] } }),
}));
vi.mock('@/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform')>()),
  isPlatformConfigured: async () => false,
}));
vi.mock('@/platform/api/learningApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/learningApi')>()),
  pullFsrsParamsDetail: async () => ({
    ok: true as const,
    status: 200,
    data: {
      contractVersion: 1,
      policyVersion: 'fsrs-v4.5-ml',
      w: [0.42, 0.91, 2.38, 10.9],
      scope: 'personal',
      source: 'padml',
    },
  }),
  pullSkillMastery: async () => ({
    ok: true as const,
    status: 200,
    data: [
      {
        skillId: 'arrays-two-pointers',
        masteryPct: 78,
        evidenceCount: 6,
        source: 'blended' as const,
        mlDifficulty: 0.55,
      },
    ],
  }),
  pullRecommendations: async () => ({
    ok: true as const,
    status: 200,
    data: [
      {
        id: 'rec-1',
        contractVersion: 1,
        policyVersion: 'learned-rank-v1',
        itemId: 'two-sum',
        title: 'Two Sum',
        reason: 'next_skill',
        reasonCode: 'next_skill',
        dismissible: true,
        feedbackOptions: ['helpful', 'not_helpful'],
      },
    ],
  }),
}));
vi.mock('@/platform/api/learningAi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/learningAi')>()),
  listLearningAiHistory: async () => [
    {
      id: 'hist-1',
      itemId: 'two-sum',
      mode: 'invariant_check',
      text: 'Preserve the complement map invariant at each index.',
      citations: [],
      fallback: false,
      policyVersion: 'learning-ai-v1',
      provider: 'gemini',
      createdAt: '2026-10-20T12:00:00Z',
    },
  ],
}));
vi.mock('@/store/study/reviewCatalog', () => ({
  schedulableSrsCards: (cards: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(cards).filter(([id]) => !id.startsWith('memory-house:'))),
}));
vi.mock('@/platform/session/authContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/session/authContext')>()),
  useAuthOptional: () => ({ userId: 'learner-1' }),
}));
const accountStreak = vi.hoisted(() => ({
  current: null as null | { days: Record<string, number>; streak: number },
}));
vi.mock('../dashboard/useAccountStreak', () => ({
  useAccountStreak: (days: Record<string, number>, streak: number) => ({
    ...(accountStreak.current ?? { days, streak }),
    server: null,
  }),
}));
vi.mock('@/platform/api/queries/learningStreakQueries', () => ({
  refreshLearningStreak: async () => undefined,
}));
const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));
vi.mock('@/store/workspace', () => ({
  useOptionalWorkspaceNavigation: () => null,
  useWorkspaceNavigation: () => ({
    openProblem,
    enterPlans,
    enterCourseMap,
    enterScratch: vi.fn(),
    enterLearn,
  }),
}));

const progressStats = vi.hoisted(() => ({
  current: {
    'two-sum': { attempts: 2, correct: 2, streak: 2, bestStreak: 2, mastered: true },
  } as Record<string, { attempts: number; correct: number; runPassed?: boolean }>,
}));
vi.mock('@/store/persistence/progress', () => ({
  useProgress: () => ({ stats: progressStats.current }),
}));

vi.mock('@/store/persistence/srs', () => ({
  useSrsData: () => ({
    cards: {
      'two-sum': { problemId: 'two-sum', reps: 4, intervalDays: 5, due: Date.now() },
      'memory-house:loci-1': {
        problemId: 'memory-house:loci-1',
        reps: 6,
        intervalDays: 5,
        due: Date.now(),
      },
    },
  }),
}));

vi.mock('@/store/persistence/assessments', () => ({
  useAssessments: () => ({}),
}));

vi.mock('@/store/persistence/activity', () => ({
  useActivity: () => ({ days: { '2026-10-21': 3 } }),
  computeDayStreak: () => 5,
  dayKey: (date: Date) =>
    [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map((part) => String(part).padStart(2, '0'))
      .join('-'),
}));

const learnProfile = vi.hoisted(() => ({ weeklyGoal: 10 }));

vi.mock('@/store/persistence/learnProfile', () => ({
  useLearnProfile: () => learnProfile,
}));

vi.mock('../dashboard/cloud/DashboardTagCloudWidget', () => ({
  DashboardTagCloudWidget: ({ onFilterCatalog }: { onFilterCatalog?: (tag: string) => void }) => (
    <button
      tabIndex={0}
      type="button"
      data-testid="mock-tag-cloud"
      onClick={() => onFilterCatalog?.('dp')}
    >
      tag
    </button>
  ),
}));

describe('AnalyticsPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/learn/analytics');
    setLiveCatalog(
      buildCatalog([
        {
          id: 'arrays',
          title: 'Arrays',
          topics: [
            {
              id: 'hashing',
              title: 'Hashing',
              items: [
                { id: 'hash-maps-lesson', kind: 'reading', title: 'Hash maps' },
                {
                  id: 'two-sum',
                  kind: 'problem',
                  pluginId: 'two-sum',
                  title: 'Two Sum',
                  difficulty: 'Easy',
                },
              ],
            },
          ],
        },
      ]),
      'static',
    );
  });
  afterEach(() => resetLiveCatalogForTests());

  it('keeps the analytics tab panel inside a single page main landmark', () => {
    const { container } = render(
      <main>
        <AnalyticsPage />
      </main>,
    );
    expect(container.querySelectorAll('main')).toHaveLength(1);
    const main = screen.getByRole('main');
    const panel = within(main).getByRole('tabpanel', { name: 'Deep Visualizers' });
    expect(within(panel).getByRole('region', { name: 'Learning Analytics Suite' })).toBeTruthy();
  });

  it('opens the tab in the address and writes the chosen one there', () => {
    window.history.replaceState(null, '', '/learn/analytics?section=pulse');
    render(<AnalyticsPage />);
    const tab = (name: string) => screen.getByRole('tab', { name });
    expect(tab('Ecosystem Pulse').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(tab('Deep Visualizers'));
    expect(tab('Deep Visualizers').getAttribute('aria-selected')).toBe('true');
    expect(window.location.search).toBe('');
    fireEvent.click(tab('Ecosystem Pulse'));
    expect(window.location.search).toBe('?section=pulse');
  });

  it('renders the header title and KPI cards', () => {
    render(<AnalyticsPage />);
    expect(screen.getByText('Learning Analytics & Mastery')).toBeTruthy();
    expect(screen.getAllByText('5').length).toBeGreaterThan(0); // day streak
    const solved = screen.getByText('Problems Solved').closest('.analytics-page__stat-card');
    expect(solved?.textContent?.replace(/\s+/g, ' ')).toContain('1 solved');
    expect(solved?.textContent).not.toMatch(/1\s+1/);
    const week = screen.getByText('Week Activity').closest('.analytics-page__stat-card');
    expect(week?.textContent?.replace(/\s+/g, ' ')).toContain('10 goals');
    const streak = screen.getByText('Day Streak').closest('.analytics-page__stat-card');
    expect(streak?.textContent?.replace(/\s+/g, ' ')).toContain('5 days');
    expect(screen.getByText('mastered')).toBeTruthy();
  });

  it("shows the account's streak and days once the server answers", () => {
    accountStreak.current = { streak: 9, days: { '2026-12-14': 2, '2026-12-15': 1 } };
    try {
      render(<AnalyticsPage />);
      const streak = screen.getByText('Day Streak').closest('.analytics-page__stat-card');
      expect(streak?.textContent?.replace(/\s+/g, ' ')).toContain('9 days');
      expect(screen.getByText(/2 active study day\(s\)/)).toBeTruthy();
    } finally {
      accountStreak.current = null;
    }
  });

  it('counts only catalog problems as solved, not lessons or retired items', () => {
    const saved = progressStats.current;
    progressStats.current = {
      ...saved,
      'hash-maps-lesson': { attempts: 3, correct: 3 },
      'retired-problem-id': { attempts: 1, correct: 0, runPassed: true },
    };
    try {
      render(<AnalyticsPage />);
      const solved = screen.getByText('Problems Solved').closest('.analytics-page__stat-card');
      expect(solved?.textContent?.replace(/\s+/g, ' ')).toContain('1 solved');
    } finally {
      progressStats.current = saved;
    }
  });

  it('offers My Scratch Pad only while the scratch flag is on', () => {
    const { unmount } = render(<AnalyticsPage />);
    expect(screen.getByRole('button', { name: /my scratch pad/i })).toBeTruthy();
    unmount();

    flags.off.add('scratch');
    try {
      render(<AnalyticsPage />);
      expect(screen.queryByRole('button', { name: /my scratch pad/i })).toBeNull();
    } finally {
      flags.off.clear();
    }
  });

  it('uses the singular when the weekly goal is one', () => {
    learnProfile.weeklyGoal = 1;
    try {
      render(<AnalyticsPage />);
      expect(screen.getByText('goal')).toBeTruthy();
    } finally {
      learnProfile.weeklyGoal = 10;
    }
  });

  it('expands the seven-day details without changing the selected analytics section', async () => {
    render(<AnalyticsPage />);
    fireEvent.click(screen.getByRole('tab', { name: /Ecosystem Pulse/i }));
    const toggle = screen.getByRole('button', { name: /Show daily detail/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const chart = screen.getByRole('list', { name: 'Activity by day' });
    expect(within(chart).getAllByRole('listitem')).toHaveLength(7);
    const current = chart.querySelector('time')?.dateTime;
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(
      screen.getByRole('list', { name: 'Activity by day' }).querySelector('time')?.dateTime,
    ).not.toEqual(current);
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(
      screen.getByRole('list', { name: 'Activity by day' }).querySelector('time')?.dateTime,
    ).toEqual(current);
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)?.contains(chart)).toBe(
      true,
    );
    fireEvent.click(toggle);
    expect(screen.queryByRole('list', { name: 'Activity by day' })).toBeNull();
    expect(await screen.findByText(/Ecosystem Pulse/i)).toBeTruthy();
  });

  it('switches between visualizer suite and pulse tabs and links to certifications', async () => {
    enterLearn.mockClear();
    render(<AnalyticsPage />);

    expect(screen.getByRole('region', { name: 'Learning Analytics Suite' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Credentials & Certificates/i })).toBeNull();

    fireEvent.click(screen.getByTestId('open-verified-credentials-tab-btn'));
    expect(enterLearn).toHaveBeenCalledWith('certifications');

    fireEvent.click(screen.getByRole('tab', { name: /Ecosystem Pulse/i }));
    expect(await screen.findByText(/Ecosystem Pulse/i)).toBeTruthy();
  });

  it('keeps a tag click on the page so the cloud inspector can open', () => {
    enterCourseMap.mockClear();
    render(<AnalyticsPage />);
    fireEvent.click(screen.getByTestId('mock-tag-cloud'));
    // Every tag click used to leave for the unfiltered course map, so the
    // inspector and its "Practice pattern" action were unreachable.
    expect(enterCourseMap).not.toHaveBeenCalled();
  });

  it('sends pulse card actions to their real destinations', async () => {
    enterLearn.mockClear();
    const openHubSpy = vi
      .spyOn(useCollabBridgeStore.getState(), 'openHub')
      .mockImplementation(() => {});
    try {
      render(<AnalyticsPage />);
      fireEvent.click(screen.getByRole('tab', { name: /Ecosystem Pulse/i }));
      fireEvent.click(await screen.findByRole('button', { name: /Manage/i }));
      expect(openHubSpy).toHaveBeenCalledWith('scheduling');

      fireEvent.click(screen.getByRole('button', { name: /View Tracks/i }));
      expect(enterLearn).toHaveBeenCalledWith('certifications');
    } finally {
      openHubSpy.mockRestore();
    }
  });

  it('withholds review numbers until the memorization entitlement allows them', () => {
    entitlement.allowed = false;
    try {
      render(<AnalyticsPage />);
      const retention = screen.getByText('SRS Retention').closest('.analytics-page__stat-card');
      expect(retention?.textContent).not.toContain('mastered');
      expect(retention?.textContent).toContain('—');
      expect(screen.queryByText(/cards? due/)).toBeNull();
      expect(screen.queryByText(/due today/)).toBeNull();
      expect(
        (screen.getByRole('button', { name: /5-Min Blitz/ }) as HTMLButtonElement).disabled,
      ).toBe(true);
    } finally {
      entitlement.allowed = true;
    }
  });

  it('counts review numbers over the deck a review can reach', () => {
    render(<AnalyticsPage />);
    const retention = screen.getByText('SRS Retention').closest('.analytics-page__stat-card');
    expect(retention?.textContent?.replace(/\s+/g, ' ')).toContain('1 mastered');
    const forecast = screen.getByText(/due today/).closest('p,div');
    expect(forecast?.textContent?.replace(/\s+/g, ' ')).toContain('1 due today');
    expect(screen.getByText('1 card due')).toBeTruthy();
  });

  it('keeps local reviews available without loading account telemetry on Free', async () => {
    personalization.canMark = false;
    try {
      render(<AnalyticsPage />);
      expect(screen.getByText('1 card due')).toBeTruthy();
      const fsrs = within(screen.getByTestId('fsrs-optimizer-card'));
      expect(
        await fsrs.findByText('Personalization is unavailable for this account.'),
      ).toBeTruthy();
      expect(screen.queryByText('Loading telemetry…')).toBeNull();
    } finally {
      personalization.canMark = true;
    }
  });

  it('starts a review run from the 5-Min Blitz card', () => {
    openProblem.mockClear();
    enterPlans.mockClear();
    startReviewSession.mockClear();
    render(<AnalyticsPage />);
    expect(screen.getByText('1 card due')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /5-Min Blitz/ }));
    expect(startReviewSession).toHaveBeenCalledWith(['two-sum'], 'learner-1');
    expect(openProblem).toHaveBeenCalledWith('two-sum', { stage: 'run' });
    expect(enterPlans).not.toHaveBeenCalled();
  });

  it('wires the section tabs to their panel and moves with arrow keys', async () => {
    render(<AnalyticsPage />);
    const tabs = within(screen.getByRole('tablist', { name: 'Analytics Surface Views' }));
    const activeSection = (name: string) => {
      const tab = tabs.getByRole('tab', { name, selected: true });
      const panel = screen.getByRole('tabpanel', { name });
      expect(tab.id).toBeTruthy();
      expect(panel.id).toBeTruthy();
      expect(tab.getAttribute('aria-controls')).toBe(panel.id);
      expect(panel.getAttribute('aria-labelledby')).toBe(tab.id);
      expect(tab.tabIndex).toBe(0);
      return tab;
    };
    const suite = activeSection('Deep Visualizers');

    fireEvent.keyDown(suite, { key: 'ArrowRight' });
    const pulse = activeSection('Ecosystem Pulse');
    expect(document.activeElement).toBe(pulse);
    expect(suite.tabIndex).toBe(-1);

    fireEvent.keyDown(pulse, { key: 'Home' });
    const suiteAgain = activeSection('Deep Visualizers');
    expect(document.activeElement).toBe(suiteAgain);
    expect(pulse.tabIndex).toBe(-1);
  });

  it('renders ML & AI Coach Intelligence cards and Saved Guidance Library', async () => {
    const sampleProblem = staticCatalog.items.find((it) => it.kind === 'problem')!;
    registerCoachHighlights({
      accountId: 'learner-1',
      item: { ...sampleProblem, contentVersion: '1' },
      historyId: 'hist-1',
      text: `${sampleProblem.title} array sorted pointer map target sum index window`,
    });
    render(<AnalyticsPage />);

    expect(await screen.findByTestId('fsrs-optimizer-card')).toBeTruthy();
    expect(await screen.findByText('Personalized Weights')).toBeTruthy();
    expect(await screen.findByText(/ML \+ Statistical Blend/)).toBeTruthy();
    expect(await screen.findByText('learned-rank-v1')).toBeTruthy();
    expect(screen.getByTestId('saved-coach-library')).toBeTruthy();
    expect(screen.getByTestId('interview-readiness-radar-card')).toBeTruthy();
    expect(screen.getByTestId('export-readiness-report-btn')).toBeTruthy();
  });
});
