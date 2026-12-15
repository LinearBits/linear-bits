import { defineRoute } from '@linearbits/sdk';
import { prefetchPublicProblemsPage } from '@/shell/prefetchRouteChunks';
import { FREE_PROBLEMS_PROMISE, MEMORY_GALLERY_LABEL, pageTitle } from '@/lib/seo/site';

/**
 * The memory gallery. A curated problem's path renders its Memory House room in place, and the
 * walk counts learner progress. The room brings its own catalog provider, so the gallery and
 * statement pages never wait on the full catalog to paint.
 */
export default defineRoute({
  id: 'problems',
  path: '/learn/problems',
  label: MEMORY_GALLERY_LABEL,
  title: MEMORY_GALLERY_LABEL,
  load: () => prefetchPublicProblemsPage().then((m) => ({ default: m.PublicProblemsPage })),
  nested: true,
  flags: { keys: ['learn'], feature: 'Learn' },
  sync: true,
  catalog: false,
  core: 'learn',
  analytics: 'learning_problem',
  nav: { items: ['problems'], navigators: { enterProblems: '' }, learnMode: true },
  seo: {
    index: {
      key: 'learn-problems',
      title: pageTitle(MEMORY_GALLERY_LABEL),
      description: FREE_PROBLEMS_PROMISE,
      summary:
        'Practice interview problems across patterns with reference solutions, visual explanations, and Memory Rooms.',
      changefreq: 'weekly',
      priority: 0.8,
      section: 'learn',
    },
  },
  prefetch: { boot: 'problems' },
});
