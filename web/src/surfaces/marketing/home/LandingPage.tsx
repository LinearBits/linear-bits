import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlagReader } from '@/platform/config/useSiteConfigFeatures';
import { useFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { FREE_TIER_FAQ_QUESTION, HOME_FAQ } from '@/lib/seo/faq';
import { learnLandingNodes } from '@/lib/seo/learnLanding';
import { startFreeRoom } from '@/surfaces/account/onboarding/freeRoom';
import { LandingShell } from '@/shell/landing/LandingShell';
import { revealLandingSectionElement } from '@/shell/landing/landingNav';
import { useLandingViewerState } from '@/shell/landing/useLandingViewerState';
import { LandingExperience } from './LandingExperience';
import { LandingCmsHero } from './LandingCmsHero';
import { homeFlagsFor, routeOpenWith, type HomeFlags } from './homeContent';
import type { StartPlacement } from './heroCopy';
import { track } from '@/lib/analytics/track';
import { useExperimentVariant } from '@/lib/analytics/useExperimentVariant';
import { analyticsAllowed } from '@/lib/consent/consentStore';
import { LANDING_SECTION_IDS } from './landingLinks';

const LANDING_ANCHORS: ReadonlySet<string> = new Set([
  ...Object.values(LANDING_SECTION_IDS),
  'curriculum',
  'technique',
  'pillars',
  'faq',
  'landing-experience',
]);

export function LandingPage() {
  useEffect(() => {
    let frame = 0;
    let previousHash = '';
    const followAnchor = () => {
      const hash = window.location.hash;
      if (hash === previousHash) return;
      previousHash = hash;
      cancelAnimationFrame(frame);
      const id = hash.slice(1);
      if (!LANDING_ANCHORS.has(id)) return;
      frame = requestAnimationFrame(() => {
        const target = document.getElementById(id);
        if (target) revealLandingSectionElement(target);
      });
    };
    followAnchor();
    const unsubscribe = subscribeAppLocation(followAnchor);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, []);

  const runtime = useAppRuntime();
  const {
    enterBrowse,
    enterProblemInMode,
    enterProfile,
    enterPricing,
    enterMemory,
    navigateToAppUrl,
  } = useWorkspaceNavigation();
  const freeTierText = useFreeTierCopy();
  const { settled = true } = useSiteConfig();
  const readFlag = useFeatureFlagReader();
  const landingViewer = useLandingViewerState();
  const jobsAccess = useJobsAccess();
  const flags = useMemo<HomeFlags>(
    () => homeFlagsFor(readFlag, jobsAccess),
    [readFlag, jobsAccess],
  );
  const consentAtMount = useRef(analyticsAllowed());
  const heroVariant = useExperimentVariant('landing-hero-copy', consentAtMount.current);
  const landingFaq = useMemo(
    () =>
      HOME_FAQ.map((entry) =>
        entry.question === FREE_TIER_FAQ_QUESTION
          ? { ...entry, answer: freeTierText.faqAnswer }
          : entry,
      ),
    [freeTierText],
  );

  useSeoRoute(
    'learn-landing',
    ({ origin, route }) => learnLandingNodes(origin, route, landingFaq),
    [landingFaq],
  );

  const billingEnabled = settled && routeOpenWith(readFlag, 'pricing');
  const openLearn = useCallback(() => enterBrowse(), [enterBrowse]);
  const openBigOCity = useCallback(() => enterMemory(), [enterMemory]);
  const onStartFreeRoom = useCallback(
    (placement: StartPlacement) => {
      track('hero_cta_click', {
        surface: 'landing',
        placement,
        variant: heroVariant,
      });
      startFreeRoom(runtime, navigateToAppUrl);
    },
    [heroVariant, navigateToAppUrl, runtime],
  );

  return (
    <LandingShell
      level={2}
      pillar="learn"
      crumbs={[{ label: 'LinearBits', href: '/' }, { label: 'LinearBits Learn' }]}
      subNav={[
        { label: 'Command Deck', href: '/home', active: true },
        ...(flags.memoryLanguage ? [{ label: 'Memory House', href: '/learn/memory/rooms' }] : []),
        { label: 'Animation Hub', href: landingViewer.animationHref },
        ...(flags.experiments ? [{ label: 'Labs', href: '/experiments' }] : []),
      ]}
      testId="learn-landing"
    >
      {(viewer) => (
        <div id="landing-experience" tabIndex={-1}>
          <LandingCmsHero />
          <LandingExperience
            viewer={viewer}
            flags={flags}
            billingEnabled={billingEnabled}
            heroVariant={heroVariant}
            onContinue={() => {
              if (viewer.continueItem) enterProblemInMode(viewer.continueItem.id, 'learn');
              else openLearn();
            }}
            onStartFreeRoom={onStartFreeRoom}
            onBrowse={openLearn}
            onEnterCity={openBigOCity}
            onProfile={enterProfile}
            onPricing={enterPricing}
            faq={landingFaq}
          />
        </div>
      )}
    </LandingShell>
  );
}
