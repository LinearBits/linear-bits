import { defineRoute } from '@linearbits/sdk';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  LEARN_LANDING_PATH,
  PLATFORM_DESCRIPTION,
  PLATFORM_SUMMARY,
  PLATFORM_TITLE,
} from '@/lib/seo/site';

/**
 * `/` and `/home`: the company site for signed-out visitors at `/`, the platform root for
 * members, and the Learn landing at `/home`.
 */
export default defineRoute({
  id: 'home',
  path: '/home',
  label: 'Home',
  load: () => import('./HomeRoute').then((m) => ({ default: m.HomeRoute })),
  eager: true,
  analytics: 'landing',
  chrome: { sidebar: false, tabs: false, marketing: true },
  seo: {
    index: [
      // The site root is the company platform a signed-out visitor lands on.
      {
        key: 'home',
        path: '/',
        title: PLATFORM_TITLE,
        description: PLATFORM_DESCRIPTION,
        summary: PLATFORM_SUMMARY,
        changefreq: 'weekly',
        priority: 1.0,
        section: 'product',
      },
      // Learn's landing page and its pitch.
      {
        key: 'learn-landing',
        path: LEARN_LANDING_PATH,
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        summary:
          'The product pitch: you solved it once — can you still write it? LinearBits gives every pattern a room, takes the notes away, grades the rebuild in a real editor, and reviews it as the forgetting curve starts to take it.',
        changefreq: 'weekly',
        priority: 0.9,
        section: 'product',
      },
    ],
  },
});
