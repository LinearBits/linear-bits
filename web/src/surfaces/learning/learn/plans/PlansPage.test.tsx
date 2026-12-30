/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
let testRuntime = createTestRuntime();
function render(ui: ReactElement) {
  return rtlRender(ui, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <RuntimeProvider runtime={testRuntime}>{children}</RuntimeProvider>
    ),
  });
}
import { useEffect } from 'react';
import { readGalleryPagerSession } from '@/store/study/galleryPagerSession';
import { GUEST_DATA_MIGRATED_EVENT } from '@/store/guestPersistence/events';

const mockAuth = vi.hoisted(() => ({
  present: true,
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: true,
  userId: null as string | null,
  identityEpoch: 0,
}));
const billing = vi.hoisted(() => ({
  current: null as { me: object | null; meError: boolean; meHidden: boolean } | null,
}));
const itemVerdicts = vi.hoisted(
  () => new Map<string, { locked: boolean; reason?: 'sign-in' | 'plan' }>(),
);

vi.mock('@/surfaces/learning/learn/orbit/OrbitButton', () => ({
  OrbitButton: () => null,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    mockAuth.present
      ? {
          configured: mockAuth.configured,
          loading: mockAuth.loading,
          authUnavailable: mockAuth.authUnavailable,
          isAnonymous: mockAuth.isAnonymous,
          userId: mockAuth.userId,
          identityEpoch: mockAuth.identityEpoch,
        }
      : null,
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => billing.current,
}));

// Stable identities, as the real hooks memoize theirs: the surface's callbacks
// (and the subscription they arm) are keyed on them.
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', () => {
  const verdictFor = (itemId: string) => itemVerdicts.get(itemId) ?? { locked: false };
  return { useCatalogItemVerdict: () => verdictFor };
});

// All hook mocks return hoisted-stable objects: the real hooks memoize their
// values, and a fresh `push`/repo per render would re-arm PlansSurface's
// fetch effect every render — an infinite act() loop, not a realistic surface.
const { summaries, planApi, planState, toastApi, navApi, freeTemplate, curatedTemplate } =
  vi.hoisted(() => {
    const summaries = vi.fn(async () => [] as unknown[]);
    return {
      summaries,
      planApi: {
        repo: {
          kind: 'guest',
          summaries,
          get: vi.fn(),
          create: vi.fn(),
          refreshFreePractice: vi.fn(),
          delete: vi.fn(),
          setArchived: vi.fn(),
        },
        loadPlan: vi.fn(async (_id: string) => null as unknown),
        closePlan: vi.fn(),
        stopRun: vi.fn(),
        resumeRun: vi.fn(() => 0),
        activePlan: null as unknown,
        saving: false,
      },
      // The real provider republishes a fresh api object on every state flip
      // while its actions keep their identity; `fresh` reproduces that.
      planState: { fresh: false },
      toastApi: { push: vi.fn() },
      navApi: { enterWorkspace: vi.fn(), openProblem: vi.fn() },
      freeTemplate: {
        id: 'free-practice',
        title: 'Free Practice Plan',
        tagline: 'One per pattern.',
        icon: 'Sparkles',
        isFreeSet: true,
        itemIds: ['two-sum-sorted', 'binary-search'],
        problemCount: 2,
        totalEstimatedMinutes: 30,
        difficulty: { Easy: 2, Medium: 0, Hard: 0 },
      },
      curatedTemplate: {
        id: 'graphs-deep-dive',
        title: 'Graphs Deep Dive',
        tagline: 'Graph practice.',
        icon: 'Network',
        itemIds: ['two-sum-sorted', 'binary-search'],
        problemCount: 2,
        totalEstimatedMinutes: 30,
        difficulty: { Easy: 0, Medium: 2, Hard: 0 },
      },
    };
  });

const plansAccess = vi.hoisted(() => ({
  open: true,
  locked: false,
  minPlan: 'pro' as const,
  sessionExpired: false,
  prompt: vi.fn(),
}));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', () => ({
  useFeaturePlanAccess: () => plansAccess,
  useFeaturePlanPrompt: () => plansAccess,
}));
vi.mock('./PlanContext', () => ({
  usePlan: () => (planState.fresh ? { ...planApi } : planApi),
}));
vi.mock('./PlansHub', () => ({
  PlansHub: ({
    studyTools,
    plans,
    onOpenProblem,
    onOpenPlan,
    onStartPlan,
    onDeletePlan,
    onArchivePlan,
    onSessionStartRun,
    onUseTemplate,
  }: {
    studyTools?: ReactNode;
    plans: { id: string }[];
    onOpenProblem: (template: typeof curatedTemplate, id: string) => void;
    onOpenPlan: (id: string) => void;
    onStartPlan: (id: string) => void;
    onDeletePlan: (id: string) => void;
    onArchivePlan?: (id: string, archived: boolean) => void;
    onSessionStartRun: (plan: { id: string }) => void;
    onUseTemplate: (template: typeof curatedTemplate, stage?: 'overview') => void;
  }) => (
    <div data-testid="plans-hub">
      {studyTools}
      <span data-testid="plan-ids">{plans.map((plan) => plan.id).join(',')}</span>
      <button tabIndex={0} type="button" onClick={() => onOpenPlan('plan-1')}>
        Open saved session
      </button>
      <button tabIndex={0} type="button" onClick={() => onStartPlan('plan-1')}>
        Start saved session
      </button>
      <button tabIndex={0} type="button" onClick={() => onDeletePlan('plan-1')}>
        Delete saved session
      </button>
      <button tabIndex={0} type="button" onClick={() => onArchivePlan?.('plan-1', true)}>
        Archive saved session
      </button>
      <button tabIndex={0} type="button" onClick={() => onSessionStartRun({ id: 'session-1' })}>
        Build my session
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={() => onOpenProblem(curatedTemplate, 'binary-search')}
      >
        Open company problem
      </button>
      <button tabIndex={0} type="button" onClick={() => onUseTemplate(curatedTemplate)}>
        Use curated set
      </button>
      <button tabIndex={0} type="button" onClick={() => onUseTemplate(freeTemplate, 'overview')}>
        Open free mock
      </button>
    </div>
  ),
}));
vi.mock('./companyLoops/CompanyLoopRouteHost', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./companyLoops/CompanyLoopRouteHost')>()),
  CompanyLoopRouteHost: ({
    route,
    onUseTemplate,
  }: {
    route: { companyId: string };
    onUseTemplate: (template: typeof curatedTemplate) => void;
  }) => (
    <div data-testid="company-loop">
      {route.companyId}
      <button tabIndex={0} type="button" onClick={() => onUseTemplate(curatedTemplate)}>
        Start Coding Plan
      </button>
    </div>
  ),
}));
vi.mock('./PlanStudyTools', () => ({
  PlanStudyTools: ({ loading, plans }: { loading: boolean; plans: { id: string }[] }) => (
    <>
      <div data-testid="study-tools">{String(loading)}</div>
      <span data-testid="study-tool-plans" data-ids={plans.map((plan) => plan.id).join(',')} />
    </>
  ),
}));
vi.mock('./PlanDetailView', () => ({
  PlanDetailView: ({ onBack }: { onBack: () => void }) => (
    <div data-testid="plan-detail">
      <button tabIndex={0} type="button" onClick={onBack}>
        Back
      </button>
    </div>
  ),
}));
vi.mock('./planOpenRequest', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./planOpenRequest')>();
  return { ...actual, subscribePlanOpenRequest: vi.fn(actual.subscribePlanOpenRequest) };
});
// The template lookups and the start-request handshake stay real — they are the
// contract under test; only the catalog-dependent pieces are stubbed.
vi.mock('./data/planTemplatesApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./data/planTemplatesApi')>()),
  resolvableTemplateItemIds: (itemIds: readonly string[]) => [...itemIds],
  usePlanTemplates: () => ({ templates: [freeTemplate, curatedTemplate], loading: false }),
  useFreePracticeTemplate: () => ({ template: freeTemplate, loading: false }),
}));
vi.mock('@/content/catalogLive', () => {
  const catalog = { getItem: (itemId: string) => ({ id: itemId }) };
  return { useCatalog: () => ({ catalog }) };
});
vi.mock('@/shell/ToastProvider', () => ({ useToast: () => toastApi }));
vi.mock('@/store/workspace', () => ({ useWorkspaceNavigation: () => navApi }));
vi.mock('@/hooks', async () => ({
  useGuestMigrationRefresh: (
    await vi.importActual<typeof import('@/hooks/useGuestMigrationRefresh')>(
      '@/hooks/useGuestMigrationRefresh',
    )
  ).useGuestMigrationRefresh,
}));

const planGate = vi.hoisted(() => ({ open: true }));
vi.mock('@/surfaces/learning/learn/premium/FeaturePlanGate', () => ({
  FeaturePlanGate: ({ feature, children }: { feature: string; children: React.ReactNode }) =>
    planGate.open ? <>{children}</> : <div role="alert">{feature} needs a plan</div>,
}));

import { PlansSurface } from './PlansPage';
import { notifyPlansChanged } from './data/plansChanged';
import { requestFreePracticeStart } from './data/planTemplatesApi';
import { requestPlanOpen, subscribePlanOpenRequest } from './planOpenRequest';
import {
  resetPlanProblemAccessForTests,
  usePlanProblemAccessRequest,
} from './planProblemAccessRequest';

function AccessProbe() {
  const request = usePlanProblemAccessRequest();
  return request ? (
    <output data-testid="access-request">{`${request.itemId}:${request.reason}`}</output>
  ) : null;
}

async function renderSurface() {
  render(
    <RuntimeProvider runtime={testRuntime}>
      <PlansSurface />
      <AccessProbe />
    </RuntimeProvider>,
  );
  // Flush the initial summaries fetch so state updates settle inside act.
  await act(async () => {});
}

describe('PlansSurface', () => {
  beforeEach(() => {
    testRuntime = createTestRuntime();
    plansAccess.open = true;
    plansAccess.locked = false;
    plansAccess.prompt.mockReset();
    planGate.open = true;
    window.history.replaceState(null, '', '/learn/plans');
    mockAuth.present = true;
    mockAuth.configured = true;
    mockAuth.loading = false;
    mockAuth.authUnavailable = false;
    mockAuth.isAnonymous = true;
    mockAuth.userId = null;
    mockAuth.identityEpoch = 0;
    billing.current = null;
    planApi.repo.kind = 'guest';
    summaries.mockClear();
    summaries.mockResolvedValue([]);
    planApi.repo.create.mockReset();
    planApi.repo.get.mockReset();
    planApi.repo.get.mockResolvedValue(null);
    planApi.repo.delete.mockReset();
    planApi.repo.refreshFreePractice.mockReset();
    planApi.repo.setArchived.mockReset();
    planApi.loadPlan.mockReset();
    planApi.loadPlan.mockResolvedValue(null);
    planApi.closePlan.mockClear();
    planApi.resumeRun.mockClear();
    planApi.stopRun.mockClear();
    planApi.activePlan = null;
    planApi.saving = false;
    planState.fresh = false;
    vi.mocked(subscribePlanOpenRequest).mockClear();
    navApi.enterWorkspace.mockReset();
    navApi.openProblem.mockReset();
    toastApi.push.mockReset();
    itemVerdicts.clear();
    resetPlanProblemAccessForTests(testRuntime);
  });

  // Free Practice and Junior company playbooks stay open even when `plans` is
  // Pro-only; curated sets, company problem sets, custom sessions, and saved
  // plans prompt Pro instead of opening or creating.
  it('keeps the hub open for Free Practice while gating curated and saved plans when plans is locked', async () => {
    plansAccess.open = false;
    plansAccess.locked = true;
    planApi.loadPlan.mockResolvedValue({
      id: 'plan-1',
      title: 'Saved Curated',
      sourceTemplateId: 'graphs-deep-dive',
      items: [{ itemId: 'two-sum-sorted' }],
    });
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Use curated set' }));
    expect(plansAccess.prompt).toHaveBeenCalledTimes(1);
    expect(planApi.repo.create).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Open company problem' }));
    expect(plansAccess.prompt).toHaveBeenCalledTimes(2);
    expect(navApi.openProblem).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Build my session' }));
    expect(plansAccess.prompt).toHaveBeenCalledTimes(3);

    fireEvent.click(screen.getByRole('button', { name: 'Start saved session' }));
    await waitFor(() => expect(plansAccess.prompt).toHaveBeenCalledTimes(4));
    expect(navApi.openProblem).not.toHaveBeenCalled();
  });

  it('prompts from an open Junior playbook without leaving it when plans is locked', async () => {
    plansAccess.open = false;
    plansAccess.locked = true;
    window.history.replaceState(null, '', '/learn/plans?company=google');
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Start Coding Plan' }));

    expect(plansAccess.prompt).toHaveBeenCalledTimes(1);
    expect(planApi.repo.create).not.toHaveBeenCalled();
    expect(screen.getByTestId('company-loop').textContent).toContain('google');
    expect(window.location.search).toContain('company=google');
  });

  it('closes the active plan when the hub deletes it', async () => {
    // The provider restores the stored active plan while the hub shows; a row
    // delete of that plan must not leave the tray running a deleted plan.
    planApi.activePlan = { id: 'plan-1', title: 'Saved', itemIds: [] };
    planApi.repo.delete.mockResolvedValueOnce(true);
    await renderSurface();
    planApi.closePlan.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved session' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    });
    expect(planApi.repo.delete).toHaveBeenCalledWith('plan-1');
    expect(planApi.closePlan).toHaveBeenCalledOnce();
  });

  it('keeps an active practice run when visiting the hub', async () => {
    planApi.activePlan = { id: 'plan-1', title: 'Active run', items: [] };
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
    expect(planApi.closePlan).not.toHaveBeenCalled();
  });

  it('leaves another active plan alone when the hub deletes a different one', async () => {
    planApi.activePlan = { id: 'plan-2', title: 'Other', itemIds: [] };
    planApi.repo.delete.mockResolvedValueOnce(true);
    await renderSurface();
    planApi.closePlan.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved session' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    });
    expect(planApi.closePlan).not.toHaveBeenCalled();
  });

  it('hides the previous account’s sessions while the next account loads', async () => {
    mockAuth.isAnonymous = false;
    mockAuth.userId = 'viewer-a';
    planApi.repo.kind = 'cloud';
    let resolveNext!: (plans: unknown[]) => void;
    summaries.mockResolvedValueOnce([{ id: 'plan-a' }]).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNext = resolve;
        }),
    );
    const surface = render(<PlansSurface />);
    await screen.findByText('plan-a');

    mockAuth.userId = 'viewer-b';
    surface.rerender(<PlansSurface />);
    expect(screen.getByTestId('plan-ids').textContent).toBe('');
    expect(screen.getByTestId('study-tools').textContent).toBe('true');

    await act(async () => resolveNext([{ id: 'plan-b' }]));
    expect(screen.getByTestId('plan-ids').textContent).toBe('plan-b');
  });

  it('opens a saved session over its originating shelf and restores keyboard focus', async () => {
    planApi.activePlan = { id: 'plan-1', title: 'Evening drill', items: [] };
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [] });
    render(<PlansSurface />);
    const opener = screen.getByRole('button', { name: 'Open saved session' });
    opener.focus();
    fireEvent.click(opener);
    const sheet = await screen.findByRole('dialog', { name: 'Saved practice session' });
    await screen.findByTestId('plan-detail');
    expect(sheet.contains(screen.getByTestId('plan-detail'))).toBe(true);
    expect(screen.getByTestId('plans-hub').contains(opener)).toBe(true);
    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(opener);
  });

  it('drops a delete confirmation when the account changes', async () => {
    mockAuth.isAnonymous = false;
    mockAuth.userId = 'viewer-a';
    planApi.repo.kind = 'cloud';
    const surface = render(<PlansSurface />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved session' }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    mockAuth.userId = 'viewer-b';
    surface.rerender(<PlansSurface />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('hides another account’s open session as soon as identity changes', async () => {
    mockAuth.isAnonymous = false;
    mockAuth.userId = 'viewer-a';
    planApi.repo.kind = 'cloud';
    planApi.activePlan = { id: 'plan-1', title: 'Previous session', items: [] };
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    const surface = render(<PlansSurface />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Open saved session' }));
    await screen.findByTestId('plan-detail');

    mockAuth.userId = 'viewer-b';
    surface.rerender(<PlansSurface />);
    expect(screen.queryByTestId('plan-detail')).toBeNull();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
  });

  it('does not start a session after its owner changes during the load', async () => {
    mockAuth.isAnonymous = false;
    mockAuth.userId = 'viewer-a';
    planApi.repo.kind = 'cloud';
    let finishLoad!: (plan: unknown) => void;
    planApi.loadPlan.mockReturnValue(
      new Promise((resolve) => {
        finishLoad = resolve;
      }),
    );
    const surface = render(<PlansSurface />);
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Start saved session' }));

    mockAuth.userId = 'viewer-b';
    mockAuth.identityEpoch += 1;
    surface.rerender(<PlansSurface />);
    await act(async () => {
      finishLoad({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    });

    expect(planApi.resumeRun).not.toHaveBeenCalled();
    expect(navApi.openProblem).not.toHaveBeenCalled();
  });

  it('ignores the old account’s deletion result after the next account loads', async () => {
    mockAuth.isAnonymous = false;
    mockAuth.userId = 'viewer-a';
    planApi.repo.kind = 'cloud';
    summaries.mockResolvedValueOnce([{ id: 'plan-a' }]).mockResolvedValueOnce([{ id: 'plan-b' }]);
    let resolveDelete!: (deleted: boolean) => void;
    planApi.repo.delete.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    const surface = render(<PlansSurface />);
    await screen.findByText('plan-a');
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved session' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    mockAuth.userId = 'viewer-b';
    surface.rerender(<PlansSurface />);
    await screen.findByText('plan-b');
    planApi.closePlan.mockClear();
    await act(async () => resolveDelete(true));

    expect(screen.getByTestId('plan-ids').textContent).toBe('plan-b');
    expect(planApi.closePlan).not.toHaveBeenCalled();
  });

  it('keeps a newly opened session when an earlier deletion finishes', async () => {
    let resolveDelete!: (deleted: boolean) => void;
    planApi.repo.delete.mockImplementationOnce(
      () =>
        new Promise<boolean>((resolve) => {
          resolveDelete = resolve;
        }),
    );
    planApi.loadPlan.mockImplementation(async (id: string) => {
      planApi.activePlan = { id, title: 'Opened', items: [] };
      return { id, items: [{ itemId: 'two-sum-sorted' }] };
    });
    await renderSurface();
    fireEvent.click(screen.getByRole('button', { name: 'Delete saved session' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    act(() => requestPlanOpen('plan-2'));
    await screen.findByTestId('plan-detail');
    expect(window.location.hash).toBe('#plan/plan-2');
    planApi.closePlan.mockClear();

    await act(async () => resolveDelete(true));
    expect(planApi.closePlan).not.toHaveBeenCalled();
    expect(screen.getByTestId('plan-detail')).toBeTruthy();
    expect(window.location.hash).toBe('#plan/plan-2');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('opens the Practice hub for a configured guest — no sign-in wall', async () => {
    await renderSurface();
    expect(document.title).toBe('Practice · LinearBits');
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
    expect(screen.queryByText('Sign in free to build your interview plan.')).toBeNull();
  });

  it('renders the normal surface for a signed-in account', async () => {
    mockAuth.isAnonymous = false;
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
  });

  it('keeps the full guest surface when rendered provider-less', async () => {
    mockAuth.present = false;
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
  });

  it('keeps the full guest surface when auth is unconfigured (dev/offline)', async () => {
    mockAuth.configured = false;
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
  });

  it('paints the hub while auth is loading so the shell is not gated on /api/auth/me', async () => {
    mockAuth.loading = true;
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(summaries).not.toHaveBeenCalled();
  });

  it('degrades to the guest surface when the auth API is unavailable — never an endless spinner', async () => {
    mockAuth.authUnavailable = true;
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('opens plan detail from the URL hash on load', async () => {
    window.history.replaceState(null, '', '/learn/plans#plan/plan-1');
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    await renderSurface();
    await screen.findByTestId('plan-detail');
    expect(planApi.loadPlan).toHaveBeenCalledWith('plan-1');
  });

  it('keeps a cold saved-plan link while auth settles and then opens it in the account repository', async () => {
    window.history.replaceState(null, '', '/learn/plans#plan/plan-1');
    mockAuth.loading = true;
    const view = render(<PlansSurface />);
    await act(async () => {});
    expect(planApi.loadPlan).not.toHaveBeenCalled();
    expect(location.hash).toBe('#plan/plan-1');

    mockAuth.loading = false;
    mockAuth.userId = 'viewer';
    mockAuth.isAnonymous = false;
    planApi.repo.kind = 'cloud';
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [] });
    view.rerender(<PlansSurface />);
    await screen.findByTestId('plan-detail');
    expect(planApi.loadPlan).toHaveBeenCalledExactlyOnceWith('plan-1');
  });

  it('waits for signed-in storage permissions before reading the saved plan', async () => {
    window.history.replaceState(null, '', '/learn/plans#plan/plan-1');
    mockAuth.userId = 'viewer';
    mockAuth.isAnonymous = false;
    billing.current = { me: null, meError: false, meHidden: false };
    planApi.repo.kind = 'temporary';
    let readyRepo = '';
    function Provider({ repo }: { repo: string }) {
      useEffect(() => {
        readyRepo = repo;
      }, [repo]);
      return <PlansSurface />;
    }
    const view = render(<Provider repo="temporary" />);
    expect(planApi.loadPlan).not.toHaveBeenCalled();
    expect(summaries).not.toHaveBeenCalled();

    billing.current.me = {};
    planApi.repo.kind = 'cloud';
    planApi.loadPlan.mockImplementation(async () =>
      readyRepo === 'cloud' ? { id: 'plan-1', items: [] } : null,
    );
    view.rerender(<Provider repo="cloud" />);
    await screen.findByTestId('plan-detail');
    expect(planApi.loadPlan).toHaveBeenCalledExactlyOnceWith('plan-1');
  });

  it('preserves the requested plan link when a read fails and retries it', async () => {
    window.history.replaceState(null, '', '/learn/plans#plan/plan-1');
    planApi.loadPlan.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'plan-1', items: [] });
    await renderSurface();
    expect(location.hash).toBe('#plan/plan-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Retry opening plan' }));
    await screen.findByTestId('plan-detail');
    expect(planApi.loadPlan.mock.calls).toEqual([['plan-1'], ['plan-1']]);
  });

  it('hides the old plan detail while a different requested plan is loading', async () => {
    window.history.replaceState(null, '', '/learn/plans#plan/plan-1');
    planApi.activePlan = { id: 'plan-1', title: 'First', items: [] };
    let finishRequest!: (plan: unknown) => void;
    planApi.loadPlan.mockResolvedValueOnce(planApi.activePlan).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRequest = resolve;
        }),
    );
    const view = render(<PlansSurface />);
    await screen.findByTestId('plan-detail');
    act(() => {
      window.history.pushState(null, '', '/learn/plans#plan/plan-2');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(screen.queryByTestId('plan-detail')).toBeNull();
    expect(screen.getByText('Opening practice set…')).toBeTruthy();
    await act(async () => {
      const next = { id: 'plan-2', items: [] };
      planApi.activePlan = next;
      finishRequest(next);
      view.rerender(<PlansSurface />);
    });
    await screen.findByTestId('plan-detail');
  });

  it('stays on the hub for an unknown plans hash', async () => {
    window.history.replaceState(null, '', '/learn/plans#p/not-a-plan');
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
    expect(planApi.loadPlan).not.toHaveBeenCalled();
  });

  it('opens plan detail when the hash changes without a reload', async () => {
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    await renderSurface();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
    act(() => {
      window.history.replaceState(null, '', '/learn/plans#plan/plan-1');
      window.dispatchEvent(new Event('hashchange'));
    });
    await screen.findByTestId('plan-detail');
    expect(planApi.loadPlan).toHaveBeenCalledWith('plan-1');
  });

  it('loads a saved session once when its card updates the URL', async () => {
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Open saved session' }));

    await screen.findByTestId('plan-detail');
    expect(window.location.hash).toBe('#plan/plan-1');
    expect(planApi.loadPlan).toHaveBeenCalledTimes(1);
  });

  it('returns to the hub when the tray closes the plan shown in detail', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Graphs',
        itemCount: 1,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.activePlan = { id: 'plan-1', title: 'Graphs', items: [] };
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    const view = render(<PlansSurface />);
    await act(async () => {});
    act(() => {
      requestPlanOpen('plan-1');
    });
    await screen.findByTestId('plan-detail');
    const fetchesBefore = summaries.mock.calls.length;

    planApi.activePlan = null;
    view.rerender(<PlansSurface />);

    await screen.findByTestId('plans-hub');
    expect(screen.queryByTestId('plan-detail')).toBeNull();
    expect(window.location.hash).toBe('');
    await waitFor(() => expect(summaries.mock.calls.length).toBe(fetchesBefore + 1));
  });

  it('opens a company problem with the collection pager and without creating a session', async () => {
    await renderSurface();
    fireEvent.click(screen.getByRole('button', { name: 'Open company problem' }));
    expect(navApi.openProblem).toHaveBeenCalledWith('binary-search', { stage: 'overview' });
    expect(readGalleryPagerSession()).toMatchObject({
      source: 'practice',
      itemIds: curatedTemplate.itemIds,
      filterDescription: curatedTemplate.title,
    });
    expect(planApi.repo.create).not.toHaveBeenCalled();
    expect(planApi.resumeRun).not.toHaveBeenCalled();
  });

  it('uses the access dialog for locked company problems', async () => {
    itemVerdicts.set('binary-search', { locked: true, reason: 'plan' });
    await renderSurface();
    fireEvent.click(screen.getByRole('button', { name: 'Open company problem' }));
    expect(screen.getByTestId('access-request').textContent).toBe('binary-search:plan');
    expect(navApi.openProblem).not.toHaveBeenCalled();
    expect(planApi.repo.create).not.toHaveBeenCalled();
  });

  it('opens a built session on the problem body, not the run stage', async () => {
    planApi.loadPlan.mockResolvedValue({
      id: 'session-1',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Build my session' }));

    await waitFor(() =>
      expect(navApi.openProblem).toHaveBeenCalledWith('two-sum-sorted', { stage: 'overview' }),
    );
  });

  it('opens the free practice detail for a mock without launching a run', async () => {
    plansAccess.locked = true;
    planApi.repo.create.mockResolvedValue({ id: 'mock-plan' });
    planApi.loadPlan.mockResolvedValue({ id: 'mock-plan', sourceTemplateId: 'free-practice' });
    await renderSurface();
    fireEvent.click(screen.getByRole('button', { name: 'Open free mock' }));
    await waitFor(() => expect(location.hash).toBe('#plan/mock-plan'));
    expect(planApi.loadPlan).toHaveBeenCalledWith('mock-plan');
    expect(planApi.resumeRun).not.toHaveBeenCalled();
    expect(navApi.openProblem).not.toHaveBeenCalled();
  });

  it('resumes the existing free practice plan instead of minting a second copy', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Free Practice Plan',
        sourceTemplateId: 'free-practice',
        itemCount: 2,
        completedCount: 1,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue({
      id: 'plan-1',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    await renderSurface();

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    await waitFor(() =>
      expect(navApi.openProblem).toHaveBeenCalledWith('two-sum-sorted', { stage: 'run' }),
    );
    expect(planApi.repo.create).not.toHaveBeenCalled();
  });

  it('opens an unfinished curated set instead of creating a duplicate', async () => {
    summaries.mockResolvedValue([
      {
        id: 'graphs-existing',
        title: 'My renamed graphs set',
        sourceTemplateId: 'graphs-deep-dive',
        itemCount: 2,
        completedCount: 1,
        updatedAt: '2026-10-26T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue({
      id: 'graphs-existing',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Use curated set' }));

    await waitFor(() => expect(planApi.loadPlan).toHaveBeenCalledWith('graphs-existing'));
    expect(planApi.repo.create).not.toHaveBeenCalled();
  });

  it('allows a fresh curated set after the earlier copy is complete', async () => {
    summaries.mockResolvedValue([
      {
        id: 'graphs-complete',
        title: 'Graphs Deep Dive',
        sourceTemplateId: 'graphs-deep-dive',
        itemCount: 2,
        completedCount: 2,
        updatedAt: '2026-10-26T00:00:00Z',
      },
    ]);
    planApi.repo.create.mockResolvedValue({ id: 'graphs-new' });
    planApi.loadPlan.mockResolvedValue({
      id: 'graphs-new',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Use curated set' }));

    await waitFor(() =>
      expect(planApi.repo.create).toHaveBeenCalledWith(
        'Graphs Deep Dive',
        ['two-sum-sorted', 'binary-search'],
        { origin: 'template', sourceTemplateId: 'graphs-deep-dive' },
      ),
    );
  });

  it('restores missing published problems before starting an older free plan', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Free Practice Plan',
        sourceTemplateId: 'free-practice',
        itemCount: 1,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.repo.get.mockResolvedValue({
      id: 'plan-1',
      items: [{ itemId: 'two-sum-sorted' }],
    });
    planApi.repo.refreshFreePractice.mockResolvedValue({
      id: 'plan-1',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    planApi.loadPlan.mockResolvedValue({
      id: 'plan-1',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    await renderSurface();

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    expect(planApi.repo.refreshFreePractice).toHaveBeenCalledWith('plan-1', [
      'two-sum-sorted',
      'binary-search',
    ]);
    expect(navApi.openProblem).toHaveBeenCalledWith('two-sum-sorted', { stage: 'run' });
    expect(planApi.repo.create).not.toHaveBeenCalled();
  });

  it('keeps a locked resume on Plans and opens the access dialog request', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Free Practice Plan',
        sourceTemplateId: 'free-practice',
        itemCount: 1,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue({
      id: 'plan-1',
      items: [{ itemId: 'two-sum-sorted' }],
    });
    itemVerdicts.set('two-sum-sorted', { locked: true, reason: 'sign-in' });
    await renderSurface();

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    await waitFor(() =>
      expect(screen.getByTestId('access-request').textContent).toBe('two-sum-sorted:sign-in'),
    );
    expect(planApi.resumeRun).not.toHaveBeenCalled();
    expect(navApi.openProblem).not.toHaveBeenCalled();
  });

  it('starts an available later problem when the saved first problem is locked', async () => {
    const loaded = {
      id: 'plan-1',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    };
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Free Practice Plan',
        sourceTemplateId: 'free-practice',
        itemCount: 2,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue(loaded);
    planApi.resumeRun.mockReturnValueOnce(1);
    itemVerdicts.set('two-sum-sorted', { locked: true, reason: 'plan' });
    await renderSurface();

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    expect(planApi.resumeRun).toHaveBeenCalledWith(loaded, expect.any(Function));
    expect(navApi.openProblem).toHaveBeenCalledWith('binary-search', { stage: 'run' });
    expect(screen.queryByTestId('access-request')).toBeNull();
  });

  it('resumes an open problem despite a historical plan lock', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Hard Interview Gauntlet',
        sourceTemplateId: 'free-practice',
        itemCount: 1,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue({
      id: 'plan-1',
      items: [{ itemId: 'n-queens', locked: true }],
    });
    await renderSurface();

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    await waitFor(() =>
      expect(navApi.openProblem).toHaveBeenCalledWith('n-queens', { stage: 'run' }),
    );
    expect(planApi.stopRun).not.toHaveBeenCalled();
    expect(screen.queryByTestId('access-request')).toBeNull();
  });

  it('creates the free practice plan when the learner has none yet', async () => {
    planApi.repo.create.mockResolvedValue({ id: 'plan-new' });
    planApi.loadPlan.mockResolvedValue({ id: 'plan-new', items: [{ itemId: 'two-sum-sorted' }] });
    await renderSurface();

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    await waitFor(() =>
      expect(planApi.repo.create).toHaveBeenCalledWith(
        'Free Practice Plan',
        ['two-sum-sorted', 'binary-search'],
        { origin: 'template', sourceTemplateId: 'free-practice' },
      ),
    );
    expect(planApi.repo.create).toHaveBeenCalledTimes(1);
    expect(navApi.openProblem).toHaveBeenCalledWith('two-sum-sorted', { stage: 'run' });
  });

  it('checks the repo, not the loaded list, before creating — the request lands before the fetch', async () => {
    // The dashboard's request is consumed on mount, while the hub's own
    // summaries fetch is still in flight. A duplicate check against the empty
    // initial state would create the second copy this path exists to prevent.
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Free Practice Plan',
        sourceTemplateId: 'free-practice',
        itemCount: 2,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    requestFreePracticeStart(testRuntime);

    await renderSurface();

    await waitFor(() =>
      expect(navApi.openProblem).toHaveBeenCalledWith('two-sum-sorted', { stage: 'run' }),
    );
    expect(planApi.repo.create).not.toHaveBeenCalled();
  });

  it('stays on the hub and refreshes when a started plan no longer exists', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Free Practice Plan',
        sourceTemplateId: 'free-practice',
        itemCount: 2,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    // The plan was deleted on another device: loadPlan resolves null.
    planApi.loadPlan.mockResolvedValue(null);
    await renderSurface();
    const fetchesBefore = summaries.mock.calls.length;

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    await waitFor(() => expect(summaries.mock.calls.length).toBeGreaterThan(fetchesBefore));
    expect(navApi.enterWorkspace).not.toHaveBeenCalled();
    expect(navApi.openProblem).not.toHaveBeenCalled();
    expect(screen.getByTestId('plans-hub')).toBeTruthy();
  });

  it('arms the open-request subscription once per mount, whatever the plan api republishes', async () => {
    planState.fresh = true;
    const view = render(<PlansSurface />);
    await act(async () => {});

    planApi.saving = true;
    view.rerender(<PlansSurface />);
    planApi.activePlan = { id: 'plan-1', items: [] };
    planApi.saving = false;
    view.rerender(<PlansSurface />);

    expect(subscribePlanOpenRequest).toHaveBeenCalledTimes(1);
  });

  it('refreshes summaries once on the way back from detail, not per completion save', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Graphs',
        itemCount: 2,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    await renderSurface();
    act(() => {
      requestPlanOpen('plan-1');
    });
    await screen.findByTestId('plan-detail');
    expect(window.location.hash).toBe('#plan/plan-1');
    const fetchesBefore = summaries.mock.calls.length;

    // Three completion saves land while the list is off screen.
    act(() => {
      notifyPlansChanged();
      notifyPlansChanged();
      notifyPlansChanged();
    });
    expect(summaries.mock.calls.length).toBe(fetchesBefore);

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByTestId('plans-hub');
    expect(window.location.hash).toBe('');
    await waitFor(() => expect(summaries.mock.calls.length).toBe(fetchesBefore + 1));
    await act(async () => {});
    expect(summaries.mock.calls.length).toBe(fetchesBefore + 1);
  });

  it('refreshes summaries on the way back from detail when nothing changed in this tab', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Graphs',
        itemCount: 2,
        completedCount: 0,
        updatedAt: '2026-08-13T00:00:00Z',
      },
    ]);
    planApi.loadPlan.mockResolvedValue({ id: 'plan-1', items: [{ itemId: 'two-sum-sorted' }] });
    await renderSurface();
    act(() => {
      requestPlanOpen('plan-1');
    });
    await screen.findByTestId('plan-detail');
    const fetchesBefore = summaries.mock.calls.length;

    // Another tab or device changed the list; that raises no notification here.
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await screen.findByTestId('plans-hub');
    await waitFor(() => expect(summaries.mock.calls.length).toBe(fetchesBefore + 1));
    await act(async () => {});
    expect(summaries.mock.calls.length).toBe(fetchesBefore + 1);
  });

  it('holds the study tools only for the first summaries load, not for refreshes', async () => {
    let resolveRefresh!: (value: unknown[]) => void;
    summaries.mockResolvedValueOnce([]).mockImplementationOnce(
      () =>
        new Promise<unknown[]>((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    render(<PlansSurface />);
    expect(screen.getByTestId('study-tools').textContent).toBe('true');
    await act(async () => {});
    expect(screen.getByTestId('study-tools').textContent).toBe('false');

    // A mutation elsewhere (a save, a session create) refetches the list; the
    // tools keep their plan mounted instead of showing a loader and refetching.
    act(() => {
      notifyPlansChanged();
    });
    expect(summaries).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('study-tools').textContent).toBe('false');
    await act(async () => {
      resolveRefresh([]);
    });
    expect(screen.getByTestId('study-tools').textContent).toBe('false');
  });

  it('refreshes summaries after guest data migrates', async () => {
    await renderSurface();
    await waitFor(() => expect(summaries).toHaveBeenCalledTimes(1));
    act(() => {
      window.dispatchEvent(new Event(GUEST_DATA_MIGRATED_EVENT));
    });
    await waitFor(() => expect(summaries).toHaveBeenCalledTimes(2));
  });

  it('archives a session through the repo, never deleting it, and offers an undo', async () => {
    summaries.mockResolvedValue([
      { id: 'plan-1', title: 'Graphs', itemCount: 2, completedCount: 0, updatedAt: 't' },
    ]);
    planApi.repo.setArchived.mockResolvedValue(true);
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Archive saved session' }));

    await waitFor(() => expect(planApi.repo.setArchived).toHaveBeenCalledWith('plan-1', true));
    expect(planApi.repo.delete).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(toastApi.push).toHaveBeenCalledWith(
        expect.stringMatching(/archived/i),
        'good',
        expect.objectContaining({ label: 'Undo' }),
      ),
    );
    // The hub keeps the row (now archived) so it can list it under Archived;
    // the study tools picker no longer offers it.
    expect(screen.getByTestId('plan-ids').textContent).toBe('plan-1');
    expect(screen.getByTestId('study-tool-plans').getAttribute('data-ids')).toBe('');

    const undo = toastApi.push.mock.calls.at(-1)?.[2] as { onClick: () => void };
    await act(async () => undo.onClick());
    expect(planApi.repo.setArchived).toHaveBeenLastCalledWith('plan-1', false);
  });

  it('reports a failed archive instead of hiding the session', async () => {
    summaries.mockResolvedValue([
      { id: 'plan-1', title: 'Graphs', itemCount: 2, completedCount: 0, updatedAt: 't' },
    ]);
    planApi.repo.setArchived.mockRejectedValue(new Error('offline'));
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Archive saved session' }));

    await waitFor(() =>
      expect(toastApi.push).toHaveBeenCalledWith("Couldn't archive the session. Try again.", 'bad'),
    );
    expect(screen.getByTestId('study-tool-plans').getAttribute('data-ids')).toBe('plan-1');
  });

  it('brings an archived free practice plan back instead of minting a second copy', async () => {
    summaries.mockResolvedValue([
      {
        id: 'plan-1',
        title: 'Free Practice Plan',
        sourceTemplateId: 'free-practice',
        itemCount: 2,
        completedCount: 1,
        updatedAt: '2026-08-13T00:00:00Z',
        archivedAt: '2026-11-01T00:00:00Z',
      },
    ]);
    planApi.repo.setArchived.mockResolvedValue(true);
    planApi.loadPlan.mockResolvedValue({
      id: 'plan-1',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    await renderSurface();

    await act(async () => {
      requestFreePracticeStart(testRuntime);
    });

    await waitFor(() =>
      expect(navApi.openProblem).toHaveBeenCalledWith('two-sum-sorted', { stage: 'run' }),
    );
    expect(planApi.repo.setArchived).toHaveBeenCalledWith('plan-1', false);
    expect(planApi.repo.create).not.toHaveBeenCalled();
  });

  it('starts a fresh curated set rather than reopening an archived copy', async () => {
    summaries.mockResolvedValue([
      {
        id: 'graphs-archived',
        title: 'Graphs Deep Dive',
        sourceTemplateId: 'graphs-deep-dive',
        itemCount: 2,
        completedCount: 1,
        updatedAt: '2026-10-26T00:00:00Z',
        archivedAt: '2026-11-01T00:00:00Z',
      },
    ]);
    planApi.repo.create.mockResolvedValue({ id: 'graphs-new' });
    planApi.loadPlan.mockResolvedValue({
      id: 'graphs-new',
      items: [{ itemId: 'two-sum-sorted' }, { itemId: 'binary-search' }],
    });
    await renderSurface();

    fireEvent.click(screen.getByRole('button', { name: 'Use curated set' }));

    await waitFor(() => expect(planApi.repo.create).toHaveBeenCalled());
    expect(planApi.repo.setArchived).not.toHaveBeenCalled();
  });
});
