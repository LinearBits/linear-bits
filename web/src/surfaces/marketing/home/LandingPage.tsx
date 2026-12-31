import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { useFeatureFlagReader } from '@/platform/config/useSiteConfigFeatures';
import { useFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { FREE_TIER_FAQ_QUESTION, HOME_FAQ } from '@/lib/seo/faq';
import { learnLandingNodes } from '@/lib/seo/learnLanding';
import { LandingShell } from '@/shell/landing/LandingShell';
import { revealLandingSectionElement } from '@/shell/landing/landingNav';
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
  'top',
  'recall',
  'recall-engine',
  'memory-language',
  'interview-prep',
  'animations',
  'craft-reel',
  'curriculum',
  'studio-features',
  'pricing',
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

  const { enterLearn, enterProblemInMode } = useWorkspaceNavigation();
  const freeTierText = useFreeTierCopy();
  const { settled = true } = useSiteConfig();
  const readFlag = useFeatureFlagReader();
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

  useSeoRoute('home', ({ origin, route }) => learnLandingNodes(origin, route, landingFaq), [
    landingFaq,
  ]);

  const billingEnabled = settled && routeOpenWith(readFlag, 'pricing');
  const onStartFreeRoom = useCallback(
    (placement: StartPlacement) => {
      track('hero_cta_click', {
        surface: 'landing',
        placement,
        variant: heroVariant,
      });
    },
    [heroVariant],
  );

  return (
    <LandingShell level={1} pillar="learn" testId="learn-landing" className="lbx-world">
      {(viewer) => (
        <div id="landing-experience" tabIndex={-1}>
          <LandingCmsHero />
          <LandingExperience
            viewer={viewer}
            billingEnabled={billingEnabled && flags.plans}
            onContinue={() => {
              if (viewer.continueItem) enterProblemInMode(viewer.continueItem.id, 'learn');
              else enterLearn();
            }}
            onStartFreeRoom={onStartFreeRoom}
            faq={landingFaq}
          />
        </div>
      )}
    </LandingShell>
  );
}
