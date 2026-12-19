import { defineRoute } from '@linearbits/sdk';

/**
 * Pages contributed by installed extensions: `/ext/<pack-id>/...`. The unified `/apps` launcher
 * URL resolves to the Apps & Extensions hub.
 */
export default defineRoute({
  id: 'extension',
  path: '/ext',
  label: 'Extension',
  title: 'Extension page',
  load: () => import('./ExtensionPageEntry'),
  router: true,
  nested: true,
  redirects: [{ from: '/apps', subtree: true }],
  analytics: 'extension',
  seo: {
    disallow: 'extension pages — installed per deployment, not part of the public site',
  },
  commands: [
    {
      id: 'nav:extensions',
      title: 'Open Extensions Hub',
      hint: 'action',
      keywords: ['extensions', 'plugins', 'packs', 'addons', 'modules'],
    },
  ],
});
