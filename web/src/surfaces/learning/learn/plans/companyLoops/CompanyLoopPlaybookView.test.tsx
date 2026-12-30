/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { CompanyInterviewPlaybook } from '@/platform/api/companyLoopsApi';
import type { CompanyLoopsController } from './useCompanyLoopsController';

const pushAppUrl = vi.hoisted(() => vi.fn());

vi.mock('@/lib/navigation/appRoute', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/navigation/appRoute')>()),
  pagePath: (id: string) => (id === 'tech' ? '/learn/tech' : `/${id}`),
  pushAppUrl: (...args: unknown[]) => pushAppUrl(...args),
}));

vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({ title }: { title: string }) => (
    <div data-testid="pro-upsell">{title}</div>
  ),
}));

import { CompanyLoopPlaybookView } from './CompanyLoopPlaybookView';
import { PlanDetailCompanyLoopBar } from './PlanDetailCompanyLoopBar';

const SAMPLE_PLAYBOOK: CompanyInterviewPlaybook = {
  companyId: 'google',
  companyName: 'Google',
  headline: 'Algorithmic clarity and scale-first engineering',
  processSummary: 'Hiring committee reviews written interviewer packets blindly.',
  typicalTimeline: '4–6 weeks · 4–5 rounds',
  planTemplateId: 'company-google',
  rounds: [
    {
      id: 'google-junior-1',
      companyId: 'google',
      level: 'junior',
      sortOrder: 1,
      title: 'Technical Phone Screen',
      roundKind: 'coding',
      durationMinutes: 45,
      summary: 'Core graph/tree problem without autocomplete.',
      highCut: true,
      highCutReason: 'Skipping edge-case dry runs causes most phone-screen rejections.',
      whatItTests: ['Explicit constraints', 'Optimal data structures'],
      candidateTips: ['Dry run aloud before declaring done'],
      skillIds: ['big-o', 'python'],
      courseSlugs: ['algorithms'],
    },
    {
      id: 'google-senior-1',
      companyId: 'google',
      level: 'senior',
      sortOrder: 1,
      title: 'Large-Scale System Design (L5+)',
      roundKind: 'system_design',
      durationMinutes: 45,
      summary: 'Open-ended distributed systems design.',
      highCut: true,
      whatItTests: [],
      candidateTips: [],
      skillIds: [],
      courseSlugs: [],
      locked: true,
      minPlan: 'pro',
    },
  ],
};

function makeController(overrides: Partial<CompanyLoopsController> = {}): CompanyLoopsController {
  return {
    viewerScope: 'guest:0',
    playbooks: [SAMPLE_PLAYBOOK],
    loading: false,
    error: false,
    refetch: vi.fn(),
    hasProLoops: false,
    canSyncCloud: false,
    saveStatus: 'device',
    retrySave: vi.fn(async () => undefined),
    signedIn: false,
    progressFor: () => undefined,
    setTargetLevel: vi.fn(),
    toggleRoundCompleted: vi.fn(),
    saveNotes: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  pushAppUrl.mockReset();
});

describe('Wave 2 CompanyLoopPlaybookView', () => {
  it('renders full Junior rounds with high-cut warnings, rubrics, and Tech/Course prep bridges', () => {
    const controller = makeController();
    render(
      <CompanyLoopPlaybookView
        companyId="google"
        initialLevel="junior"
        controller={controller}
        companyTemplate={undefined}
        creatingTemplate={null}
        onBack={vi.fn()}
        onSelectLevel={vi.fn()}
        onUseTemplate={vi.fn()}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Google Hiring Playbook' })).toBeTruthy();
    expect(screen.getByText('Technical Phone Screen')).toBeTruthy();
    expect(screen.getByText('Topics to practice in order')).toBeTruthy();
    expect(screen.getByText('Topological sorting')).toBeTruthy();
    expect(screen.getByText(/Memory Rooms for Google/)).toBeTruthy();
    expect(screen.getByText(/Skipping edge-case dry runs/)).toBeTruthy();
    expect(screen.getByText('Explicit constraints')).toBeTruthy();
    expect(screen.getByText(/45 min left/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'High-cut (1)' }));
    expect(screen.getByText('Technical Phone Screen')).toBeTruthy();
    const notes = screen.getByRole('textbox');
    fireEvent.change(notes, { target: { value: 'Practice' } });
    expect(screen.getByText('8 / 4000')).toBeTruthy();
    fireEvent.keyDown(notes, { key: 'Enter', metaKey: true });
    fireEvent.blur(notes);
    expect(controller.saveNotes).toHaveBeenCalledExactlyOnceWith(
      'google',
      'Practice',
      'junior',
      '',
    );

    // Mark prepared toggles completion
    fireEvent.click(screen.getByRole('button', { name: 'Mark prepared' }));
    expect(controller.toggleRoundCompleted).toHaveBeenCalledWith(
      'google',
      'google-junior-1',
      'junior',
    );

    // Bridge chips deep-link straight to Tech Encyclopedia & Course Map
    fireEvent.click(screen.getByRole('button', { name: /Big O/ }));
    expect(pushAppUrl).toHaveBeenCalledWith('/learn/tech/big-o');

    fireEvent.click(screen.getByRole('button', { name: /Algorithms Course Map/ }));
    expect(pushAppUrl).toHaveBeenCalledWith('/learn/map/algorithms');

    fireEvent.click(
      screen.getByRole('button', { name: /Drill all round skills in Interview Bank/ }),
    );
    expect(pushAppUrl).toHaveBeenCalledWith('/learn/tech?mode=questions&skills=big-o%2Cpython');

    fireEvent.click(screen.getByRole('button', { name: /Drill 2 level skills in Interview Bank/ }));
    expect(pushAppUrl).toHaveBeenCalledWith('/learn/tech?mode=questions&skills=big-o%2Cpython');
  });

  it('renders an in-page company switcher and uses workspace navigation for bridge chips', () => {
    const onSelectCompany = vi.fn();
    const onNavigateUrl = vi.fn();
    const controller = makeController({
      playbooks: [
        SAMPLE_PLAYBOOK,
        {
          ...SAMPLE_PLAYBOOK,
          companyId: 'netflix',
          companyName: 'Netflix',
          rounds: [],
        },
      ],
    });
    render(
      <CompanyLoopPlaybookView
        companyId="google"
        initialLevel="junior"
        controller={controller}
        companyTemplate={undefined}
        creatingTemplate={null}
        onBack={vi.fn()}
        onSelectCompany={onSelectCompany}
        onSelectLevel={vi.fn()}
        onNavigateUrl={onNavigateUrl}
        onUseTemplate={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Netflix' }));
    expect(onSelectCompany).toHaveBeenCalledWith('netflix');

    fireEvent.click(screen.getByRole('button', { name: /Big O/ }));
    expect(onNavigateUrl).toHaveBeenCalledWith('/learn/tech/big-o');
  });

  it('shows transparent preview + Pro upsell on locked Senior rounds for Free/guest viewers', () => {
    const controller = makeController({ hasProLoops: false });
    render(
      <CompanyLoopPlaybookView
        companyId="google"
        initialLevel="senior"
        controller={controller}
        companyTemplate={undefined}
        creatingTemplate={null}
        onBack={vi.fn()}
        onSelectLevel={vi.fn()}
        onUseTemplate={vi.fn()}
      />,
    );

    expect(screen.getByText('Large-Scale System Design (L5+)')).toBeTruthy();
    expect(screen.getByTestId('pro-upsell').textContent).toContain('Senior & Staff');
    expect(screen.queryByRole('button', { name: 'Mark prepared' })).toBeNull();
  });

  it('unlocks Senior rubrics, Mark prepared, and cloud-synced notes badge for Pro viewers', () => {
    const proPlaybook: CompanyInterviewPlaybook = {
      ...SAMPLE_PLAYBOOK,
      rounds: SAMPLE_PLAYBOOK.rounds.map((r) => {
        if (r.level !== 'senior') return r;
        const { minPlan: _omitMinPlan, ...rest } = r;
        void _omitMinPlan;
        return {
          ...rest,
          locked: false,
          highCutReason: 'Down-leveling occurs without explicit capacity math.',
          whatItTests: ['Sharding boundaries', 'Failure modes'],
          candidateTips: ['Quantify QPS and tail latency first'],
          skillIds: ['system-design'],
          courseSlugs: ['design'],
        };
      }),
    };
    const controller = makeController({
      viewerScope: 'account:pro-1:1',
      playbooks: [proPlaybook],
      hasProLoops: true,
      canSyncCloud: true,
      saveStatus: 'saved',
      signedIn: true,
    });
    render(
      <CompanyLoopPlaybookView
        companyId="google"
        initialLevel="senior"
        controller={controller}
        companyTemplate={undefined}
        creatingTemplate={null}
        onBack={vi.fn()}
        onSelectLevel={vi.fn()}
        onUseTemplate={vi.fn()}
      />,
    );

    expect(screen.queryByTestId('pro-upsell')).toBeNull();
    expect(screen.getByText(/Down-leveling occurs without explicit capacity math/)).toBeTruthy();
    expect(screen.getByText('Sharding boundaries')).toBeTruthy();
    expect(screen.getByText('Synced to your Pro account')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mark prepared' }));
    expect(controller.toggleRoundCompleted).toHaveBeenCalledWith(
      'google',
      'google-senior-1',
      'senior',
    );
  });
});

vi.mock('./useCompanyLoopsController', () => ({
  useCompanyLoopsController: () => makeController(),
}));

describe('PlanDetailCompanyLoopBar', () => {
  it('surfaces active company loop context and opens the playbook on click', () => {
    const onOpen = vi.fn();
    render(<PlanDetailCompanyLoopBar companyId="google" onOpenPlaybook={onOpen} />);
    expect(screen.getByText(/Google Interview Loop/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Open loop playbook/ }));
    expect(onOpen).toHaveBeenCalledWith('google', 'junior');
  });
});
