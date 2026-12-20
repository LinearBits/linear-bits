import { FREE_PRACTICE_ITEM_IDS } from '../../../../src/lib/freePracticeContract.ts';
import { buildReferenceDraftFixture } from '../../learnWorkflowReferenceFixture.ts';
import {
  findProWorkflowDraft,
  listField,
  matchesWorkflowDraft,
} from '../../learnWorkflowAudit.lib.mjs';

/**
 * The paid depth tools, driven as a Pro learner drives them.
 *
 * Every assertion here is about a surface a Free session is refused: the Run
 * Studio editor seeded with the reference solution, the Debug workspace that
 * must not render locked, the timed assessment whose local result must NOT
 * appear among trusted checkpoint results, and the project JSON export. It
 * needs `identities` because that step is what proves the Pro credential
 * actually resolves to a Pro plan rather than to a silently downgraded one.
 */
export const step = {
  id: 'pro',
  label: 'Pro Run Studio, debug trace, assessment, and export surfaces',
  needs: ['identities'],
  async run(ctx) {
    if (ctx.identities?.pro?.is_test !== true) {
      throw new Error('Pro workflow requires a disposable test profile');
    }
    await verifyProWorkflows(ctx);
    return 'runner UI and paid depth tools';
  },
};

async function verifyProWorkflows({
  apiRequest,
  captureJsonProjectDownload,
  clickBrowser,
  clickBrowserByText,
  config,
  installCredential,
  mutable,
  navigateAndAssert,
  waitForBrowser,
  withAuditedBrowser,
}) {
  for (const operation of ['printable-packs', 'timed-assessments']) {
    const auth = await apiRequest(
      'pro',
      `/api/learning/premium-operations/${operation}/authorize`,
      { method: 'POST' },
    );
    if (auth.body?.authorized !== true || auth.body?.operation !== operation) {
      throw new Error(`${operation} did not return its authorization contract`);
    }
  }
  const problem = await apiRequest('pro', '/api/content/problems/binary-search');
  const referenceFixture = buildReferenceDraftFixture('binary-search', {
    solutions: listField(problem.body, 'solutions'),
  });
  if (await findProWorkflowDraft(apiRequest, referenceFixture.draft)) {
    throw new Error('disposable Pro profile already contains the Run Studio workflow draft');
  }
  const draft = { ...referenceFixture.draft, updatedAt: new Date().toISOString() };
  mutable.proRunDraft = draft;
  await apiRequest('pro', '/api/drafts', {
    method: 'PUT',
    body: { drafts: [draft] },
  });
  if (!matchesWorkflowDraft(await findProWorkflowDraft(apiRequest, draft), draft)) {
    throw new Error('Pro workflow draft did not match after reading it back');
  }
  const proPlan = await apiRequest('pro', '/api/prep-plans', {
    method: 'POST',
    body: {
      origin: 'template',
      sourceTemplateId: 'free-practice',
      itemIds: FREE_PRACTICE_ITEM_IDS.slice(0, 4),
    },
  });
  mutable.proPlanId = proPlan.body?.id;
  if (!mutable.proPlanId || proPlan.body.title !== 'Free Practice Plan') {
    throw new Error('Pro timed-assessment plan creation returned an incomplete template plan');
  }
  const assessmentId = `mock:${mutable.proPlanId}`;

  await withAuditedBrowser(async (browser, network) => {
    await installCredential(browser, config.credentials.pro);
    await browser.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        if (location.origin !== ${JSON.stringify(config.appUrl.origin)}) return;
        for (const [key, value] of ${JSON.stringify(referenceFixture.storageEntries)}) {
          localStorage.setItem(key, value);
        }
      })();`,
    });
    await navigateAndAssert(browser, '/learn/studio?item=binary-search&focus=problem&tab=run', {
      selector: '[aria-label^="Run code"]',
    });
    await waitForBrowser(
      browser,
      'Pro Run access',
      `(() => {
        const state = document.querySelector('.tal-run')?.getAttribute('data-practice-access');
        return { ready: state === 'open', detail: 'state=' + (state ?? 'missing') };
      })()`,
      45_000,
    );
    await waitForBrowser(
      browser,
      'Pro reference draft',
      `(() => {
        const content = document.querySelector('.tal-run__cm .cm-content');
        const actual = content
          ? [...content.querySelectorAll('.cm-line')]
              .map((line) => line.textContent ?? '')
              .join('\\n')
              .trim()
          : '';
        const expected = ${JSON.stringify(referenceFixture.reference.trim())};
        return {
          ready: actual === expected && content?.getAttribute('contenteditable') === 'true',
          detail: 'language=${referenceFixture.language}, reference=' + (actual === expected) +
            ', editable=' + (content?.getAttribute('contenteditable') === 'true'),
        };
      })()`,
    );
    await waitForBrowser(
      browser,
      'Pro run button',
      `(() => {
        const button = document.querySelector('[aria-label^="Run code"]');
        return {
          ready: button instanceof HTMLButtonElement && !button.disabled,
          detail: button instanceof HTMLButtonElement
            ? 'disabled=' + button.disabled + ', label=' + button.getAttribute('aria-label')
            : 'missing',
        };
      })()`,
      45_000,
    );
    await clickBrowser(browser, '[aria-label^="Run code"]');
    const runState = await waitForBrowser(
      browser,
      'Pro UI run',
      `(() => {
        const resultState = document.querySelector('.tal-run__state[data-state]');
        const verdict = resultState?.getAttribute('data-state') ?? '';
        const button = document.querySelector('[aria-label^="Run code"]');
        const notice = document.querySelector('[data-testid="run-out-of-tokens"]');
        const lock = document.querySelector('[data-testid="practice-locked-notice"]');
        const warning = document.querySelector('.tal-run__message--warn');
        const pane = document.querySelector('.tal-run__result-grid');
        const access = document.querySelector('.tal-run')?.getAttribute('data-practice-access');
        return {
          ready: Boolean(verdict && verdict !== 'ready' && verdict !== 'running'),
          bad: Boolean(verdict && verdict !== 'passed'),
          ok: verdict === 'passed',
          detail: verdict && verdict !== 'ready' && verdict !== 'running'
            ? resultState?.textContent?.replace(/\\s+/g, ' ').trim()
            : 'button=' + (button?.textContent?.trim() ?? 'missing') +
              ', disabled=' + (button?.disabled ?? 'missing') +
              ', notice=' + (notice?.textContent?.trim().slice(0, 160) ?? '') +
              ', lock=' + (lock?.textContent?.trim().slice(0, 160) ?? '') +
              ', warning=' + (warning?.textContent?.trim().slice(0, 160) ?? '') +
              ', pane=' + (pane?.textContent?.trim().slice(0, 160) ?? 'missing') +
              ', access=' + (access ?? 'missing'),
        };
      })()`,
      45_000,
    );
    await network.drainAndAssert('Pro Run Studio execution');
    if (runState.bad || !runState.ok) {
      throw new Error(
        `Pro UI reference run did not pass${runState.detail ? `: ${runState.detail}` : ''}`,
      );
    }

    await clickBrowser(browser, '[aria-label="More run options"]');
    await waitForBrowser(
      browser,
      'Debug workspace menu',
      `({ ready: Boolean(document.querySelector('[role="menuitemradio"][aria-label="Debug workspace"]')) })`,
    );
    const locked = await browser.evaluate(
      `Boolean(document.querySelector('[aria-label^="Debug workspace, locked"]'))`,
    );
    if (locked) throw new Error('Pro session rendered Debug as locked');
    await clickBrowser(browser, '[role="menuitemradio"][aria-label="Debug workspace"]');
    await waitForBrowser(
      browser,
      'Debug trace',
      `({ ready: Boolean(document.querySelector('[aria-label="Debug trace"]') && document.querySelector('[aria-label="Run the selected case and record every step"]')) })`,
    );
    await clickBrowser(browser, '[aria-label="Run the selected case and record every step"]');
    const trace = await waitForBrowser(
      browser,
      'recorded Debug trace',
      `(() => {
        const panel = document.querySelector('[aria-label="Debug trace"]');
        const status = panel?.querySelector('[role="status"]')?.textContent?.trim() ?? '';
        const steps = panel?.querySelectorAll('[aria-label="Recorded steps"] > li').length ?? 0;
        return { ready: /step/.test(status) && steps > 0, detail: status + ', rows=' + steps };
      })()`,
      45_000,
    );
    if (!trace.ready) throw new Error('Pro Debug did not record a navigable trace');
    await network.drainAndAssert('Pro Debug trace recording');

    await navigateAndAssert(browser, '/learn/plans', {
      selector: '[aria-label^="Open session: Free Practice Plan —"]',
    });
    await clickBrowser(browser, '[aria-label^="Open session: Free Practice Plan —"]');
    await waitForBrowser(
      browser,
      'Pro assessment launcher',
      `(() => {
        const detail = document.querySelector('[aria-labelledby="plan-detail-title"]');
        const title = document.querySelector('#plan-detail-title')?.textContent?.trim();
        const button = detail?.querySelector('button[aria-label="Start timed assessment"]');
        return {
          ready: title === 'Free Practice Plan' && button instanceof HTMLButtonElement && !button.disabled,
          detail: 'title=' + (title ?? 'missing') + ', button=' +
            (button instanceof HTMLButtonElement ? 'disabled=' + button.disabled : 'missing'),
        };
      })()`,
    );
    await clickBrowser(
      browser,
      '[aria-labelledby="plan-detail-title"] button[aria-label="Start timed assessment"]',
    );
    await waitForBrowser(
      browser,
      'Pro timed assessment',
      `(() => {
        const buttons = [...document.querySelectorAll('button')]
          .filter((button) => /^(Start mock|In progress)$/.test(button.textContent?.trim() ?? ''));
        const alert = document.querySelector('[role="alert"]');
        return {
          // Starting opens the first problem, which mounts the bar again there.
          ready: location.pathname === '/learn/studio' &&
            Boolean(document.querySelector('[aria-label="Timed assessment in progress"]')),
          detail: 'buttons=' + buttons.map((button) => button.textContent?.trim() + ':' + button.disabled).join('|') +
            ', alert=' + (alert?.textContent?.trim().slice(0, 160) ?? '') +
            ', path=' + location.pathname,
        };
      })()`,
    );
    await clickBrowserByText(
      browser,
      '[aria-label="Timed assessment in progress"] button',
      'Submit assessment',
    );
    await waitForBrowser(
      browser,
      'Pro assessment submission confirmation',
      `({ ready: Boolean(document.querySelector('[role="group"][aria-label="Confirm submission"]')) })`,
    );
    await clickBrowserByText(browser, '[aria-label="Confirm submission"] button', 'Submit');
    await waitForBrowser(
      browser,
      'Pro assessment report',
      `(() => {
        const report = document.querySelector('.mock-assessment-report');
        return {
          ready: Boolean(report?.querySelector('#mock-assessment-report-title')),
          detail: report?.textContent?.slice(0, 240) ?? '',
        };
      })()`,
    );
    await navigateAndAssert(browser, '/learn/plans', {
      selector: '.mock-assessment-report #mock-assessment-report-title',
    });
    const trustedAssessments = await apiRequest('pro', '/api/assessments');
    if (
      listField(trustedAssessments.body, 'results').some(
        (result) => result.checkpointId === assessmentId,
      )
    ) {
      throw new Error('local mock assessment forged a trusted checkpoint result');
    }
    await clickBrowserByText(browser, '.mock-assessment-report button', 'Close assessment');
    await waitForBrowser(
      browser,
      'Pro assessment dismissal',
      `({ ready: !document.querySelector('.mock-assessment-report') })`,
    );
    await network.drainAndAssert('Pro timed assessment submit and cold reload');

    await navigateAndAssert(
      browser,
      '/learn/studio?mode=visualize&focus=canvas&variant=interview',
      {
        selector: '[aria-label="Board view"]',
      },
    );
    await clickBrowser(browser, '[aria-label="Board view"] [aria-label="Tools"]');
    await waitForBrowser(
      browser,
      'Collaboration tools view',
      `({ ready: document.querySelector('[aria-label="Board view"] [aria-label="Tools"]')?.getAttribute('aria-pressed') === 'true' })`,
    );
    await clickBrowser(browser, '[aria-label="Board view"] [aria-label="Board"]');
    await waitForBrowser(
      browser,
      'Collaboration board view',
      `({ ready: document.querySelector('[aria-label="Board view"] [aria-label="Board"]')?.getAttribute('aria-pressed') === 'true' })`,
    );
    await network.drainAndAssert('Pro collaboration board navigation');

    await navigateAndAssert(browser, '/learn/studio?item=binary-search&mode=visualize', {
      selector: '[aria-label="Add panel"]',
    });
    await network.drainAndAssert('Pro problem canvas navigation');
    const exportVisible = await browser.evaluate(
      `Boolean(document.querySelector('[aria-label="Export project as JSON file"]'))`,
    );
    if (!exportVisible) {
      await clickBrowser(browser, '[aria-label="Add panel"]');
      await waitForBrowser(
        browser,
        'Projects panel choice',
        `(() => {
          const button = [...document.querySelectorAll('.canvas-toolbar__popover--add button')]
            .find((candidate) => candidate.textContent?.trim() === 'Projects');
          return { ready: button instanceof HTMLButtonElement };
        })()`,
      );
      await clickBrowserByText(browser, '.canvas-toolbar__popover--add button', 'Projects');
      await waitForBrowser(
        browser,
        'Project export control',
        `({ ready: Boolean(document.querySelector('[aria-label="Export project as JSON file"]')) })`,
      );
    }
    const download = await captureJsonProjectDownload(browser);
    if (download.bytes < 100) throw new Error('downloaded project JSON was unexpectedly small');
    await network.drainAndAssert('Pro project export download');
  });
}
