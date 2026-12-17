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
 * The company site at `/` and the Learn landing at `/home`.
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
    disallow: [
      { path: '/why-you-forget', reason: 'Retired essay route redirecting to /home' },
      { path: '/spaced-repetition', reason: 'Retired essay route redirecting to /home' },
      { path: '/anki-vs-memory-room', reason: 'Retired essay route redirecting to /home' },
      { path: '/why-you-blank', reason: 'Retired essay route redirecting to /home' },
      { path: '/vs-coding-drills', reason: 'Retired essay route redirecting to /home' },
    ],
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
        summary: DEFAULT_DESCRIPTION,
        changefreq: 'weekly',
        priority: 0.9,
        section: 'product',
      },
    ],
  },
});
