const AUTHENTICATED_SURFACE = /^(?:admin(?:[/?#]|$)|learn\/studio(?:[/?#]|$))/;

function studioSelector(url) {
  if (url.searchParams.get('page') === 'gallery') return '.studio-gallery-body';
  switch (url.searchParams.get('item')) {
    case 'backtracking-pruning':
      return '.lesson-layout';
    case 'n-queens':
      return '[data-testid="problem-studio-book"]';
    case 'backtracking-checkpoint':
      return '.checkpoint-surface';
    default:
      return 'main#main-content[data-route="workspace"][aria-label="Studio"]';
  }
}

export function longSessionRouteContract(route) {
  const url = new URL(route || '/', 'http://web.local/');
  const path = url.pathname.replace(/^\/+/, '');
  if (path === 'admin' || path.startsWith('admin/')) {
    return {
      expectedRoute: 'admin',
      expectedSelector: '.admin-app-shell',
      expectedText: 'Home',
      requiresAuthentication: true,
      forbiddenText: ['Access denied', 'Backend unavailable', 'Admin API unreachable'],
    };
  }
  if (path === 'learn/studio' || path.startsWith('learn/studio/')) {
    return {
      expectedRoute: 'workspace',
      expectedSelector: studioSelector(url),
      expectedText: '',
      requiresAuthentication: true,
      forbiddenText: [],
    };
  }
  return null;
}

export function longSessionRouteFailures(state, contract, { authenticated = false } = {}) {
  if (!contract) return [];
  const failures = [];
  if (contract.requiresAuthentication && !authenticated) {
    failures.push('authenticated smoke credential is required');
  }
  if (!state?.main) failures.push('application main region is missing');
  if (state?.route !== contract.expectedRoute) {
    failures.push(`route is ${state?.route || 'missing'}, want ${contract.expectedRoute}`);
  }
  if (!state?.selectorFound) {
    failures.push(`expected authenticated surface ${contract.expectedSelector}`);
  }
  if (contract.expectedText && !state?.expectedTextFound) {
    failures.push(`expected authenticated text ${JSON.stringify(contract.expectedText)}`);
  }
  if (state?.gateFound) failures.push('authentication or entitlement gate rendered');
  for (const text of state?.forbiddenTextFound ?? []) {
    failures.push(`forbidden gate state rendered: ${text}`);
  }
  return failures;
}

export function loadingFailureIssue(event, route = '') {
  const errorText = String(event?.errorText ?? 'network load failed');
  if (event?.canceled === true || /ERR_(?:ABORTED|CANCELED)|cancelled|canceled/i.test(errorText)) {
    return null;
  }
  return `network load failed on ${route || '/'}: ${errorText}`;
}

export function responseFailureIssue(event, route = '') {
  const status = Number(event?.response?.status);
  if (!Number.isFinite(status) || status < 400) return null;
  const type = String(event?.type ?? 'Other');
  const criticalRoute = AUTHENTICATED_SURFACE.test(route);
  const brokenResource = ['Document', 'Script', 'Stylesheet', 'Image', 'Media', 'Font'].includes(
    type,
  );
  if (status < 500 && !criticalRoute && !brokenResource) return null;
  const url = String(event?.response?.url ?? 'unknown URL');
  return `HTTP ${status} ${type} on ${route || '/'}: ${url}`;
}

export function isExpectedLongSessionRuntimeIssue(kind, route, detail, { localBase = false } = {}) {
  return (
    localBase &&
    kind === 'browser-log' &&
    route === 'profile' &&
    /\/api\/learning-reminders\/preferences\b.*\b404\b/.test(String(detail ?? ''))
  );
}
