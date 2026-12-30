// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryIcon, RotateCcwIcon } from 'lucide-react';
import {
  DashboardRunQueue,
  freePracticePriceDetail,
  type RunQueueLeg,
  type RunQueueStep,
} from './DashboardRunQueue';
import { DEFAULT_LEARNING_PROFILE, type PreparationPhase } from './learningInsights';

vi.mock('./DashboardPlanPanel', () => ({
  DashboardPlanPanel: () => <div data-testid="plan-panel" />,
}));

// Free-plan row: a non-Pro viewer with a published free set, by default.
const billing = vi.hoisted(() => ({ meError: false }));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', async () => {
  const actual = await vi.importActual<
    typeof import('@linearbits/shared/billing/EntitlementsProvider')
  >('@linearbits/shared/billing/EntitlementsProvider');
  return {
    ...actual,
    useOptionalEntitlements: () =>
      billing.meError ? { me: null, meError: true } : actual.useOptionalEntitlements(),
  };
});

const free = vi.hoisted(() => ({
  enabled: true,
  allowed: false,
  resolved: true,
  template: {
    id: 'free-practice',
    title: 'Free Practice Plan',
    problemCount: 24,
    itemIds: Array.from({ length: 24 }, (_, i) => `p${i}`),
  } as {
    id: string;
    title: string;
    problemCount: number;
    itemIds: string[];
  } | null,
  /** Ids a guest cannot open; everything else in the template is open. */
  lockedIds: [] as string[],
  requestStart: vi.fn(),
  enterPlans: vi.fn(),
  // No category rules by default — set per-test to exercise the
  // category-aware branch of the row's copy.
  rules: undefined as
    | { difficulties?: string[]; courseIds?: string[]; courseTitles?: Record<string, string> }
    | undefined,
}));

vi.mock('@/hooks/useFreeSetConfig', () => ({
  useFreeSetConfig: () => ({
    enabled: free.enabled,
    itemIds: ['two-sum-sorted'],
    guestTasteCount: 1,
    rules: free.rules,
  }),
}));
vi.mock('@/surfaces/learning/learn/premium/premiumFeatures', () => ({
  // Free holds `premium_content`, so only `plans` tells a subscriber apart.
  usePremiumFeature: (feature: string) => ({
    allowed: feature === 'plans' ? free.allowed : true,
    resolved: free.resolved,
    loading: false,
  }),
}));
vi.mock('@/surfaces/learning/learn/plans/data/planTemplatesApi', () => ({
  useFreePracticeTemplate: () => ({ template: free.template, loading: false }),
  requestFreePracticeStart: () => free.requestStart(),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ enterPlans: free.enterPlans }),
}));
// Mocked at the hook seam so this suite tests the row's copy branches, not
// catalog membership semantics (fixture ids are not real catalog items).
vi.mock('@/surfaces/learning/learn/plans/planState/usePlanItemsAccess', () => ({
  usePlanItemsAccess: (itemIds: readonly string[]) => {
    const locked = itemIds.filter((id) => free.lockedIds.includes(id));
    return {
      openCount: itemIds.length - locked.length,
      lockedCount: locked.length,
      firstLockedId: locked[0] ?? null,
      signInUnlocks: locked.length > 0,
    };
  },
}));

const phase: PreparationPhase = {
  id: 'foundation',
  label: 'Foundation',
  guidance: 'Build breadth first.',
};

const insights = {
  phase,
  coachBrief: 'brief',
  coachAgenda: ['a', 'b', 'c'],
  todayMinutes: 30,
};

function baseProps() {
  return {
    legs: [] as RunQueueLeg[],
    waypoint: null,
    daysToInterview: 12 as number | null,
    hasInterviewDate: true,
    phase,
    profile: DEFAULT_LEARNING_PROFILE,
    insights,
    weeklyGoal: 5,
    copyState: 'idle' as const,
    onUpdateProfile: vi.fn(),
    onWeeklyGoalChange: vi.fn(),
    onCopyCoachBrief: vi.fn(),
  };
}

const steps: RunQueueStep[] = [
  {
    id: 'resume',
    icon: HistoryIcon,
    eyebrow: 'Resume',
    title: 'Heap sort',
    done: true,
    cta: { label: 'Continue', onClick: vi.fn() },
  },
  {
    id: 'mission-review',
    icon: RotateCcwIcon,
    eyebrow: 'Review',
    title: 'Review 3 due cards',
    minutes: 10,
    cta: { label: 'Start', onClick: vi.fn() },
  },
  {
    id: 'mission-advance',
    icon: RotateCcwIcon,
    eyebrow: 'Advance',
    title: 'Two sum II',
    minutes: 15,
    cta: { label: 'Start', onClick: vi.fn() },
  },
  {
    id: 'mission-locked',
    icon: RotateCcwIcon,
    eyebrow: 'Repair',
    title: 'Nothing to repair',
    locked: true,
    cta: null,
  },
];

describe('DashboardRunQueue', () => {
  beforeEach(() => {
    free.enabled = true;
    free.allowed = false;
    free.resolved = true;
    free.template = {
      id: 'free-practice',
      title: 'Free Practice Plan',
      problemCount: 24,
      itemIds: Array.from({ length: 24 }, (_, i) => `p${i}`),
    };
    free.rules = undefined;
    free.lockedIds = [];
    free.requestStart.mockReset();
    free.enterPlans.mockReset();
    billing.meError = false;
  });

  it('renders an ordered sequence with done/active/queued/locked states', () => {
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);

    const list = screen.getByRole('list', { name: 'Today, 1 of 4 steps complete' });
    expect(list.classList.contains('learn-runq')).toBe(true);

    const items = list.querySelectorAll('.learn-runq__step');
    expect(items[0]?.getAttribute('data-state')).toBe('done');
    // First non-done, non-locked step is the active one and carries aria-current.
    expect(items[1]?.getAttribute('data-state')).toBe('active');
    expect(items[1]?.getAttribute('aria-current')).toBe('step');
    expect(items[2]?.getAttribute('data-state')).toBe('queued');
    expect(items[3]?.getAttribute('data-state')).toBe('locked');
    // The road splits at the active node: behind it solid, ahead dashed.
    expect(items[1]?.getAttribute('data-road')).toBe('behind');
    expect(items[2]?.getAttribute('data-road')).toBe('ahead');
  });

  it('places guide popovers outside paragraph content', () => {
    const guided: RunQueueStep = {
      ...steps[0]!,
      guide: {
        guideId: 'dex',
        name: 'Dex',
        place: 'Graph Garden',
        portrait: '',
        portraitThumb: '',
      },
    };
    const { container } = render(<DashboardRunQueue {...baseProps()} steps={[guided]} />);
    const popover = container.querySelector('.learn-runq__guide .char-avatar-popover');
    expect(popover).toBeTruthy();
    expect(popover?.closest('p')).toBeNull();
  });

  it('filters only completed steps and keeps locked and current work available', () => {
    render(<DashboardRunQueue {...baseProps()} steps={steps} compact />);
    const filter = screen.getByRole('button', { name: 'Hide completed' });
    expect(screen.getByText('Heap sort')).toBeTruthy();
    fireEvent.click(filter);
    expect(filter.getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText('Heap sort')).toBeNull();
    expect(screen.getByText('Review 3 due cards').closest('li')?.getAttribute('aria-current')).toBe(
      'step',
    );
    expect(screen.getByText('Nothing to repair')).toBeTruthy();
    fireEvent.click(filter);
    expect(screen.getByText('Heap sort')).toBeTruthy();
  });

  it('shows time for actionable steps and filters out completed and locked work', () => {
    render(<DashboardRunQueue {...baseProps()} steps={steps} compact />);
    expect(screen.getByText('25 min left')).toBeTruthy();
    const ready = screen.getByRole('button', { name: 'Ready now (2)' });
    fireEvent.click(ready);
    expect(screen.queryByText('Heap sort')).toBeNull();
    expect(screen.queryByText('Nothing to repair')).toBeNull();
    expect(screen.getByText('Two sum II')).toBeTruthy();
    fireEvent.click(ready);
    expect(screen.getByText('Heap sort')).toBeTruthy();
  });

  it('keeps the active work visible and reveals the complete plan on request', () => {
    const leg: RunQueueLeg = {
      id: 'arrays',
      kind: 'topic',
      title: 'Arrays',
      completed: 3,
      total: 21,
      onMap: vi.fn(),
    };
    render(<DashboardRunQueue {...baseProps()} steps={steps} legs={[leg]} compact />);

    expect(screen.getByText('Review 3 due cards')).toBeTruthy();
    expect(screen.queryByText('Nothing to repair')).toBeNull();
    expect(screen.queryByText('Arrays')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /See full plan/ }));
    expect(screen.getByText('Nothing to repair')).toBeTruthy();
    expect(screen.getByText('Arrays')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show less' }));
    expect(screen.queryByText('Arrays')).toBeNull();
  });

  it('keeps a locked step’s unlock CTA clickable — locked means withheld, not missing', () => {
    const unlock = vi.fn();
    const withheldSteps: RunQueueStep[] = [
      {
        id: 'daily',
        icon: RotateCcwIcon,
        eyebrow: 'Daily challenge',
        title: 'LRU cache',
        locked: true,
        cta: { label: 'Unlock', onClick: unlock },
      },
    ];
    render(<DashboardRunQueue {...baseProps()} steps={withheldSteps} />);

    const button = screen.getByRole('button', { name: 'Unlock' }) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(unlock).toHaveBeenCalledTimes(1);
    // The sr-only state must promise exactly what the control delivers.
    expect(screen.getByText(/locked — unlock to open/)).toBeTruthy();
  });

  it('gives the active step the expanded start button and done steps a revisit', () => {
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);

    // Queued steps expose a compact jump button with the same label; only the
    // active step gets the expanded start treatment.
    const starts = screen.getAllByRole('button', { name: 'Start' });
    const start = starts.find((button) => button.classList.contains('learn-runq__start'));
    expect(start).toBeTruthy();
    fireEvent.click(start!);
    expect(steps[1]!.cta!.onClick).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Revisit' }));
    expect(steps[0]!.cta!.onClick).toHaveBeenCalled();
  });

  it('renders queued legs with progress and continue/map actions', () => {
    const leg: RunQueueLeg = {
      id: 'arrays',
      kind: 'topic',
      title: 'Arrays',
      completed: 3,
      total: 21,
      nextItemTitle: 'Two pointers',
      onContinue: vi.fn(),
      onMap: vi.fn(),
    };
    render(<DashboardRunQueue {...baseProps()} steps={steps} legs={[leg]} />);

    expect(screen.getByText('Arrays')).toBeTruthy();
    expect(screen.getByText('Next: Two pointers')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(leg.onContinue).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    expect(leg.onMap).toHaveBeenCalled();
  });

  it('shows the countdown destination and toggles the inline plan editor', () => {
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);

    expect(screen.getByText('12 days')).toBeTruthy();
    const toggle = screen.getByRole('button', { name: 'Adjust target' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('plan-panel')).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('plan-panel')).toBeTruthy();
  });

  it('asks for an interview date when none is set, with the promoted footer', () => {
    const { container } = render(
      <DashboardRunQueue
        {...baseProps()}
        steps={steps}
        daysToInterview={null}
        hasInterviewDate={false}
      />,
    );

    expect(screen.getByText('No interview date')).toBeTruthy();
    // The no-date footer is the highest-leverage new-user action — it takes
    // the accent treatment and a primary-weight button.
    expect(
      container.querySelector('.learn-runq__step--destination')?.getAttribute('data-promoted'),
    ).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Set your interview date' }));
    expect(screen.getByTestId('plan-panel')).toBeTruthy();
  });

  it('renames mission eyebrows to plain language at render time', () => {
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    // resume and the missions map to plain phrases; unknown ids keep the
    // eyebrow the model supplied.
    expect(screen.getByText('Pick up where you left off')).toBeTruthy();
    expect(screen.queryByText('Resume')).toBeNull();
    expect(screen.getByText('New ground')).toBeTruthy();
    expect(screen.queryByText('Advance')).toBeNull();
    expect(screen.getByText('Repair')).toBeTruthy();
  });

  it('opens the plan editor when the header requests it', () => {
    const { rerender } = render(
      <DashboardRunQueue {...baseProps()} steps={steps} planOpenRequest={0} />,
    );
    expect(screen.queryByTestId('plan-panel')).toBeNull();

    rerender(<DashboardRunQueue {...baseProps()} steps={steps} planOpenRequest={1} />);
    expect(screen.getByTestId('plan-panel')).toBeTruthy();
  });

  it('offers the free practice plan to a viewer without the plans entitlement', () => {
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);

    expect(screen.getByText('Free Practice Plan')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start the free Practice set' }));
    // The Plans surface performs the start — it is the one place that can
    // resume an existing copy instead of creating a duplicate.
    expect(free.requestStart).toHaveBeenCalled();
    expect(free.enterPlans).toHaveBeenCalled();
  });

  it('advertises the whole plan to a guest and names what an account opens', () => {
    // The plan keeps its locked steps now, so the row must not shrink to the
    // one problem a guest can open — it names both halves.
    free.lockedIds = Array.from({ length: 23 }, (_, i) => `p${i + 1}`);
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);

    expect(
      screen.getByText(/1 problem open now — sign in free to unlock the other 23 of 24\./),
    ).toBeTruthy();
    expect(screen.queryByText(/^1 problem covering all 22 topics/)).toBeNull();
  });

  it('never claims the rest of the library stays free to read', () => {
    // catalogAccessVerdict ties read and practice together — a locked item is
    // a hard content wall, not read-only. This row must not promise otherwise,
    // with or without a published category policy.
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    expect(screen.queryByText(/stays free to read/)).toBeNull();

    free.rules = {
      difficulties: ['Easy'],
      courseIds: ['design'],
      courseTitles: { design: 'System Design' },
    };
    const { container } = render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    expect(container.textContent).not.toContain('stays free to read');
  });

  it('quotes no token price while the server prices nothing', () => {
    free.rules = {
      difficulties: ['Easy'],
      courseIds: ['design'],
      courseTitles: { design: 'System Design' },
    };
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    expect(screen.getByText(/^Start with this \d+-problem plan\.$/)).toBeTruthy();
    expect(screen.queryByText(/token/)).toBeNull();
    expect(screen.queryByText(/free to practice with an account/)).toBeNull();
    expect(screen.queryByText(/Easy problems and System Design/)).toBeNull();
  });

  it('names a run, a Recall Dojo, a debug session, or an assessment when the server prices it', () => {
    expect(
      freePracticePriceDetail(
        {
          live: true,
          unlimited: false,
          allowance: 1000,
          rows: [
            { actionKey: 'problem_unlock', cost: 1, label: 'Problem', detail: '' },
            { actionKey: 'code_run', cost: 2, label: 'Run', detail: '' },
            { actionKey: 'dojo_session', cost: 4, label: 'Dojo', detail: '' },
            { actionKey: 'debug_trace', cost: 5, label: 'Debug', detail: '' },
            { actionKey: 'timed_assessment', cost: 6, label: 'Assessment', detail: '' },
          ],
        },
        24,
      ),
    ).toBe(
      '1 token opens a whole problem, 2 tokens run your code, 4 tokens start a Recall Dojo, 5 tokens step through a debug session, 6 tokens start a timed assessment, and every account gets 1,000 tokens a month. Start with this 24-problem plan.',
    );
  });

  it('does not price a problem while the plan could not be confirmed', () => {
    billing.meError = true;
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    expect(screen.getByText(/could not confirm your plan/)).toBeTruthy();
    expect(screen.queryByText(/token opens a whole problem/)).toBeNull();
  });

  it('hides the free plan from subscribers, from unsettled entitlements, and when the set is off', () => {
    free.allowed = true;
    const { unmount } = render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    expect(screen.queryByText('Free Practice Plan')).toBeNull();
    unmount();

    free.allowed = false;
    free.resolved = false;
    const second = render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    expect(screen.queryByText('Free Practice Plan')).toBeNull();
    second.unmount();

    free.resolved = true;
    free.enabled = false;
    render(<DashboardRunQueue {...baseProps()} steps={steps} />);
    expect(screen.queryByText('Free Practice Plan')).toBeNull();
  });

  it('renders the rehearsal waypoint only when provided', () => {
    const waypoint = { guidance: 'Simulate full interviews.', onEnterPlans: vi.fn() };
    render(<DashboardRunQueue {...baseProps()} steps={steps} waypoint={waypoint} />);

    expect(screen.getByText('Simulate full interviews.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open Practice' }));
    expect(waypoint.onEnterPlans).toHaveBeenCalled();
  });
});
