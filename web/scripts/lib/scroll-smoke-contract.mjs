export function classifyScrollCoverage(
  { redirected, accessGate, unavailable, missing, error, loading, interiorReady },
  authenticated,
) {
  if (redirected) return 'redirect';
  if (missing) return 'not-found';
  if (unavailable) return 'unavailable';
  if (accessGate) return 'access-gate';
  if (error) return 'error-state';
  if (loading) return 'loading';
  return authenticated
    ? interiorReady
      ? 'authenticated-interior'
      : 'authenticated-shell'
    : 'public-content';
}

export function assertScrollGeometry(page) {
  if (page.documentOverflow.some((value) => value > 1))
    throw new Error(`Document overflow: ${page.documentOverflow.join('×')}px`);
  if (
    page.rootScroll.some((value) => Math.abs(value) > 1) ||
    Math.abs(page.viewportTop) > 1 ||
    Math.abs(page.rootTop) > 1 ||
    Math.abs(page.visualPageTop) > 1
  )
    throw new Error('The app viewport is displaced');
  if (page.collapsedScrollers?.length)
    throw new Error(`Collapsed scroll area: ${page.collapsedScrollers.join(', ')}`);
  if (page.unownedOverflow > 2)
    throw new Error(
      `Main content extends ${page.unownedOverflow}px below the viewport without a scroll container`,
    );
}

export function assertScrollAdmin(identity, required, expectedRole) {
  if (required && identity?.body?.is_admin !== true) {
    throw new Error('The scrolling session does not have the required existing admin access.');
  }
  if (expectedRole && (!required || identity?.body?.admin_role !== expectedRole)) {
    throw new Error('The scrolling session does not have the required existing admin role.');
  }
}

export function summarizeScrollResults(results) {
  const summary = {
    passed: 0,
    failed: 0,
    coverage: {},
    interactions: {},
    interactionsByCoverage: {},
  };
  for (const result of results) {
    if (result.status !== 'passed') {
      summary.failed += 1;
      continue;
    }
    summary.passed += 1;
    summary.coverage[result.coverage] = (summary.coverage[result.coverage] || 0) + 1;
    for (const interaction of result.interactions || []) {
      summary.interactions[interaction] = (summary.interactions[interaction] || 0) + 1;
      const bucket = (summary.interactionsByCoverage[result.coverage] ||= {});
      bucket[interaction] = (bucket[interaction] || 0) + 1;
    }
  }
  return summary;
}
