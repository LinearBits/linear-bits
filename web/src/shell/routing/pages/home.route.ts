import { defineRoute } from '@linearbits/sdk';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, LEARN_LANDING_PATH } from '@/lib/seo/site';

/**
 * The named home route also accepts legacy /home links. Its public URL is the site root.
 */
export default defineRoute({
  id: 'home',
  path: '/home',
  label: 'Home',
  load: () => import('./HomeRoute').then((m) => ({ default: m.HomeRoute })),
  eager: true,
  redirects: [
    { from: '/why-you-forget' },
    { from: '/spaced-repetition' },
    { from: '/anki-vs-memory-room' },
    { from: '/why-you-blank' },
    { from: '/vs-coding-drills' },
  ],
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: {
      key: 'home',
      path: LEARN_LANDING_PATH,
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      summary: DEFAULT_DESCRIPTION,
      changefreq: 'weekly',
      priority: 1,
      section: 'product',
    },
  },
});
