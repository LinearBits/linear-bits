/**
 * Everything a signed-out visitor can reach, including the failure paths.
 *
 * The value here is in what must NOT happen: a wrong password must not mint a
 * session, `forgot-password` must not confirm whether an address exists, and
 * saving a timed assessment must require an account even when starting one
 * is free. It needs no identities because the point is the absence of one.
 */
export const step = {
  id: 'public',
  label: 'public authentication, recovery failures, public rooms, and paid gates',
  needs: [],
  async run(ctx) {
    await verifyPublicWorkflows(ctx);
    return 'browser and API failure paths';
  },
};

async function verifyPublicWorkflows({
  apiRequest,
  browserJson,
  clickBrowser,
  config,
  endpoint,
  navigateAndAssert,
  nonce,
  noteMarker,
  setBrowserInput,
  setBrowserInputAt,
  waitForBrowser,
  withAuditedBrowser,
}) {
  await apiRequest('public', '/api/auth/login', {
    method: 'POST',
    body: { identifier: `${noteMarker}@invalid.example`, password: 'invalid-workflow-password' },
    expected: [400, 401],
  });
  const recovery = await apiRequest('public', '/api/auth/forgot-password', {
    method: 'POST',
    body: { email: 'not-an-email' },
    expected: 200,
  });
  if (!/if an account exists/i.test(recovery.body?.message ?? '') || recovery.body?.token) {
    throw new Error('forgot-password did not return the generic non-enumerating response');
  }
  await apiRequest('public', '/api/auth/reset-password', {
    method: 'POST',
    body: { token: `invalid-${nonce}`, password: 'invalid-workflow-password' },
    expected: [400, 401, 404],
  });
  await apiRequest('public', '/api/learning/premium-operations/timed-assessments/authorize', {
    method: 'POST',
    expected: 200,
  });
  await apiRequest('public', '/api/learning/premium-operations/timed-assessments/grade', {
    method: 'POST',
    expected: 401,
  });
  await apiRequest('public', '/api/admin/metrics', { expected: [401, 403] });

  await withAuditedBrowser(async (browser, network) => {
    await navigateAndAssert(browser, '/', {
      selector: 'main#main-content[data-route="home"]',
    });
    await navigateAndAssert(browser, '/pricing', {
      selector: 'main#main-content[data-route="pricing"]',
    });
    await navigateAndAssert(browser, '/start', { selector: '[aria-label="Progress"]' });
    await navigateAndAssert(browser, '/reset-password', { selector: 'input[type="email"]' });
    await setBrowserInput(browser, 'input[type="email"]', `${noteMarker}@invalid.example`);
    await clickBrowser(browser, 'form:has(input[type="email"]) button[type="submit"]');
    await waitForBrowser(
      browser,
      'recovery request confirmation',
      `(() => {
        const body = document.body?.innerText ?? '';
        return {
          ready: body.includes('Check your email') && body.includes('If an account exists'),
          detail: body.slice(0, 240),
        };
      })()`,
    );
    await network.drainAndAssert('public recovery request');

    await navigateAndAssert(browser, `/reset-password?token=invalid-${nonce}`, {
      selector: 'input[autocomplete="new-password"]',
    });
    const passwordInputs = 'input[autocomplete="new-password"]';
    await setBrowserInputAt(browser, passwordInputs, 0, 'invalid-workflow-password');
    await setBrowserInputAt(browser, passwordInputs, 1, 'invalid-workflow-password');
    network.expectHttp({
      pathname: '/api/auth/reset-password',
      method: 'POST',
      statuses: [400, 401, 404],
    });
    await clickBrowser(browser, `form:has(${passwordInputs}) button[type="submit"]`);
    await waitForBrowser(
      browser,
      'invalid reset-token failure',
      `(() => {
        const alert = document.querySelector('[role="alert"]');
        return {
          ready: /invalid|expired/i.test(alert?.textContent ?? ''),
          detail: alert?.textContent ?? '',
        };
      })()`,
    );
    await network.drainAndAssert('public invalid reset token');
    await clickBrowser(browser, '[role="alert"] button');
    await waitForBrowser(
      browser,
      'recovery fallback after invalid token',
      `({ ready: Boolean(document.querySelector('input[type="email"]')) })`,
    );
    await network.drainAndAssert('public invalid-token recovery fallback');

    await navigateAndAssert(browser, '/learn/memory/rooms#p/two-sum-sorted', {
      selector: '[data-testid="memory-rooms-page"]',
      text: 'Two Sum II - Input Array Is Sorted',
    });
    await waitForBrowser(
      browser,
      'problem deep link keeps its Memory House room URL',
      `({ ready: location.pathname === '/learn/memory/rooms' })`,
    );
    await navigateAndAssert(browser, '/learn/memory', {
      selector: '[data-testid="memory-hub-page"]',
    });
    await navigateAndAssert(browser, '/learn/memory/worlds', {
      selector: '[data-testid="memory-hub-page"]',
    });
    await navigateAndAssert(browser, '/learn/memory/recall', {
      selector: '[data-testid="memory-hub-page"]',
    });

    await browser.navigate(endpoint(config.appUrl, '/?auth=login').href, config.timeoutMs);
    // Sign-in leads with Google; the email form sits behind "More sign-in
    // options" (expanded here) unless Google sign-in is off.
    await waitForBrowser(
      browser,
      'login form',
      `(() => {
        document.querySelector('[data-testid="auth-more-options"][aria-expanded="false"]')?.click();
        return { ready: Boolean(document.querySelector('input[autocomplete="username"]') && document.querySelector('input[autocomplete="current-password"]')) };
      })()`,
    );
    await setBrowserInput(
      browser,
      'input[autocomplete="username"]',
      `${noteMarker}@invalid.example`,
    );
    await setBrowserInput(
      browser,
      'input[autocomplete="current-password"]',
      'invalid-workflow-password',
    );
    network.expectHttp({ pathname: '/api/auth/login', method: 'POST', statuses: [400, 401] });
    await clickBrowser(browser, 'form:has(input[autocomplete="username"]) button[type="submit"]');
    await waitForBrowser(
      browser,
      'login failure',
      `(() => {
        const alert = document.querySelector('[role="alert"]');
        return { ready: Boolean(alert?.textContent?.trim()), detail: alert?.textContent ?? '' };
      })()`,
    );
    network.allowHttp({ pathname: '/api/auth/me', method: 'GET', statuses: [401] });
    const me = await browserJson(browser, '/api/auth/me');
    if (me.body?.id && me.body?.is_anonymous !== true) {
      throw new Error('failed login created an authenticated browser session');
    }
    await network.drainAndAssert('public login failure');
  });
}
