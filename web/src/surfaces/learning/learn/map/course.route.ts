import { defineRoute } from '@linearbits/sdk';
import { prefetchLearnMapPage } from '@/shell/prefetchRouteChunks';
import { COURSE_MAP_PROMISE, pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'course',
  path: '/learn/map',
  label: 'Map',
  title: 'Course map',
  load: () => prefetchLearnMapPage().then((m) => ({ default: m.LearnMapPage })),
  nested: true,
  flags: { keys: ['learn'], feature: 'Learn' },
  sync: true,
  core: 'learn',
  analytics: 'learning_map',
  seo: {
    index: {
      key: 'learn-map',
      title: pageTitle('Course map'),
      description: COURSE_MAP_PROMISE,
      summary: `The Course map: ${COURSE_MAP_PROMISE}`,
      changefreq: 'weekly',
      priority: 0.7,
      section: 'learn',
    },
  },
  prefetch: { boot: 'map' },
});
