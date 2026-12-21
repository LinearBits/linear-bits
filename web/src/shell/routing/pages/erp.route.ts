import { defineRoute } from '@linearbits/sdk';

/**
 * Linear ERP (ERP suite), sealed like Jobs: every `@erp/**` module loads through this one lazy
 * edge. Not gated: `/erp` is the unified shell, and the derived `erp` flag (runtime mounted)
 * gates its company screens from inside the ERP router. Invitation mail sent before ERP moved
 * under `/erp` links the site root.
 */
export default defineRoute({
  id: 'erp',
  path: '/erp',
  label: 'Linear ERP',
  load: () => import('@erp/ErpApp').then((m) => ({ default: m.ErpApp })),
  router: true,
  nested: true,
  redirects: [{ from: '/accept-invite', to: '/accept-invite', subtree: true }],
  analytics: 'erp',
  chrome: { sidebar: 'rail', tabs: false },
  prefetch: { boot: 'erp' },
  nav: { items: ['erp'], navigators: { enterErp: '' } },
  seo: {
    disallow: 'Linear ERP — signed-in tenant workspaces',
  },
});
