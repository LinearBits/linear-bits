import { defineRoute } from '@linearbits/sdk';

/**
 * The company site for signed-in members; signed-out visitors get it at `/`. `/company/<page>`
 * scrolls to a section.
 */
export default defineRoute({
  id: 'company',
  path: '/company',
  label: 'Company',
  title: 'LinearBits company site',
  load: () => import('./CompanySitePage'),
  chrome: { header: false, sidebar: false, tabs: false },
  nested: true,
  redirects: [{ from: '/erp/company', subtree: true }],
  // The members' copy of the signed-out landing.
  analytics: 'landing',
  seo: {
    disallow: "members' copy of the company landing; canonical at /",
  },
});
