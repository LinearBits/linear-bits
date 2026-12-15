import { defineRoute } from '@linearbits/sdk';
import { SCENE_BOOK_PROMISE, pageTitle } from '@/lib/seo/site';

/**
 * Problem Scenes in Billing Catalog → Pro features: open while the Free plan has it.
 */
export default defineRoute({
  id: 'scenes',
  path: '/learn/scenes',
  label: 'Scene Book',
  load: () => import('./SceneBookPage').then((m) => ({ default: m.SceneBookPage })),
  flags: { keys: ['learn', 'scenes'], feature: 'Scene Book' },
  plan: 'problem_scenes',
  core: 'learn',
  analytics: 'memory_scenes',
  chrome: { sidebar: 'immersive' },
  nav: { items: ['scenes'] },
  seo: {
    index: {
      key: 'learn-scenes',
      title: pageTitle('Scene Book'),
      description: SCENE_BOOK_PROMISE,
      summary:
        'The Scene Book is the public pattern atlas: every published problem’s memory scene as a spread you can turn, free for everyone.',
      changefreq: 'weekly',
      priority: 0.7,
      section: 'learn',
    },
  },
  prefetch: { boot: 'scenes' },
});
