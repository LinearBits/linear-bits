import { defineRoute } from '@linearbits/sdk';

/**
 * Where a company admin runs the plan, and where Stripe checkout returns. It stays
 * reachable while the billing flag is off: a paying company must still get in.
 */
export default defineRoute({
  id: 'enterprise-manage',
  path: '/enterprise/manage',
  label: 'Company plan',
  title: 'Company plan',
  load: () => import('./CompanyPlanPage').then((m) => ({ default: m.CompanyPlanPage })),
  analytics: 'enterprise_manage',
  nav: { navigators: { enterCompanyPlan: '' } },
  seo: {
    disallow: 'company plan administration — per-account data',
  },
});
