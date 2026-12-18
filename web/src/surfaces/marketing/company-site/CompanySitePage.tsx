import { useEffect } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { webPageNode } from '@/lib/seo/structuredData';
import { LandingShell } from '@/shell/landing/LandingShell';
import { AnimationStudioShowcase } from './showcase/AnimationStudioShowcase';
import { MemoryLanguageShowcase } from './showcase/MemoryLanguageShowcase';
import { PlatformFeatureBento } from './showcase/PlatformFeatureBento';
import { RecallEngineShowcase } from './showcase/RecallEngineShowcase';
import './showcase/landing-art.css';
import { Hero } from './sections/Hero';
import { Products } from './sections/Products';
import { Pricing } from './sections/Pricing';
import { CallToAction } from './sections/CallToAction';
import { companyTargetSection, scrollToSectionWhenReady } from './lib/deepLink';

/**
 * Level 1 Flagship Front Door (`/` and `/company`):
 * Artistic showcase of Memory Language, live step-by-step animations,
 * "Never Forget · Recall in Seconds" FSRS drills, multi-language Code Studio,
 * 7 courses + Tech Prep, and transparent Free/Pro gating.
 */
export default function CompanySitePage() {
  useSeoRoute(
    'home',
    ({ origin, route }) => [
      webPageNode(origin, { path: route.path, name: route.title, description: route.description }),
    ],
    [],
  );

  useEffect(() => {
    let cancelScroll: (() => void) | undefined;
    let previousKey = '';
    const followSection = () => {
      const key = `${window.location.pathname}${window.location.hash}`;
      if (key === previousKey) return;
      previousKey = key;
      cancelScroll?.();
      const section = companyTargetSection(window.location.pathname, window.location.hash);
      cancelScroll = section ? scrollToSectionWhenReady(section) : undefined;
    };
    followSection();
    const unsubscribe = subscribeAppLocation(followSection);
    return () => {
      cancelScroll?.();
      unsubscribe();
    };
  }, []);

  return (
    <LandingShell level={1} pillar="platform" testId="company-site">
      {(viewer) => (
        <>
          <Hero viewer={viewer} />
          <MemoryLanguageShowcase viewer={viewer} />
          <RecallEngineShowcase viewer={viewer} />
          <AnimationStudioShowcase viewer={viewer} />
          <PlatformFeatureBento viewer={viewer} />
          <Products viewer={viewer} />
          <Pricing viewer={viewer} />
          <CallToAction viewer={viewer} />
        </>
      )}
    </LandingShell>
  );
}
