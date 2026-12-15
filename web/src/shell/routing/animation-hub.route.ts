import { defineRoute } from '@linearbits/sdk';

/**
 * The hub edits the in-repo animation packages: an operator tool, not a learner surface, so the
 * flag alone is not enough.
 */
export default defineRoute({
  id: 'animation-hub',
  path: '/learn/animation-hub',
  label: 'Animation Hub',
  load: () => import('./AnimationHubRoute').then((m) => ({ default: m.AnimationHubRoute })),
  flags: { keys: ['learn', 'animation_hub'], feature: 'Animation Hub' },
  access: 'admin',
  core: 'learn',
  analytics: 'animation_hub',
  chrome: { sidebar: 'immersive' },
  nav: { items: ['animation-hub'], navigators: { enterAnimationHub: '' } },
  seo: {
    disallow: 'admin-only animation editor; 404s for learners',
  },
});
