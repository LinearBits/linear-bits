import {
  lazy,
  Suspense,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowRightIcon,
  BellRingIcon,
  BotIcon,
  BriefcaseBusinessIcon,
  GraduationCapIcon,
} from 'lucide-react';
import { focusRing } from '@linearbits/design/ui/typography';
import { cn } from '@/lib/utils/cn';
import { useIsMobile } from '@/lib/utils/useMediaQuery';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { pageTitle } from '@/lib/seo';
import { subscribeAppUrl, navigateToAppUrl } from '@/lib/navigation/appRoute';
import {
  productModeHomePath,
  rememberProfileOriginMode,
  resolveProfileOriginMode,
  type ActiveProductMode,
} from '@/lib/navigation/productMode';
import { jobsLink } from '@/lib/navigation/jobsRoute';
import { useAuth } from '@/platform/session/authContext';
import { resolveAuthReturnUrl } from '@/lib/navigation/authReturnTo';
import { InterviewToolkitGrid } from '@/surfaces/career/interview/InterviewToolkitGrid';
import { useInterviewToolkitNavigation } from '@/surfaces/career/interview/useInterviewToolkitNavigation';
import { ProfileIntegrationsSection } from '@/surfaces/account/settings/ProfileIntegrationsSection';
import { useIntegrationsAvailable } from '@/surfaces/account/settings/useIntegrationsAvailable';
import {
  readStorageOAuthReturn,
  type StorageOAuthReturn,
} from '@/surfaces/account/settings/storageOAuthReturn';
import { LearningDataSection } from './LearningDataSection';
import { ProfileSchedulingSection } from '@/surfaces/career/calendly/ProfileSchedulingSection';
import { BillingSection } from '@/surfaces/commerce/billing';
import { SupportSection } from '@/surfaces/platform/feedback/SupportSection';
import { AccountClosureSection } from './AccountClosureSection';
import { CoachingSharingSection } from '@/surfaces/account/profile/CoachingSharingSection';
import { LearnerAssignmentsSection } from '@/surfaces/account/profile/LearnerAssignmentsSection';
import { LearningReminderPreferencesSection } from '@/surfaces/account/profile/LearningReminderPreferencesSection';
import { EngagementEmailPreferencesSection } from '@/surfaces/account/profile/EngagementEmailPreferencesSection';
import { JobsNotificationPreferencesSection } from '@/surfaces/account/profile/JobsNotificationPreferencesSection';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { ReferralSection } from '@/surfaces/account/profile/ReferralSection';
import { YourWorkspacesSection } from '@/surfaces/account/profile/YourWorkspacesSection';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useFeatureGate } from '@/shell/config/FeatureGate';
import { useAvailableInterviewTools } from '@/surfaces/career/interview/interviewToolkit';
import { RouteFallback } from '@/shell/RouteFallback';
import { IconChip } from '@/components/shared/profileUi';
import {
  dropStorageOAuthReturnFromUrl,
  initialProfileView,
  isProfileSectionInMode,
  PROFILE_SECTIONS,
  syncProfileViewUrl,
  type ProfileSectionId,
  type ProfileView,
} from './sections/profileSectionsConfig';
import { GuestProfilePreview, NotificationGroup, SignInGate } from './sections/ProfileGuestViews';
import { ProfileIdentityCard } from './sections/ProfileIdentityCard';
import { ProfileSectionNav } from './sections/ProfileSectionNav';
import './profileWorkspace.css';

const BillingUsagePage = lazy(() =>
  import('@/surfaces/commerce/billing/pages/BillingUsagePage').then(({ BillingUsagePage }) => ({
    default: BillingUsagePage,
  })),
);
const McpHubSection = lazy(() =>
  import('@/surfaces/account/mcp/McpHubSection').then(({ McpHubSection }) => ({
    default: McpHubSection,
  })),
);
const SavedAiCoachDataSection = lazy(() =>
  import('@/surfaces/account/settings/SavedAiCoachDataSection').then(
    ({ SavedAiCoachDataSection }) => ({
      default: SavedAiCoachDataSection,
    }),
  ),
);

export function ProfilePage() {
  const { configured, isAnonymous, loading, profile, signOut, impersonating } = useAuth();
  const { goHome, enterStore } = useWorkspaceNavigation();
  const openTool = useInterviewToolkitNavigation();
  const narrowViewport = useIsMobile();
  const [narrowFrame, setNarrowFrame] = useState<boolean | null>(null);
  const isMobile = narrowFrame ?? narrowViewport;
  const [originMode, setOriginMode] = useState<ActiveProductMode>(() => resolveProfileOriginMode());
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<'sync' | 'other' | null>(null);
  const [profileView, setProfileView] = useState<ProfileView>(initialProfileView);
  const [storageReturn] = useState<StorageOAuthReturn | null>(() =>
    typeof window === 'undefined' ? null : readStorageOAuthReturn(window.location.search),
  );
  const [visitedSections, setVisitedSections] = useState<Set<ProfileSectionId>>(
    () => new Set([profileView === 'billing-usage' ? 'billing' : profileView]),
  );
  const [billingOverviewMounted, setBillingOverviewMounted] = useState(
    () => profileView === 'billing',
  );
  const contentRef = useRef<HTMLElement>(null);
  const profileTablistRef = useRef<HTMLDivElement>(null);
  const panelTitleRef = useRef<HTMLHeadingElement>(null);
  const pendingFocusRef = useRef<'title' | 'billing-tab' | 'toolkit-tab' | null>(null);
  const activeSectionId: ProfileSectionId =
    profileView === 'billing-usage' ? 'billing' : profileView;

  useLayoutEffect(() => {
    const frame = contentRef.current;
    if (!frame || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width > 0) setNarrowFrame(entry.contentRect.width < 768);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const showGuestPreview = !configured || isAnonymous;
  useEffect(() => {
    if (loading || !configured || isAnonymous || !profile) return;
    const returnUrl = resolveAuthReturnUrl(window.location.href);
    if (returnUrl && !returnUrl.includes('/profile') && returnUrl !== window.location.pathname) {
      window.location.replace(returnUrl);
    }
  }, [configured, isAnonymous, loading, profile]);
  const returnHome = useCallback(() => {
    if (originMode === 'learn') {
      goHome();
      return;
    }
    navigateToAppUrl(productModeHomePath(originMode));
  }, [goHome, originMode]);

  useAppHeader({
    title: 'Your Profile',
    onBack: returnHome,
    backLabel:
      originMode === 'erp'
        ? 'Back to ERP'
        : originMode === 'jobs'
          ? 'Back to Jobs'
          : 'Back to home',
  });

  const handleSignOut = useCallback(
    async (force = false) => {
      setSigningOut(true);
      setSignOutError(null);
      try {
        const result = await signOut(force ? { force: true } : undefined);
        if (result.error) {
          setSignOutError(result.error === 'sign-out-sync-failed' ? 'sync' : 'other');
          return;
        }
        returnHome();
      } catch {
        setSignOutError('other');
      } finally {
        setSigningOut(false);
      }
    },
    [signOut, returnHome],
  );

  const selectProfileView = useCallback(
    (view: ProfileView) => {
      const sectionId = view === 'billing-usage' ? 'billing' : view;
      setVisitedSections((visited) => {
        if (visited.has(sectionId)) return visited;
        const next = new Set(visited);
        next.add(sectionId);
        return next;
      });
      if (view === 'billing') setBillingOverviewMounted(true);
      setProfileView(view);
      syncProfileViewUrl(view, originMode);
    },
    [originMode],
  );

  useEffect(() => {
    const sync = () => {
      const nextMode = resolveProfileOriginMode();
      rememberProfileOriginMode(nextMode);
      setOriginMode(nextMode);
      const view = initialProfileView();
      const sectionId = view === 'billing-usage' ? 'billing' : view;
      setVisitedSections((visited) => {
        if (visited.has(sectionId)) return visited;
        const next = new Set(visited);
        next.add(sectionId);
        return next;
      });
      if (view === 'billing') setBillingOverviewMounted(true);
      setProfileView(view);
    };
    const initialMode = resolveProfileOriginMode();
    rememberProfileOriginMode(initialMode);
    setOriginMode(initialMode);
    syncProfileViewUrl(initialProfileView(), initialMode);
    dropStorageOAuthReturnFromUrl();
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    const unsubscribe = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
      unsubscribe();
    };
  }, []);

  const openBillingUsage = useCallback(() => {
    pendingFocusRef.current = 'title';
    selectProfileView('billing-usage');
  }, [selectProfileView]);

  const returnToBilling = useCallback(() => {
    pendingFocusRef.current = 'billing-tab';
    selectProfileView('billing');
  }, [selectProfileView]);

  const openToolkit = useCallback(() => {
    pendingFocusRef.current = 'toolkit-tab';
    selectProfileView('toolkit');
  }, [selectProfileView]);

  useEffect(() => {
    const pendingFocus = pendingFocusRef.current;
    if (!pendingFocus) return;
    pendingFocusRef.current = null;
    if (pendingFocus === 'title') panelTitleRef.current?.focus();
    else if (pendingFocus === 'billing-tab')
      document.getElementById('profile-tab-billing')?.focus();
    else document.getElementById('profile-tab-toolkit')?.focus();
  }, [profileView]);

  useEffect(() => {
    if (!isMobile) return;
    const frame = requestAnimationFrame(() => {
      const selectedTab = profileTablistRef.current?.querySelector<HTMLElement>(
        '[role="tab"][aria-selected="true"]',
      );
      selectedTab?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSectionId, isMobile]);

  const gate = useFeatureGate();
  const integrations = useIntegrationsAvailable();
  const hasIntegrations = integrations.ai || integrations.storage;
  const jobsAccess = useJobsAccess();
  const jobsNotifications = gate(['jobs']) && jobsAccess;
  const toolkitTools = useAvailableInterviewTools();
  const sections = useMemo(
    () =>
      PROFILE_SECTIONS.filter((section) => {
        if (!isProfileSectionInMode(section.id, originMode)) return false;
        if (section.id === 'toolkit') return toolkitTools.length > 0;
        if (section.id === 'integrations') return hasIntegrations;
        if (section.id === 'jobs') return jobsNotifications;
        return gate(section.flags ?? []);
      }),
    [gate, hasIntegrations, jobsNotifications, originMode, toolkitTools.length],
  );
  const activeSection =
    sections.find((section) => section.id === activeSectionId) ??
    sections[0] ??
    PROFILE_SECTIONS[0]!;

  useEffect(() => {
    setVisitedSections((visited) =>
      visited.has(activeSection.id) ? visited : new Set(visited).add(activeSection.id),
    );
  }, [activeSection.id]);

  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [profileView, activeSection.id]);

  const ActiveSectionIcon = activeSection.icon;
  const activeTitle = profileView === 'billing-usage' ? 'Billing & usage' : activeSection.title;
  useDocumentTitle(pageTitle(`${activeTitle} · Profile`));
  const activeDescription =
    profileView === 'billing-usage'
      ? 'Review your plan and account-level billing activity.'
      : activeSection.id === 'account' && originMode !== 'learn'
        ? originMode === 'erp'
          ? 'Your account identity and company workspaces.'
          : 'Your account identity and career workspace.'
        : activeSection.description;

  const handleSectionKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
      const reverse = isMobile && getComputedStyle(event.currentTarget).direction === 'rtl';
      const step = reverse ? -1 : 1;
      let nextIndex: number | null = null;
      if ((isMobile && event.key === 'ArrowRight') || (!isMobile && event.key === 'ArrowDown')) {
        nextIndex = (index + step + sections.length) % sections.length;
      } else if (
        (isMobile && event.key === 'ArrowLeft') ||
        (!isMobile && event.key === 'ArrowUp')
      ) {
        nextIndex = (index - step + sections.length) % sections.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = sections.length - 1;
      }
      if (nextIndex == null) return;
      const nextSection = sections[nextIndex];
      if (!nextSection) return;
      event.preventDefault();
      selectProfileView(nextSection.id);
      document.getElementById(`profile-tab-${nextSection.id}`)?.focus();
    },
    [isMobile, selectProfileView, sections],
  );

  const renderSection = (sectionId: ProfileSectionId): ReactNode => {
    switch (sectionId) {
      case 'account':
        return (
          <div key={profile?.id ?? 'guest'} className="space-y-4">
            <ProfileIdentityCard
              onOpenToolkit={openToolkit}
              readOnly={impersonating}
              mode={originMode}
            />
            <YourWorkspacesSection mode={originMode} />
            {originMode === 'learn' && gate(['referrals']) ? (
              <ReferralSection readOnly={impersonating} />
            ) : null}
          </div>
        );
      case 'data':
        return <LearningDataSection key={profile?.id ?? 'guest'} />;
      case 'notifications':
        return (
          <div key={profile?.id ?? 'guest'} className="space-y-8">
            {originMode === 'learn' ? (
              <NotificationGroup
                title="Learn"
                description="Practice reminders and optional emails about your learning."
                icon={GraduationCapIcon}
                hue="fuchsia"
              >
                <div className="grid items-start gap-4 @3xl/profile-stage:grid-cols-2">
                  <EngagementEmailPreferencesSection readOnly={impersonating} />
                  <LearningReminderPreferencesSection readOnly={impersonating} />
                </div>
              </NotificationGroup>
            ) : null}
            {originMode === 'jobs' && jobsNotifications ? (
              <NotificationGroup
                title="Jobs"
                description="Job alerts: replies, interviews, stage changes, and new matches."
                icon={BriefcaseBusinessIcon}
                hue="indigo"
              >
                <JobsNotificationPreferencesSection readOnly={impersonating} />
              </NotificationGroup>
            ) : null}
          </div>
        );
      case 'toolkit':
        return <InterviewToolkitGrid onSelect={openTool} showLabel={false} />;
      case 'scheduling':
        return <ProfileSchedulingSection />;
      case 'billing':
        return (
          <>
            {billingOverviewMounted ? (
              <div hidden={profileView === 'billing-usage'}>
                <BillingSection onOpenUsage={openBillingUsage} onOpenStore={enterStore} />
              </div>
            ) : null}
            {profileView === 'billing-usage' ? (
              <Suspense fallback={<RouteFallback variant="page" label="Loading billing usage" />}>
                <BillingUsagePage onBack={returnToBilling} />
              </Suspense>
            ) : null}
          </>
        );
      case 'support':
        return (
          <div key={profile?.id ?? 'guest'} className="space-y-6">
            <SupportSection />
            {!impersonating ? (
              <div className="grid items-start gap-4 @4xl/profile-stage:grid-cols-3">
                {originMode === 'learn' ? (
                  <Suspense fallback={null}>
                    <SavedAiCoachDataSection />
                  </Suspense>
                ) : null}
                <div
                  className={
                    originMode === 'learn'
                      ? '@4xl/profile-stage:col-span-2'
                      : '@4xl/profile-stage:col-span-3'
                  }
                >
                  <AccountClosureSection />
                </div>
              </div>
            ) : null}
          </div>
        );
      case 'jobs':
        return (
          <div className="space-y-4">
            <a
              href="#notifications"
              className={cn(
                'pf-card pf-card--interactive group flex items-center gap-3',
                focusRing,
              )}
            >
              <IconChip icon={BellRingIcon} />
              <span className="min-w-0 flex-1">
                <span className="pf-card__title block">Job alerts</span>
                <span className="pf-card__desc block">
                  Replies, interview requests, stage changes, and new matching roles are set in
                  Notifications.
                </span>
              </span>
              <ArrowRightIcon
                className="h-4 w-4 shrink-0 text-[var(--ph-ink)] transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </a>
            <a
              href={jobsLink('settings')}
              className={cn(
                'pf-card pf-card--interactive group flex items-center gap-3',
                focusRing,
              )}
            >
              <IconChip icon={BriefcaseBusinessIcon} />
              <span className="min-w-0 flex-1">
                <span className="pf-card__title block">Jobs settings</span>
                <span className="pf-card__desc block">
                  Weekly target, match preferences, pipeline, AI Apply and saved lists.
                </span>
              </span>
              <ArrowRightIcon
                className="h-4 w-4 shrink-0 text-[var(--ph-ink)] transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </a>
          </div>
        );
      case 'integrations':
        return (
          <div className="grid gap-4">
            {originMode === 'jobs' &&
            jobsAccess &&
            gate(['jobs', 'jobs_connectors']) &&
            !impersonating ? (
              <a
                href={`${jobsLink('settings')}#connected-apps`}
                className={cn('pf-card pf-card--interactive flex items-center gap-3', focusRing)}
              >
                <IconChip icon={BotIcon} />
                <span className="min-w-0 flex-1">
                  <span className="pf-card__title block">AI assistants · LinearBits MCP</span>
                  <span className="pf-card__desc block">
                    Connect an assistant, review its permissions or disconnect it across LinearBits.
                  </span>
                </span>
                <ArrowRightIcon className="size-4 shrink-0 text-[var(--ph-ink)]" aria-hidden />
              </a>
            ) : null}
            <ProfileIntegrationsSection storageReturn={storageReturn} />
            {!showGuestPreview && profile?.id ? (
              <Suspense fallback={null}>
                <McpHubSection key={profile.id} readOnly={Boolean(impersonating)} />
              </Suspense>
            ) : null}
          </div>
        );
      case 'assignments':
        return <LearnerAssignmentsSection />;
      case 'sharing':
        return <CoachingSharingSection />;
    }
  };

  return (
    <div
      className="profile-app relative isolate flex h-full flex-col overflow-clip bg-studio"
      data-surface="profile"
      aria-label="Your profile"
    >
      <section
        ref={contentRef}
        aria-label="Profile content"
        className="pf-content flex min-h-0 min-w-0 flex-1 flex-col overflow-auto overscroll-contain"
      >
        {loading ? (
          <RouteFallback variant="page" label="Loading your profile" />
        ) : showGuestPreview ? (
          <GuestProfilePreview showToolkit={toolkitTools.length > 0} mode={originMode} />
        ) : !profile ? (
          <SignInGate mode={originMode} />
        ) : (
          <div className="mx-auto w-full max-w-[82rem] shrink-0 px-3 py-4 @min-[640px]/profile-frame:px-5 @min-[1024px]/profile-frame:px-8 @min-[1024px]/profile-frame:py-6">
            <div className="grid min-w-0 items-start gap-4 @min-[768px]/profile-frame:grid-cols-[13rem_minmax(0,1fr)] @min-[1024px]/profile-frame:gap-6 @min-[1280px]/profile-frame:grid-cols-[14.5rem_minmax(0,1fr)]">
              <ProfileSectionNav
                sections={sections}
                activeSectionId={activeSection.id}
                profileView={profileView}
                isMobile={isMobile}
                profileTablistRef={profileTablistRef}
                signingOut={signingOut}
                signOutError={signOutError}
                onSelectSection={(id) => selectProfileView(id)}
                onKeyDown={handleSectionKeyDown}
                onSignOut={(force) => void handleSignOut(force)}
              />

              <div
                className="pf-stage @container/profile-stage min-w-0"
                data-hue={activeSection.hue}
              >
                <header className="pf-head mb-4 border-b border-border-default pb-4">
                  <IconChip icon={ActiveSectionIcon} size="lg" solid />
                  <div className="min-w-0">
                    <h1
                      ref={panelTitleRef}
                      tabIndex={-1}
                      className={cn(
                        'pf-head__title heading-section rounded-md [overflow-wrap:anywhere]',
                        focusRing,
                      )}
                    >
                      {activeTitle}
                    </h1>
                    <p className="pf-head__lede text-foreground-light">{activeDescription}</p>
                  </div>
                </header>

                {sections.map((section) => (
                  <div
                    key={section.id}
                    id={`profile-panel-${section.id}`}
                    role="tabpanel"
                    aria-labelledby={`profile-tab-${section.id}`}
                    hidden={section.id !== activeSection.id}
                  >
                    {visitedSections.has(section.id) || section.id === activeSection.id
                      ? renderSection(section.id)
                      : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
