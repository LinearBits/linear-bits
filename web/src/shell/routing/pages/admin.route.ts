import { defineRoute } from '@linearbits/sdk';

/**
 * The admin console keeps its own router under `/admin`, so every deeper segment resolves to
 * this page.
 */
export default defineRoute({
  id: 'admin',
  path: '/admin',
  label: 'Admin',
  title: 'Admin console',
  load: () => import('./AdminEntryRoute').then((m) => ({ default: m.AdminEntryRoute })),
  eager: true,
  nested: true,
  analytics: 'admin',
  chrome: { header: false, sidebar: false, tabs: false },
  seo: {
    disallow: 'back-office console — admin-only',
  },
});
