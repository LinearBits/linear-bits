import { defineRoute } from '@linearbits/sdk';

/**
 * Public credential proof pages at `/verify/{slug}` for recruiters: no learner chrome or
 * catalog sync.
 */
export default defineRoute({
  id: 'verify',
  path: '/verify',
  label: 'Verify credential',
  load: () => import('./VerifyCredentialPage').then((m) => ({ default: m.VerifyCredentialPage })),
  nested: true,
  analytics: 'verification',
  chrome: { header: false, sidebar: false, tabs: false },
  seo: {
    disallow: 'public credential proofs — personal share links',
  },
});
