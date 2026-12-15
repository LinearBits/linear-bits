import { Suspense, lazy, useEffect, type ComponentType } from 'react';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { webPageNode } from '@/lib/seo/structuredData';
import { SessionProvider } from './shell/SessionProvider';
import { CompanyOverviewProvider } from './shell/CompanyOverviewProvider';
import { SiteHeader } from './shell/SiteHeader';
import { SiteFooter } from './shell/SiteFooter';
import { Hero } from './sections/Hero';
import { ScrollProgress } from './components/ScrollProgress';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SCROLL_ROOT_ATTR } from './lib/scrollRoot';
import { companySectionFor, scrollToSectionWhenReady } from './lib/deepLink';
import { SiteDisplayProvider, siteDisplayAttrs, useSiteDisplay } from './components/SiteDisplay';
import './styles/companySite.css';

const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })),
);

const Products = lazy(() => import('./sections/Products').then((m) => ({ default: m.Products })));
const HowItWorks = lazy(() =>
  import('./sections/HowItWorks').then((m) => ({ default: m.HowItWorks })),
);
const Pricing = lazy(() => import('./sections/Pricing').then((m) => ({ default: m.Pricing })));
const Faq = lazy(() => import('./sections/Faq').then((m) => ({ default: m.Faq })));
const CallToAction = lazy(() =>
  import('./sections/CallToAction').then((m) => ({ default: m.CallToAction })),
);
const Contact = lazy(() => import('./sections/Contact').then((m) => ({ default: m.Contact })));

function SectionFallback() {
  return <div className="min-h-[12rem]" aria-hidden />;
}

// Ordered page body. Each section is isolated behind its own ErrorBoundary so a
// single failure (a bad API merge, a decorative animation) can never blank the
// rest of the page — it just drops that one section.
const SECTIONS: ComponentType[] = [Products, HowItWorks, Pricing, Faq, CallToAction, Contact];

/**
 * The LinearBits company landing page, served at `/` to signed-out visitors and
 * at `/company` (with `/company/<page>` deep links) to everyone.
 * Consent, feedback and the session come from the host app; this surface owns
 * only its sections, header, footer and command palette.
 */
export default function CompanySitePage() {
  useSeoRoute(
    'home',
    ({ origin, route }) => [
      webPageNode(origin, { path: route.path, name: route.title, description: route.description }),
    ],
    [],
  );
  return (
    <SessionProvider>
      <CompanyOverviewProvider>
        <SiteDisplayProvider>
          <CompanySite />
        </SiteDisplayProvider>
      </CompanyOverviewProvider>
    </SessionProvider>
  );
}

function CompanySite() {
  const display = useSiteDisplay();
  useEffect(() => {
    const section = companySectionFor(window.location.pathname);
    return section ? scrollToSectionWhenReady(section) : undefined;
  }, []);
  return (
    <div
      className="lb-company"
      {...{ [SCROLL_ROOT_ATTR]: '' }}
      {...siteDisplayAttrs(display)}
      data-testid="company-site"
    >
      <ScrollProgress />
      <SiteHeader />
      {/* The app frame already provides <main> and the skip link. */}
      <div id="main">
        <Hero />
        {SECTIONS.map((Section, i) => (
          <ErrorBoundary key={i}>
            <Suspense fallback={<SectionFallback />}>
              <Section />
            </Suspense>
          </ErrorBoundary>
        ))}
      </div>
      <SiteFooter />
      <Suspense fallback={null}>
        <ErrorBoundary>
          <CommandPalette />
        </ErrorBoundary>
      </Suspense>
    </div>
  );
}
