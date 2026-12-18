import { useEffect } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { webPageNode } from '@/lib/seo/structuredData';
import { LandingShell } from '@/shell/landing/LandingShell';
import { Hero } from './sections/Hero';
import { Products } from './sections/Products';
import { Pricing } from './sections/Pricing';
import { CallToAction } from './sections/CallToAction';
import { companyTargetSection, scrollToSectionWhenReady } from './lib/deepLink';

/**
 * Level 1 Platform Front Door (`/` and `/company`):
 * Showcases all three pillars in priority order (1. Learn & Never Forget,
 * 2. Linear Jobs, 3. Open Linear ERP) inside the unified LandingShell with
 * interactive live-feedback previews and strict session/plan gating.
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
          <Products viewer={viewer} />
          <Pricing viewer={viewer} />
          <CallToAction viewer={viewer} />
        </>
      )}
    </LandingShell>
  );
}
