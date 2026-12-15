import {
  buildLocalImageWarmupExpression,
  listField,
  WORKFLOW_READ_ITEM_ID,
} from '../../learnWorkflowAudit.lib.mjs';

const LOCAL_NOTICE_ASSET_PATHS = Object.freeze([
  '/assets/bg-notice-dark.svg',
  '/assets/bg-notice-light.svg',
]);
const REVIEW_START_SELECTOR =
  'button[aria-label^="Reviews due"], .app-sidebar__reviews > button[data-sidebar-destination]';

/**
 * Drive the Pro learner surfaces, then reload in a second cold browser and
 * assert every seeded row came back.
 *
 * This is the step that needs `seed`: it grades a review, answers a checkpoint,
 * and opens a Game Dojo against state the seed step wrote, then throws the
 * browser away and re-reads notes, reads, progress, reviews, mistakes, and the
 * plan through a fresh session. Running it alone would assert on an empty
 * profile and pass.
 */
export const step = {
  id: 'free-cold-reload',
  label: 'Pro cold-reload persistence and offline recovery',
  needs: ['seed'],
  async run(ctx) {
    await verifyProBrowserAndColdReload(ctx);
    return 'fresh browser and recovered network';
  },
};

function assertProSnapshot(snapshot, { mutable, noteMarker }) {
  const note = listField(snapshot.notes.body, 'notes').find(
    (row) => row.itemId === 'binary-search' && row.kind === 'note',
  );
  if (note?.body !== noteMarker) throw new Error('note did not survive the cold browser session');
  if (
    !listField(snapshot.reads.body, 'reads').some((row) => row.itemId === WORKFLOW_READ_ITEM_ID)
  ) {
    throw new Error('reading completion did not survive the cold browser session');
  }
  if (
    !listField(snapshot.progress.body, 'problems').some((row) => row.problemId === 'binary-search')
  ) {
    throw new Error('problem progress did not survive the cold browser session');
  }
  if (!listField(snapshot.reviews.body, 'cards').some((row) => row.problemId === 'binary-search')) {
    throw new Error('FSRS review did not survive the cold browser session');
  }
  if (
    !listField(snapshot.mistakes.body, 'mistakes').some((row) => row.problemId === 'binary-search')
  ) {
    throw new Error('quiz mistake did not survive the cold browser session');
  }
  if (snapshot.plan.status !== 200 || snapshot.plan.body?.id !== mutable.planId) {
    throw new Error('study plan did not survive the cold browser session');
  }
}

async function verifyProBrowserAndColdReload({
  apiRequest,
  browserJson,
  clickBrowser,
  clickBrowserByText,
  config,
  delay,
  installCredential,
  mutable,
  navigateAndAssert,
  noteMarker,
  waitForBrowser,
  withAuditedBrowser,
}) {
  const printable = await apiRequest(
    'free',
    '/api/learning/premium-operations/printable-packs/authorize',
    {
      method: 'POST',
    },
  );
  if (printable.body?.authorized !== true || printable.body?.operation !== 'printable-packs') {
    throw new Error('Free printable packs did not return their authorization contract');
  }
  await apiRequest('pro', '/api/learning/premium-operations/timed-assessments/authorize', {
    method: 'POST',
    expected: 200,
  });

  await withAuditedBrowser(async (browser, network) => {
    await installCredential(browser, config.credentials.pro);
    await browser.send('Network.setCacheDisabled', { cacheDisabled: true });
    await navigateAndAssert(browser, '/learn/plans', {
      selector: 'main#main-content[data-route="plans"]',
      text: 'Free Practice Plan',
    });
    const reviewInDrawer = await browser.evaluate(
      `!document.querySelector(${JSON.stringify(REVIEW_START_SELECTOR)})`,
    );
    if (reviewInDrawer) {
      const present = (selector) =>
        browser.evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
      // Below 768px the header opens the unified rail with Learn's section; from 768px
      // to 1023px the rail starts collapsed and hides that section until expanded.
      const workspaceNavigation = 'button[aria-label="Open workspace navigation"]';
      const railToggle = 'button[data-erp-rail-toggle][aria-label="Expand the sidebar"]';
      const courseShelf = 'button[aria-label="Open course shelf"]';
      if (await present(workspaceNavigation)) {
        await clickBrowser(browser, workspaceNavigation);
      } else if (await present(railToggle)) {
        await clickBrowser(browser, railToggle);
      } else if (await present(courseShelf)) {
        await clickBrowser(browser, courseShelf);
      } else {
        await clickBrowser(browser, 'button[aria-label="Open navigation menu"]');
        await clickBrowserByText(
          browser,
          '#app-header-mobile-drawer button',
          'Browse course shelf & topics',
        );
      }
    }
    await waitForBrowser(
      browser,
      'Pro review action',
      `(() => {
        const button = document.querySelector(${JSON.stringify(REVIEW_START_SELECTOR)});
        return {
          ready: button instanceof HTMLButtonElement && !button.disabled,
          detail: button instanceof HTMLButtonElement ? 'disabled=' + button.disabled : 'missing',
        };
      })()`,
    );
    const reviewBefore = await browserJson(browser, '/api/reviews');
    if (reviewBefore.status !== 200) {
      throw new Error(`Pro review preflight answered HTTP ${reviewBefore.status}`);
    }
    const beforeCard = (reviewBefore.body?.cards ?? []).find(
      (card) => card.problemId === 'binary-search',
    );
    if (!beforeCard) throw new Error('seeded Pro review card is missing');
    await clickBrowser(browser, REVIEW_START_SELECTOR);
    await waitForBrowser(
      browser,
      'Pro due-review bar',
      `(() => {
        const ready = Boolean(document.querySelector('[aria-label="Due review"]'));
        const body = document.body?.innerText?.replace(/\\s+/g, ' ').trim() ?? '';
        return {
          ready,
          detail: 'url=' + location.pathname + location.search + ', body=' + body.slice(0, 360),
        };
      })()`,
    );
    await clickBrowserByText(browser, '[aria-label="Due review"] button', 'Reveal answer');
    await waitForBrowser(
      browser,
      'Pro review grades',
      `(() => {
        const grade = [...document.querySelectorAll('[aria-label="Grade recall"] button')]
          .find((button) => button.textContent?.trim() === 'Hard');
        return { ready: grade instanceof HTMLButtonElement && !grade.disabled,
          detail: grade instanceof HTMLButtonElement ? 'disabled=' + grade.disabled : 'missing' };
      })()`,
    );
    await clickBrowserByText(browser, '[aria-label="Grade recall"] button', 'Hard');
    const reviewDeadline = Date.now() + config.timeoutMs;
    let reviewChanged = false;
    do {
      const reviewAfter = await browserJson(browser, '/api/reviews');
      const afterCard = (reviewAfter.body?.cards ?? []).find(
        (card) => card.problemId === 'binary-search',
      );
      reviewChanged =
        reviewAfter.status === 200 &&
        Boolean(afterCard) &&
        JSON.stringify(beforeCard) !== JSON.stringify(afterCard);
      if (reviewChanged) break;
      await delay(100);
    } while (Date.now() < reviewDeadline);
    if (!reviewChanged) {
      throw new Error('Pro FSRS grade did not change the seeded review card');
    }
    const gradeError = await browser.evaluate(
      `document.querySelector('[aria-label="Due review"] [role="alert"]')?.textContent ?? ''`,
    );
    if (gradeError) throw new Error(`Pro FSRS grade showed an error: ${gradeError}`);
    await network.drainAndAssert('Pro FSRS review action');

    await navigateAndAssert(browser, '/learn/studio?item=backtracking-checkpoint', {
      selector: '.checkpoint-choice input[type="radio"]',
    });
    await clickBrowser(browser, '.checkpoint-choice input[type="radio"]');
    const quizState = await waitForBrowser(
      browser,
      'Pro checkpoint answer',
      `(() => {
        const selected = document.querySelector('.checkpoint-choice input[type="radio"]:checked');
        const progress = document.querySelector(
          '[role="progressbar"][aria-label="Checkpoint progress"]',
        );
        return {
          ready: Boolean(selected) && Number(progress?.getAttribute('aria-valuenow')) === 1,
          detail: 'selected=' + Boolean(selected) + ', progress=' + progress?.getAttribute('aria-valuenow'),
        };
      })()`,
    );
    if (!quizState.ready) throw new Error('Pro checkpoint answer was not retained in the UI');
    await network.drainAndAssert('Pro quiz answer action');

    await navigateAndAssert(browser, '/learn/dojo', {
      selector: 'main#main-content[data-route="dojo"]',
    });
    await waitForBrowser(
      browser,
      'Pro Binary Search Game Dojo launcher',
      `({ ready: Boolean(document.querySelector('[aria-label="Open Bisect"]')) })`,
    );
    await clickBrowser(browser, '[aria-label="Open Bisect"]');
    await waitForBrowser(
      browser,
      'Pro Binary Search Game Dojo',
      `(() => ({
        ready: location.hash.startsWith('#g/binary-search/') &&
          Boolean(document.querySelector('[data-testid="dojo-dialog"] .dojo-dialog--game')),
        detail: 'hash=' + location.hash + ', dialog=' +
          (document.querySelector('[data-testid="dojo-dialog"]')?.className ?? 'missing'),
      }))()`,
    );
    await clickBrowser(browser, '[data-testid="dojo-dialog"] [aria-label="Close dojo"]');
    await waitForBrowser(
      browser,
      'Pro Game Dojo close',
      `({ ready: !document.querySelector('[data-testid="dojo-dialog"]') })`,
    );
    await network.drainAndAssert('Pro Game Dojo open and close');

    await navigateAndAssert(browser, '/learn/studio?item=binary-search&focus=problem&tab=run', {
      selector: '[aria-label="Run controls"]',
    });
  });

  await withAuditedBrowser(async (browser, network) => {
    await installCredential(browser, config.credentials.pro);
    await browser.send('Network.setCacheDisabled', { cacheDisabled: true });
    await navigateAndAssert(browser, `/learn/studio?item=${WORKFLOW_READ_ITEM_ID}`, {
      selector: 'button.lesson-topbar__complete[aria-pressed="true"]',
    });
    await navigateAndAssert(browser, '/learn', {
      selector: 'main#main-content[data-route="learn"]',
      anyText: ['Your notes', 'My Learning'],
    });
    const snapshot = {
      notes: await browserJson(browser, '/api/notes'),
      reads: await browserJson(browser, '/api/reads'),
      progress: await browserJson(browser, '/api/progress'),
      reviews: await browserJson(browser, '/api/reviews'),
      mistakes: await browserJson(browser, '/api/progress/mistakes?limit=50'),
      plan: await browserJson(browser, `/api/prep-plans/${encodeURIComponent(mutable.planId)}`),
    };
    for (const [name, result] of Object.entries(snapshot)) {
      if (result.status !== 200)
        throw new Error(`${name} cold fetch answered HTTP ${result.status}`);
    }
    assertProSnapshot(snapshot, { mutable, noteMarker });

    await browser.evaluate(`(() => {
      for (const pathname of ['/assets/bg-notice-dark.svg', '/assets/bg-notice-light.svg']) {
        const image = document.createElement('img');
        image.src = pathname;
        image.hidden = true;
        image.dataset.learnWorkflowAssetWarmup = '';
        document.body.append(image);
      }
    })()`);
    await waitForBrowser(
      browser,
      'Pro local notice artwork',
      buildLocalImageWarmupExpression(LOCAL_NOTICE_ASSET_PATHS),
    );
    await network.drainAndAssert('Pro online asset warmup');

    await browser.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
      connectionType: 'none',
    });
    network.expectLoadingFailure({
      pathname: '/api/notes',
      method: 'GET',
      errorTexts: ['net::ERR_INTERNET_DISCONNECTED'],
    });
    const offline = await browserJson(browser, '/api/notes');
    if (offline.status !== 0)
      throw new Error(`offline API request unexpectedly answered HTTP ${offline.status}`);
    await browser.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
      connectionType: 'wifi',
    });
    const recovered = await browserJson(browser, '/api/notes');
    if (recovered.status !== 200)
      throw new Error(`online recovery answered HTTP ${recovered.status}`);
    assertProSnapshot({ ...snapshot, notes: recovered }, { mutable, noteMarker });
    await network.drainAndAssert('Pro offline recovery');
    await navigateAndAssert(browser, '/learn/studio?item=binary-search&focus=problem&tab=run', {
      selector: '[aria-label="Run controls"]',
    });
  });
}
