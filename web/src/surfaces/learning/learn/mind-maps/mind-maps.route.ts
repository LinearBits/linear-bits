import { defineRoute } from '@linearbits/sdk';
import { prefetchMindMapsPage } from '@/shell/prefetchRouteChunks';
import { MIND_MAPS_PROMISE, pageTitle } from '@/lib/seo/site';

export default defineRoute({
  id: 'mind-maps',
  path: '/learn/mind-maps',
  label: 'Mind maps',
  title: 'Mind map deck — one memory model per topic',
  load: () => prefetchMindMapsPage().then((m) => ({ default: m.MindMapsPage })),
  catalog: true,
  nested: true,
  redirects: [{ from: '/experiments/mind-map-atlas', subtree: true }],
  flags: { keys: ['learn', 'mind_maps'], feature: 'Mind maps' },
  core: 'learn',
  analytics: 'learning_map',
  chrome: { sidebar: 'immersive' },
  nav: { items: ['mind-maps'] },
  seo: {
    index: {
      key: 'learn-mind-maps',
      title: pageTitle('Mind maps'),
      description: MIND_MAPS_PROMISE,
      summary: `Mind maps: ${MIND_MAPS_PROMISE}`,
      changefreq: 'weekly',
      priority: 0.7,
      section: 'learn',
    },
  },
  prefetch: { boot: 'mind-maps' },
});
