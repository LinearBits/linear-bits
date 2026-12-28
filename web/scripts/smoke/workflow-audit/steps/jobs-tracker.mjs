import assert from 'node:assert/strict';

const applications = '/api/jobs/applications';
const tracker = '/jobs/pipeline';
const add =
  'section[aria-label="Get started with the tracker"] button[aria-haspopup="dialog"], button[aria-label="Add application"]';
const form = 'form[aria-label="Add an application from a link"]';
const weeklyGoal = '#settings-weekly-goal';

export const step = {
  id: 'jobs-tracker',
  label: 'Jobs tracker save, account isolation, and settings reload',
  needs: ['identities'],
  async run(ctx) {
    const { apiRequest, captureRollback, combineRollbackError, nonce } = ctx;
    const title = `Tracker QA ${nonce}`;
    let saveAttempted = false;
    let operationError;
    const lookup = async () => {
      const { body } = await apiRequest('free', `${applications}?limit=100`);
      return body.applications.find((item) => item.jobTitle === title);
    };

    try {
      await verifyTrackerBrowser(ctx, title, () => {
        saveAttempted = true;
      });
      const application = await lookup();
      assert.ok(application?.id, 'the browser-created application exists in the API');
      assert.equal(application.status, 'saved');
      assert.equal(application.jobCompany, 'Tracker QA Company');
      await apiRequest('pro', `${applications}/${application.id}`, { expected: 404 });
    } catch (error) {
      operationError = error;
    }

    const rollbackError = await captureRollback(async () => {
      if (!saveAttempted) return;
      const application = await lookup();
      if (!application) return;
      const path = `${applications}/${application.id}`;
      await apiRequest('free', path, { method: 'DELETE', expected: [200, 204] });
      await apiRequest('free', path, { expected: 404 });
    });
    const error = combineRollbackError(operationError, rollbackError, 'Jobs tracker');
    if (error) throw error;
    return 'application survived reload, stayed private, and was removed; weekly target survived reload';
  },
};

async function verifyTrackerBrowser(ctx, title, markSaveAttempted) {
  const {
    clickBrowser,
    config,
    installCredential,
    navigateAndAssert,
    setBrowserInput,
    waitForBrowser,
    withAuditedBrowser,
  } = ctx;
  await withAuditedBrowser(async (browser) => {
    await installCredential(browser, config.credentials.free);
    await navigateAndAssert(browser, tracker, { selector: add, text: 'Pipeline' });
    await clickBrowser(browser, add);
    await waitForBrowser(
      browser,
      'quick add opens',
      `({ ready: Boolean(document.querySelector('${form} input')) })`,
    );
    await setBrowserInput(
      browser,
      `${form} input[id$="-link"]`,
      `https://jobs.example.invalid/${ctx.nonce}`,
    );
    await setBrowserInput(browser, `${form} input[id$="-title"]`, title);
    await setBrowserInput(browser, `${form} input[id$="-company"]`, 'Tracker QA Company');
    markSaveAttempted();
    await clickBrowser(browser, `${form} button[type="submit"]:not(:disabled)`);
    const titleVisible = `({ ready: document.querySelector('main')?.innerText.includes(${JSON.stringify(title)}) && !document.querySelector('${form}') })`;
    await waitForBrowser(browser, 'saved application appears', titleVisible);

    await navigateAndAssert(browser, '/jobs/settings/search', {
      selector: weeklyGoal,
      text: 'Synced between Jobs Home',
    });
    await browser.evaluate(`(() => {
      const select = document.querySelector('${weeklyGoal}');
      select.value = '15';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await Promise.all([
      browser.waitFor('Page.loadEventFired', config.timeoutMs),
      browser.send('Page.reload', { ignoreCache: true }),
    ]);
    await waitForBrowser(
      browser,
      'weekly target persists',
      `({ ready: document.querySelector('${weeklyGoal}')?.value === '15' })`,
    );
    await navigateAndAssert(browser, tracker, { selector: add });
    await waitForBrowser(browser, 'saved application remains visible after reload', titleVisible);
  });
}
