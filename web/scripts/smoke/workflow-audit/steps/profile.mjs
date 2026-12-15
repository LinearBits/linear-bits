import assert from 'node:assert/strict';

const profilePath = '/api/profiles/me';
const accountTab = '#profile-tab-account[aria-selected="true"]';
const supportTab = '#profile-tab-support';
const accountOverview = 'section[aria-label="Account overview"]';

export const step = {
  id: 'profile',
  label: 'profile edit, reload, section links, and account export',
  needs: ['identities'],
  async run(ctx) {
    const { apiRequest, captureRollback, combineRollbackError, identities, nonce } = ctx;
    const { id, display_name: originalName } = identities.free;
    if (!originalName?.trim()) throw new Error('profile workflow requires a restorable name');
    const newName = `Profile QA ${nonce}`;
    let saveAttempted = false;
    let operationError;

    try {
      await verifyProfileBrowser(ctx, id, newName, () => {
        saveAttempted = true;
      });
    } catch (error) {
      operationError = error;
    }

    const rollbackError = await captureRollback(async () => {
      if (!saveAttempted) return;
      await apiRequest('free', profilePath, {
        method: 'PATCH',
        body: { display_name: originalName, expected_profile_id: id },
      });
      const restored = await apiRequest('free', '/api/auth/me');
      assert.equal(restored.body?.display_name, originalName, 'original display name was restored');
    });
    const error = combineRollbackError(operationError, rollbackError, 'profile');
    if (error) throw error;
    return 'saved name survived reload and account export matched the signed-in profile';
  },
};

async function verifyProfileBrowser(ctx, profileId, newName, markSaveAttempted) {
  const {
    browserJson,
    captureJsonDownload,
    clickBrowser,
    clickBrowserByText,
    config,
    installCredential,
    navigateAndAssert,
    setBrowserInput,
    waitForBrowser,
    withAuditedBrowser,
  } = ctx;
  await withAuditedBrowser(async (browser, network) => {
    const reload = () =>
      Promise.all([
        browser.waitFor('Page.loadEventFired', config.timeoutMs),
        browser.send('Page.reload', { ignoreCache: true }),
      ]);
    await installCredential(browser, config.credentials.free);
    await navigateAndAssert(browser, '/profile', { selector: accountTab });
    await clickBrowser(browser, 'button[aria-label="Edit display name"]');
    await setBrowserInput(browser, 'input[aria-label="Display name"]', newName);
    markSaveAttempted();
    await clickBrowser(browser, 'button[aria-label="Save name"]');
    const profileNameVisible = `({ ready: Boolean(document.querySelector('button[aria-label="Edit display name"]')) &&
      document.querySelector(${JSON.stringify(accountOverview)})?.innerText.includes(${JSON.stringify(newName)}) })`;
    await waitForBrowser(browser, 'display name editor saved', profileNameVisible);
    await network.drainAndAssert('display name save');
    await reload();
    await waitForBrowser(browser, 'saved display name after reload', profileNameVisible);
    const current = await browserJson(browser, '/api/auth/me');
    assert.equal(current.body?.id, profileId);
    assert.equal(current.body?.display_name, newName);

    await clickBrowser(browser, supportTab);
    await waitForBrowser(
      browser,
      'support section owns its deep link',
      `({ ready: location.hash === '#support' && Boolean(document.querySelector('#profile-panel-support:not([hidden])')) })`,
    );
    await reload();
    await waitForBrowser(
      browser,
      'support deep link after reload',
      `({ ready: location.hash === '#support' && Boolean(document.querySelector('${supportTab}[aria-selected="true"]')) &&
        document.querySelector('#profile-panel-support')?.innerText.includes('Download my data') })`,
    );
    const exported = await captureJsonDownload(browser, 'linear-bits-export.json', () =>
      clickBrowserByText(browser, '#profile-panel-support button', 'Download my data'),
    );
    assert.equal(exported.data?.profile_id, profileId);
    await network.drainAndAssert('profile support and export');
  });
}
