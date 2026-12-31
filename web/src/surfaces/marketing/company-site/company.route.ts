import { defineRoute } from '@linearbits/sdk';
import { PLATFORM_DESCRIPTION, PLATFORM_SUMMARY, PLATFORM_TITLE } from '@/lib/seo/site';

export default defineRoute({
  id: 'company',
  path: '/company',
  label: 'Company',
  title: 'LinearBits company site',
  load: () => import('./CompanySitePage'),
  chrome: { header: false, sidebar: false, tabs: false },
  nested: true,
  redirects: [{ from: '/erp/company', subtree: true }],
  analytics: 'landing',
  seo: {
    index: {
      key: 'company',
      title: PLATFORM_TITLE,
      description: PLATFORM_DESCRIPTION,
      summary: PLATFORM_SUMMARY,
      changefreq: 'weekly',
      priority: 0.9,
      section: 'product',
    },
  },
});
