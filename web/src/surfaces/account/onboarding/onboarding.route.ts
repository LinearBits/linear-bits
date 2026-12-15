import { defineRoute } from '@linearbits/sdk';
import { prefetchOnboardingPage } from '@/shell/prefetchRouteChunks';
import { pageTitle } from '@/lib/seo/site';

/**
 * The guided first-room walk. Top-level and short on purpose: it is the landing hero's CTA
 * target and gets typed and shared, so `/start` beats `/learn/onboarding`. It forwards to
 * Studio, which owns catalog and account sync.
 */
export default defineRoute({
  id: 'onboarding',
  path: '/start',
  label: 'Get started',
  title: 'Get started — walk your first room',
  load: () => prefetchOnboardingPage().then((m) => ({ default: m.OnboardingPage })),
  flags: { keys: ['learn'], feature: 'Learn' },
  core: 'learn',
  analytics: 'onboarding',
  chrome: { header: false, sidebar: false, tabs: false },
  seo: {
    disallow: 'onboarding funnel — interactive, session-scoped',
    noindexTitle: pageTitle('Get started'),
  },
  prefetch: { boot: 'onboarding' },
});
