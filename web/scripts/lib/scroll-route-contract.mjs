const interiors = {
  '/learn/plans': {
    selector: '.plans-hub__empty, .plans-hub__queue-list, .plan-detail__body',
    description: 'Practice queue with a settled empty state or sessions, or an opened practice set',
  },
  '/jobs': {
    selector:
      '.jobs-home [aria-labelledby="jobs-home-your-search"] [aria-label="Job search summary"]',
    description: 'Signed-in Jobs dashboard with a loaded search summary',
  },
  '/profile': {
    selector: '.profile-identity[aria-label="Account overview"]',
    description: 'Signed-in account overview',
  },
};

export function expectedScrollInterior(pathname, role, admin = false) {
  if (role !== 'free' && role !== 'pro') return null;
  if (typeof pathname !== 'string') return null;
  const path = pathname.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  if (path === '/admin/users') {
    return admin
      ? {
          selector: '.admin-users-page[data-admin-workbench-state="ready"]',
          description: 'Accounts workbench after its account query settles successfully',
        }
      : null;
  }
  if (path === '/learn' && role === 'pro') {
    return {
      selector: '.learning-dashboard-body .lw__stat',
      description: 'Pro learning dashboard with rendered widget summaries',
    };
  }
  return interiors[path] ?? null;
}
