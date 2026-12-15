import { defineRoute } from '@linearbits/sdk';
import { prefetchScratchPad } from '@/shell/prefetchRouteChunks';

/**
 * The pad aggregates learner-owned state (bookmarks, tags, notes), so account sync must land
 * before it counts anything. Its `scratch` switch hides the page and drawer only; that state
 * keeps syncing. Open on every plan: pads save in this browser, and with the account's learning
 * on Pro (migration 20261122070000).
 */
export default defineRoute({
  id: 'scratch',
  path: '/learn/scratch',
  label: 'My Scratch',
  title: 'My Scratch — bookmarks, tags, and notes',
  load: () => prefetchScratchPad().then((m) => ({ default: m.ScratchPadPage })),
  flags: { keys: ['learn', 'scratch'], feature: 'My Scratch' },
  plan: { feature: 'personalization', wall: false },
  sync: true,
  core: 'learn',
  // Deliberately NOT replay-safe: the pad is wall-to-wall learner prose
  // (scratch note, notes library, personal tags).
  analytics: 'my_scratch',
  chrome: { sidebar: 'immersive' },
  nav: { items: ['scratch'], navigators: { enterScratch: '' }, learnMode: true },
  seo: {
    disallow: 'My Scratch pad — per-account bookmarks, tags, and notes',
  },
  prefetch: { boot: 'scratch' },
});
