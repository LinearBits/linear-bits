import { useCallback, useEffect, useMemo, useRef } from 'react';
// Boot-safe summary, NOT the full PLUGIN_META — the landing is the first
// route most visitors hit, and it only needs one lookup.
import { PLUGIN_META_SUMMARY } from '@/plugins/_generated/pluginMetaSummary';
import { useSiteStats } from '@/shell/config/siteStats';
import { readLastItemId, useWorkspaceAppearance, useWorkspaceNavigation } from '@/store/workspace';
import { useAuthOptional } from '@/platform/session/authContext';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { useFeatureFlagReader } from '@/platform/config/useSiteConfigFeatures';
import { useFreeTierCopy } from '@/surfaces/commerce/billing/catalog/freeTierCopy';
import { isExperimentsEnabled } from '@/lib/featureFlags/experimentsAccess';
import { openInterviewCanvasTab } from '@/lib/navigation/openInterviewCanvas';
import { pagePath } from '@/lib/navigation/appRoute';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { HOME_FAQ } from '@/lib/seo/faq';
import { learnLandingNodes } from '@/lib/seo/learnLanding';
import { startFreeRoom } from '@/surfaces/account/onboarding/freeRoom';
import { LandingExperience } from './LandingExperience';
import { LandingCmsHero } from './LandingCmsHero';
import { LandingSiteFooter } from './LandingSiteFooter';
import type { GatedRoute } from '@/lib/navigation/routeDefs';
import { homeFlagsFor, routeOpenWith, type HomeFlags } from './homeContent';
import type { StartPlacement } from './heroCopy';
import '@/styles/marketing-tokens.css';
import './home.css';
import { track } from '@/lib/analytics/track';
import { useExperimentVariant } from '@/lib/analytics/useExperimentVariant';
import { analyticsAllowed } from '@/lib/consent/consentStore';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { legacyItemIdsFor } from '@/lib/content/itemAliases';
import { LANDING_SECTION_IDS } from './landingLinks';

const LANDING_ANCHORS: ReadonlySet<string> = new Set([
  ...Object.values(LANDING_SECTION_IDS),
  'faq',
  'landing-experience',
]);

const FEATURED_CODE_ID = 'two-sum-sorted';
const FREE_TIER_FAQ_QUESTION = 'What can I use LinearBits for free?';
const JOBS_FAQ = {
  question: 'Can I search for tech jobs on LinearBits?',
  answer:
    'Yes. Jobs searches software engineering roles gathered from job boards in one place. Save the roles you want, tailor a résumé to each posting and track every application to the offer — then prepare for the interview in the same account, with interview problems, replays and memory scenes.',
} as const;
const STUDIO_PATH = pagePath('workspace');
const CODE_STUDIO_HREF = `${STUDIO_PATH}?item=${encodeURIComponent(FEATURED_CODE_ID)}`;

export function LandingPage() {
  const auth = useAuthOptional();
  const { density } = useWorkspaceAppearance();
  // Toggled straight on the DOM: as state it re-rendered the whole landing
  // (hero, pricing, footer) on every crossing of the 8px threshold.
  const shellRef = useRef<HTMLDivElement>(null);
  const headerStuckRef = useRef(false);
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
        document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' });
      });
    };
    followAnchor();
    const unsubscribe = subscribeAppLocation(followAnchor);
    return () => {
      cancelAnimationFrame(frame);
      unsubscribe();
    };
  }, []);
  const {
    enterBrowse,
    enterCourseMap,
    enterProblemInMode,
    enterMobile,
    enterPlans,
    enterProfile,
    enterPricing,
    enterAbout,
    enterMindMaps,
    enterExperiments,
    enterMemoryLanguage,
    enterMemoryRooms,
    enterCertifications,
    enterMemoryAlphabet,
    enterProblems,
    enterDojo,
    enterPatternVerse,
    enterScenes,
    enterJobs,
    navigateToAppUrl,
  } = useWorkspaceNavigation();
  const freeTierText = useFreeTierCopy();
  const { districtCount } = useSiteStats();
  // Every tile, station, door and footer link opens a route, and shows only
  // while that route's own guard (ROUTE_FLAG_GATES) would let the visitor in.
  const readFlag = useFeatureFlagReader();
  const jobsAccess = useJobsAccess();
  const flags = useMemo<HomeFlags>(
    () => homeFlagsFor(readFlag, jobsAccess),
    [readFlag, jobsAccess],
  );
  // The hero copy arm is decided once per page view. Only a visitor whose
  // analytics consent was already granted at mount is eligible: consent given
  // mid-view must not swap the headline. The first paint is always the
  // remembered arm or the shipped default — PostHog must not blank the words
  // while `/flags` is in flight. A visitor who can open Jobs sees the
  // two-sided hero, not either prep-only arm, so they stay out of it.
  const consentAtMount = useRef(analyticsAllowed());
  const heroVariant = useExperimentVariant('landing-hero-copy', consentAtMount.current);
  const landingFaq = useMemo(() => {
    const entries = HOME_FAQ.map((entry) =>
      entry.question === FREE_TIER_FAQ_QUESTION
        ? { ...entry, answer: freeTierText.faqAnswer }
        : entry,
    );
    // Asked only where the answer is true for this visitor: Jobs is open to them.
    return flags.jobs ? [...entries, JOBS_FAQ] : entries;
  }, [freeTierText, flags.jobs]);
  // Learn's landing (`/home`; the site root is the company platform) is the
  // entity anchor for Learn: it carries the app node, the FAQ, and the map of
  // where every Learn surface lives — the same graph as its crawler shell.
  useSeoRoute(
    'learn-landing',
    ({ origin, route }) => learnLandingNodes(origin, route, landingFaq),
    // Without deps the graph was rebuilt and re-serialized on every landing
    // render; only the FAQ (free-tier answer, Jobs entry) actually changes it.
    [landingFaq],
  );
  const routeOpen = (route: GatedRoute) => routeOpenWith(readFlag, route);
  const billingEnabled = routeOpen('pricing');
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  const continueItemId = signedIn ? readLastItemId() : null;
  const openLearn = useCallback(() => enterBrowse(), [enterBrowse]);
  const continueItem = useMemo(() => {
    if (!continueItemId) return null;
    // The pointer is a canonical item id, but the summary is keyed by plugin id;
    // foundation problems (`three-sum-core`) live under their plugin's id.
    const entry = [continueItemId, ...legacyItemIdsFor(continueItemId)]
      .map((id) => (hasOwn(PLUGIN_META_SUMMARY, id) ? PLUGIN_META_SUMMARY[id] : undefined))
      .find((found) => found !== undefined);
    return entry ? { id: continueItemId, title: entry.t } : null;
  }, [continueItemId]);

  const onStartFreeRoom = useCallback(
    (placement: StartPlacement) => {
      track('hero_cta_click', {
        surface: 'landing',
        placement,
        variant: heroVariant,
      });
      startFreeRoom(navigateToAppUrl);
    },
    [heroVariant, navigateToAppUrl],
  );
  const openBigOCity = useCallback(() => enterMemoryLanguage(), [enterMemoryLanguage]);
  const openMemoryRooms = useCallback(() => enterMemoryRooms(), [enterMemoryRooms]);
  const openSwipe = useCallback(() => enterMobile(), [enterMobile]);
  const openCodeStudio = useCallback(() => navigateToAppUrl(CODE_STUDIO_HREF), [navigateToAppUrl]);

  return (
    <div
      ref={shellRef}
      data-density={density}
      data-surface="landing"
      className="landing-experience-shell mk relative isolate flex h-full w-full flex-col overflow-clip"
    >
      <div
        className="lp-scroll min-h-0 flex-1 overflow-y-auto"
        onScroll={(event) => {
          const next = event.currentTarget.scrollTop > 8;
          if (next === headerStuckRef.current) return;
          headerStuckRef.current = next;
          shellRef.current?.toggleAttribute('data-header-stuck', next);
        }}
      >
        <div id="landing-experience" tabIndex={-1} className="lp-page">
          <div className="lp-cms">
            <LandingCmsHero />
          </div>

          <LandingExperience
            districtCount={districtCount}
            flags={flags}
            billingEnabled={billingEnabled}
            heroVariant={heroVariant}
            continueItem={continueItem}
            onContinue={() => {
              if (continueItem) enterProblemInMode(continueItem.id, 'learn');
              else openLearn();
            }}
            onStartFreeRoom={onStartFreeRoom}
            onBrowse={openLearn}
            onEnterCity={openBigOCity}
            {...(flags.jobs ? { onEnterJobs: () => enterJobs() } : {})}
            onProfile={enterProfile}
            onPricing={enterPricing}
            faq={landingFaq}
          />

          <LandingSiteFooter
            onOpenLearn={openLearn}
            learnHref={STUDIO_PATH}
            onOpenPlans={enterPlans}
            onOpenAbout={enterAbout}
            onOpenCanvas={openInterviewCanvasTab}
            onNavigate={navigateToAppUrl}
            onOpenCourseMap={() => enterCourseMap()}
            codeStudioHref={CODE_STUDIO_HREF}
            onOpenCodeStudio={openCodeStudio}
            {...(flags.jobs ? { onOpenJobs: () => enterJobs() } : {})}
            {...(flags.memoryLanguage ? { onOpenBigOCity: openBigOCity } : {})}
            {...(flags.rooms ? { onOpenMemoryRooms: openMemoryRooms } : {})}
            {...(flags.mobile ? { onOpenReviewDeck: openSwipe } : {})}
            {...(billingEnabled ? { onOpenPricing: enterPricing } : {})}
            {...(flags.maps ? { onOpenMindMaps: () => enterMindMaps() } : {})}
            {...(flags.certs ? { onOpenCertifications: enterCertifications } : {})}
            {...(routeOpen('memory-alphabet') ? { onOpenMemoryAlphabet: enterMemoryAlphabet } : {})}
            {...(routeOpen('scenes') ? { onOpenSceneBook: () => enterScenes() } : {})}
            {...(routeOpen('problems') ? { onOpenProblems: enterProblems } : {})}
            {...(routeOpen('pattern-verse') ? { onOpenPatternVerse: enterPatternVerse } : {})}
            {...(flags.dojo ? { onOpenDojo: () => enterDojo() } : {})}
            {...(isExperimentsEnabled() ? { onOpenExperiment: enterExperiments } : {})}
            showLearn={flags.learn}
            showPlans={flags.plans}
            showInterview={routeOpen('interview')}
          />
        </div>
      </div>
    </div>
  );
}
