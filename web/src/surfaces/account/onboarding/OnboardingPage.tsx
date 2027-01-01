import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BriefcaseIcon,
  Building2Icon,
  GraduationCapIcon,
  LayersIcon,
  Loader2Icon,
  MailOpenIcon,
  PlayIcon,
  ServerCogIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { ADMIN_MODULE_CATALOG } from '@linearbits/shared/adminModuleCatalog';
import {
  hasStaffEntitlements,
  isPlatformOwner,
  profileCanAccessModule,
  resolveAdminRole,
} from '@linearbits/shared/permissions';
import { canOpenAdminConsole } from '@/lib/adminAccess';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useAuthOptional } from '@/platform/session/authContext';
import { platformFetchResult } from '@/platform/api/platformClient';
import { mergeUserSettingsResult } from '@/platform/api/userSettingsApi';
import { useWorkspaceNavigation } from '@/store/workspace';
import { saveLearnProfile, useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { learningProfileWithEdit } from '@/domain/learn/learnProfile';
import { BrandLogo } from '@/shell/BrandLogo';
import { FREE_ROOM_HREF, requestWelcomeDock } from './freeRoom';

type GoalChoice = 'student' | 'interview';
type TimelineChoice = '2w' | '1m' | '3m';
type ProductFocus = 'learn' | 'jobs' | 'erp' | 'suite';

interface PendingWorkspaceInvitation {
  readonly invitationId: string;
  readonly tenantId: string;
  readonly tenantName: string;
  readonly companyId: string;
  readonly companyName: string;
  readonly role: string;
  readonly invitedBy?: string;
}

function futureIsoDate(daysAhead: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function humanizeRole(role: string): string {
  return role
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part[0]!.toUpperCase() + part.slice(1))
    .join(' ');
}

function modulesForFocus(focus: ProductFocus): string[] {
  if (focus === 'erp') return ['erp', 'learn'];
  if (focus === 'jobs') return ['jobs', 'learn'];
  if (focus === 'suite') return ['learn', 'jobs', 'erp', 'games'];
  return ['learn', 'games'];
}

/**
 * `/start` — role-aware unified onboarding:
 * - Platform Owner / Platform Staff see a zero-paywall operational launchpad
 *   reflecting their granted Admin Console modules, ERP Platform workspace, Learn, and Jobs.
 * - Invited workspace members see pending ERP workspace invitations first with 1-click accept.
 * - Self-signup users and guests choose their starting product focus (Learn, Business ERP,
 *   Jobs, or Full Suite) and goal, persisting `onboarding` + `modulePrefs` for signed-in users.
 */
export function OnboardingPage() {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const profile = auth?.profile ?? null;
  const isSignedInMember = Boolean(profile && !auth?.isAnonymous);
  const isStaff = Boolean(isSignedInMember && hasStaffEntitlements(profile));
  const isOwner = Boolean(isSignedInMember && isPlatformOwner(profile));
  const canOpenAdmin = Boolean(isSignedInMember && canOpenAdminConsole(profile));
  const canOpenErpPlatform = Boolean(
    isOwner || (isSignedInMember && profileCanAccessModule(profile, 'erp-platform', 'view')),
  );

  const { navigateToAppUrl, enterCourseMap, enterPlans } = useWorkspaceNavigation();
  const deviceProfile = useDeviceLearnProfile();
  const [focus, setFocus] = useState<ProductFocus>('learn');
  const [goal, setGoal] = useState<GoalChoice>('interview');
  const [timeline, setTimeline] = useState<TimelineChoice>('1m');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const hasSpecificTarget =
    typeof window !== 'undefined' && (Boolean(window.location.hash) || params.has('pattern'));
  const recall = params.get('pattern') === 'two-sum' ? params.get('recallResult') : null;

  useEffect(() => {
    if (!hasSpecificTarget) return;
    requestWelcomeDock(runtime, recall === 'correct' || recall === 'wrong' ? recall : 'direct');
    navigateToAppUrl(FREE_ROOM_HREF, { replace: true });
  }, [hasSpecificTarget, navigateToAppUrl, recall, runtime]);

  const invitationsQuery = useQuery<readonly PendingWorkspaceInvitation[]>(
    {
      queryKey: ['onboarding', 'erp-invitations', profile?.id ?? null, auth?.identityEpoch ?? 0],
      enabled:
        !hasSpecificTarget && isSignedInMember && !isStaff && Boolean(profile?.email_verified_at),
      staleTime: 0,
      queryFn: async () => {
        const res = await platformFetchResult<{ invitations?: PendingWorkspaceInvitation[] }>(
          '/api/erp/workspaces',
          { cache: 'no-store' },
        );
        if (!res.ok || !Array.isArray(res.data?.invitations)) return [];
        return res.data.invitations;
      },
    },
    runtime.queryClient,
  );
  const invitations = invitationsQuery.data ?? [];

  if (hasSpecificTarget) return null;

  const persistOnboardingPrefs = (chosenFocus: ProductFocus) => {
    if (!isSignedInMember) return;
    const enabled = modulesForFocus(chosenFocus);
    void mergeUserSettingsResult(
      {
        onboarding: {
          focus: chosenFocus,
          learnGoal: goal,
          timeline,
          completedAt: new Date().toISOString(),
        },
        modulePrefs: {
          primary: chosenFocus,
          enabled,
        },
      },
      () => true,
      undefined,
      runtime,
    );
  };

  const acceptInvite = async (inv: PendingWorkspaceInvitation) => {
    if (acceptingId) return;
    setAcceptingId(inv.invitationId);
    setInviteError(null);
    const res = await platformFetchResult<{ tenantId?: string; companyId?: string }>(
      '/api/erp/invitations/accept',
      {
        method: 'POST',
        body: JSON.stringify({ invitationId: inv.invitationId }),
      },
    );
    if (!res.ok || !res.data?.tenantId) {
      setInviteError(
        (!res.ok ? res.error : undefined) ?? 'Could not accept this invitation right now.',
      );
      setAcceptingId(null);
      return;
    }
    persistOnboardingPrefs('erp');
    const query = res.data.companyId
      ? `?tenant=${encodeURIComponent(res.data.tenantId)}&company=${encodeURIComponent(res.data.companyId)}`
      : `?tenant=${encodeURIComponent(res.data.tenantId)}`;
    navigateToAppUrl(`/erp${query}`, { replace: true });
  };

  if (isStaff && profile) {
    const grantedModules = ADMIN_MODULE_CATALOG.filter((mod) =>
      profileCanAccessModule(profile, mod.id, 'view'),
    );
    const resolvedRole = resolveAdminRole(profile) ?? profile.admin_role ?? 'admin';
    const staffBadge = isOwner
      ? 'Platform Owner · Full access'
      : `Platform Staff (${humanizeRole(resolvedRole)})`;
    return (
      <section
        aria-labelledby="onboarding-staff-title"
        className="page-status-scroll flex min-h-full w-full items-center justify-center bg-studio px-4 py-10 text-ink"
      >
        <div className="w-full max-w-2xl rounded-lg border border-edge bg-panel p-6 sm:p-8">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-bg px-2.5 py-1 text-xs font-medium text-ink2">
            <ShieldCheckIcon className="size-3.5 text-accent" aria-hidden="true" />
            <span>{staffBadge}</span>
          </div>
          <h1
            id="onboarding-staff-title"
            className="mt-3 text-balance text-2xl font-semibold tracking-tight text-ink"
          >
            {profile.display_name
              ? `Welcome back, ${profile.display_name}`
              : 'Platform workspace ready'}
          </h1>
          <p className="mt-1.5 text-sm text-ink2">
            All platform apps matching your role are unlocked with no subscription or plan signup
            required.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {canOpenAdmin && (
              <button
                type="button"
                onClick={() => navigateToAppUrl('/admin')}
                className="flex flex-col items-start gap-2 rounded-md border border-edge bg-bg p-4 text-left transition-colors hover:border-border-control-hover"
              >
                <ServerCogIcon className="size-5 text-accent" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">Admin Console</span>
                <span className="text-xs leading-relaxed text-ink2">
                  {isOwner
                    ? 'Full access to all platform governance, billing, access, and system modules.'
                    : `${grantedModules.length} granted admin ${grantedModules.length === 1 ? 'module' : 'modules'} enabled for your role.`}
                </span>
              </button>
            )}
            {canOpenErpPlatform && (
              <button
                type="button"
                onClick={() => navigateToAppUrl('/erp')}
                className="flex flex-col items-start gap-2 rounded-md border border-edge bg-bg p-4 text-left transition-colors hover:border-border-control-hover"
              >
                <Building2Icon className="size-5 text-accent" aria-hidden="true" />
                <span className="text-sm font-semibold text-ink">LinearBits Platform ERP</span>
                <span className="text-xs leading-relaxed text-ink2">
                  {isOwner
                    ? 'Open the internal LinearBits Platform workspace with every ERP module unlocked.'
                    : 'Open the internal LinearBits Platform workspace with your ERP Platform Ops role.'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateToAppUrl('/learn')}
              className="flex flex-col items-start gap-2 rounded-md border border-edge bg-bg p-4 text-left transition-colors hover:border-border-control-hover"
            >
              <GraduationCapIcon className="size-5 text-accent" aria-hidden="true" />
              <span className="text-sm font-semibold text-ink">Linear Learn</span>
              <span className="text-xs leading-relaxed text-ink2">
                Courses, practice rooms, and study tools unlocked under staff access.
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigateToAppUrl('/jobs')}
              className="flex flex-col items-start gap-2 rounded-md border border-edge bg-bg p-4 text-left transition-colors hover:border-border-control-hover"
            >
              <BriefcaseIcon className="size-5 text-accent" aria-hidden="true" />
              <span className="text-sm font-semibold text-ink">Linear Jobs</span>
              <span className="text-xs leading-relaxed text-ink2">
                Job search, resume studio, and employer workspace tools unlocked under staff access.
              </span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const persistAndContinue = (destination: 'room' | 'courses' | 'practice' | 'erp' | 'jobs') => {
    persistOnboardingPrefs(focus);
    if (destination === 'erp') {
      navigateToAppUrl('/erp/workspaces');
      return;
    }
    if (destination === 'jobs') {
      navigateToAppUrl('/jobs');
      return;
    }
    const days = timeline === '2w' ? 14 : timeline === '1m' ? 30 : 90;
    saveLearnProfile(
      learningProfileWithEdit(deviceProfile.profile, {
        goal: goal === 'student' ? 'first' : 'loop',
        experienceLevel: goal === 'student' ? 'early' : 'mid',
        dailyMinutes: goal === 'student' ? 30 : timeline === '2w' ? 60 : 45,
        prepWindow:
          goal === 'student'
            ? 'open'
            : timeline === '2w'
              ? 'sprint'
              : timeline === '1m'
                ? 'month'
                : 'quarter',
        ...(goal === 'interview' ? { interviewDate: futureIsoDate(days) } : {}),
      }),
    );
    if (destination === 'courses') {
      enterCourseMap();
    } else if (destination === 'practice') {
      enterPlans();
    } else {
      requestWelcomeDock(runtime);
      navigateToAppUrl(FREE_ROOM_HREF, { replace: true });
    }
  };

  return (
    <section
      aria-labelledby="onboarding-goal-title"
      className="page-status-scroll flex min-h-full w-full items-center justify-center bg-studio px-4 py-10 text-ink"
    >
      <div className="w-full max-w-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToAppUrl('/');
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-md text-ink transition-opacity hover:opacity-80 sm:min-h-0"
          >
            <BrandLogo size="sm" />
            <span className="text-sm font-semibold tracking-tight">LinearBits</span>
          </a>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToAppUrl('/');
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-ink2 transition-colors hover:text-ink sm:min-h-0"
          >
            <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
            <span>Back to home</span>
          </a>
        </div>
        <div className="w-full space-y-5 rounded-lg border border-edge bg-panel p-6 sm:p-8">
          {invitations.length > 0 && (
            <div
              aria-label="Pending workspace invitations"
              className="space-y-3 rounded-md border border-accent/40 bg-accent-bg p-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <MailOpenIcon className="size-4 text-accent" aria-hidden="true" />
                <span>
                  You&apos;ve been invited to {invitations.length}{' '}
                  {invitations.length === 1 ? 'workspace' : 'workspaces'}
                </span>
              </div>
              <p className="text-xs text-ink2">
                Accept an invitation below to join your team right away with your assigned role and
                modules — no plan signup needed.
              </p>
              {inviteError && (
                <p role="alert" className="text-xs font-medium text-bad">
                  {inviteError}
                </p>
              )}
              <div className="space-y-2">
                {invitations.map((inv) => (
                  <div
                    key={inv.invitationId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-edge bg-panel px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-ink">
                        {inv.tenantName}
                      </div>
                      <div className="truncate text-xs text-ink2">
                        {[inv.companyName, humanizeRole(inv.role)].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={acceptingId !== null}
                      onClick={() => void acceptInvite(inv)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-60"
                    >
                      {acceptingId === inv.invitationId ? (
                        <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                      )}
                      <span>{acceptingId === inv.invitationId ? 'Joining…' : 'Accept & open'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h1
              id="onboarding-goal-title"
              className="text-balance text-2xl font-semibold tracking-tight text-ink"
            >
              What are you preparing for?
            </h1>
            <p className="mt-1.5 text-sm text-ink2">
              Pick your starting workspace and focus so we configure the right apps and pacing. You
              can switch products anytime.
            </p>
          </div>

          {isSignedInMember && (
            <div>
              <span className="block text-xs font-medium text-ink2">Starting workspace</span>
              <div
                className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
                role="radiogroup"
                aria-label="Starting workspace"
              >
                {(
                  [
                    { id: 'learn', label: 'Learn & Prep', icon: GraduationCapIcon },
                    { id: 'erp', label: 'Business ERP', icon: Building2Icon },
                    { id: 'jobs', label: 'Jobs & Career', icon: BriefcaseIcon },
                    { id: 'suite', label: 'Full Suite', icon: LayersIcon },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={focus === id}
                    onClick={() => setFocus(id)}
                    className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                      focus === id
                        ? 'border-accent bg-accent-bg text-ink'
                        : 'border-edge bg-bg text-ink2 hover:border-border-control-hover hover:text-ink'
                    }`}
                  >
                    <Icon className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {focus === 'erp' ? (
            <div className="space-y-4 rounded-md border border-edge bg-bg p-4">
              <div className="text-sm font-semibold text-ink">
                Set up your company ERP workspace
              </div>
              <p className="text-xs leading-relaxed text-ink2">
                Pick an industry preset, choose starter modules (POS, Inventory, Finance, HR,
                Payroll, Loyalty, Bookings, B2B, and more), and invite your team with role-scoped
                permissions.
              </p>
              <button
                type="button"
                onClick={() => persistAndContinue('erp')}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
              >
                <span>Open ERP Workspaces</span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : focus === 'jobs' ? (
            <div className="space-y-4 rounded-md border border-edge bg-bg p-4">
              <div className="text-sm font-semibold text-ink">Launch Jobs &amp; Resume Studio</div>
              <p className="text-xs leading-relaxed text-ink2">
                Build tailored resumes, track applications, and match open roles across your career
                goals.
              </p>
              <button
                type="button"
                onClick={() => persistAndContinue('jobs')}
                className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
              >
                <span>Open Jobs</span>
                <ArrowRightIcon className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <>
              <div
                className="grid grid-cols-1 gap-3 sm:grid-cols-2"
                role="radiogroup"
                aria-label="Learning goal"
              >
                <button
                  tabIndex={0}
                  type="button"
                  role="radio"
                  aria-checked={goal === 'student'}
                  onClick={() => setGoal('student')}
                  className={`flex flex-col items-start gap-2 rounded-md border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    goal === 'student'
                      ? 'border-accent bg-accent-bg ring-1 ring-accent'
                      : 'border-edge bg-bg hover:border-border-control-hover'
                  }`}
                >
                  <GraduationCapIcon className="size-5 text-accent" aria-hidden="true" />
                  <span className="text-sm font-semibold text-ink">
                    CS fundamentals &amp; coursework
                  </span>
                  <span className="text-xs leading-relaxed text-ink2">
                    Build lasting intuition for arrays, trees, graphs, DP, and core CS systems.
                  </span>
                </button>

                <button
                  tabIndex={0}
                  type="button"
                  role="radio"
                  aria-checked={goal === 'interview'}
                  onClick={() => setGoal('interview')}
                  className={`flex flex-col items-start gap-2 rounded-md border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    goal === 'interview'
                      ? 'border-accent bg-accent-bg ring-1 ring-accent'
                      : 'border-edge bg-bg hover:border-border-control-hover'
                  }`}
                >
                  <BriefcaseIcon className="size-5 text-accent" aria-hidden="true" />
                  <span className="text-sm font-semibold text-ink">Technical interview prep</span>
                  <span className="text-xs leading-relaxed text-ink2">
                    Drill high-signal patterns, company loops, timed mocks, and full-stack Q&amp;A.
                  </span>
                </button>
              </div>

              {goal === 'interview' ? (
                <div>
                  <span className="block text-xs font-medium text-ink2">Target timeline</span>
                  <div
                    className="mt-2 flex flex-wrap gap-2"
                    role="group"
                    aria-label="Target timeline"
                  >
                    {(
                      [
                        { id: '2w', label: '2 weeks (sprint)' },
                        { id: '1m', label: '1 month (focused)' },
                        { id: '3m', label: '3 months (steady)' },
                      ] as const
                    ).map((opt) => (
                      <button
                        tabIndex={0}
                        key={opt.id}
                        type="button"
                        aria-pressed={timeline === opt.id}
                        onClick={() => setTimeline(opt.id)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                          timeline === opt.id
                            ? 'border-accent bg-accent-bg text-ink'
                            : 'border-edge bg-bg text-ink2 hover:border-border-control-hover hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-2.5 border-t border-edge pt-5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => persistAndContinue(goal === 'student' ? 'courses' : 'practice')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 sm:w-auto"
                >
                  <span>
                    {goal === 'student' ? 'Open Courses' : 'Open Practice & Company Loops'}
                  </span>
                  <ArrowRightIcon className="size-3.5" aria-hidden="true" />
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => persistAndContinue('room')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-edge bg-bg px-4 py-2 text-xs font-medium text-ink2 transition-colors hover:border-border-control-hover hover:text-ink sm:w-auto"
                >
                  <PlayIcon className="size-3.5" aria-hidden="true" />
                  <span>Skip straight to Two Sum</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
