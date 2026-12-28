import { ADMIN_WORKFLOW_MODULES } from '../smoke/learnWorkflowAudit.lib.mjs';

const memberExtras = [
  '/jobs/search',
  '/jobs/companies',
  '/jobs/pipeline',
  '/jobs/pipeline/inbox',
  '/jobs/pipeline/interviews',
  '/jobs/pipeline/interviews/mock',
  '/jobs/pipeline/scheduler',
  '/jobs/resumes',
  '/jobs/apply/ai',
  '/jobs/apply/profile',
  '/jobs/apply/cover-letters',
  '/jobs/apply/templates',
  '/jobs/apply/kits',
  '/jobs/market',
  '/jobs/market/salaries',
  '/jobs/settings',
  '/jobs/private-workspace',
  '/jobs/get-started',
  '/jobs/connect',
  '/jobs/employer',
  '/jobs/employer/jobs',
  '/jobs/employer/candidates',
  '/jobs/employer/inbox',
  '/jobs/employer/settings',
  '/jobs/work-search',
  '/jobs/pipeline/network',
  '/learn/memory',
  '/learn/memory/palaces',
  '/learn/memory/city',
  '/learn/memory/city/rooms',
  '/erp/course-workbench',
  '/erp/animation-hub',
  '/erp/article-studio',
  '/erp/rooms-studio',
  '/erp/dev-tools',
  '/erp/docs',
  '/games',
  '/jobs/resume-parser',
];

const publicExtras = [
  '/',
  '/jobs/search',
  '/jobs/legal/browser-extension-privacy',
  '/jobs/support/browser-extension',
  '/erp/site',
  '/erp/welcome',
  '/erp/product',
  '/erp/features',
  '/erp/pricing',
  '/erp/solutions/retail',
  '/erp/legal/privacy',
  '/erp/legal/terms',
  '/book/missing',
  '/verify/missing',
];

const memberRoots = new Set([
  '/start',
  '/profile',
  '/calendly',
  '/book',
  '/manage',
  '/interviews',
  '/interview',
  '/experiments',
  '/jobs',
  '/erp',
  '/ext',
]);

export function scrollRouteInventory({ routeSource, role = 'public', admin = false, missingPath }) {
  if (admin)
    return [
      ...new Set([
        '/admin',
        '/admin/overview',
        ...ADMIN_WORKFLOW_MODULES.map(({ path }) => `/admin/${path}`),
      ]),
    ];
  const declared = Array.from(
    routeSource.matchAll(/segment:\s*'([^']+)'/g),
    (match) => `/${match[1]}`,
  );
  if (role !== 'public')
    return [
      ...new Set([
        ...declared.filter(
          (path) => path === '/learn' || path.startsWith('/learn/') || memberRoots.has(path),
        ),
        ...memberExtras,
      ]),
    ];
  return [...new Set(['/', ...declared, ...publicExtras, ...(missingPath ? [missingPath] : [])])];
}
