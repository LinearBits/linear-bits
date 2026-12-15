import { buildInterviewInviteUrl } from '../../../../src/store/navigation/shareState.ts';

const resizeObserverLayoutWarning = {
  kind: 'error',
  text: 'ResizeObserver loop completed with undelivered notifications.',
  maxCount: 2,
};

export const step = {
  id: 'guest-admission-browser',
  label: 'candidate waiting screen and host Admit control',
  needs: ['identities'],
  async run(ctx) {
    await verifyGuestAdmission(ctx);
    await verifyInterviewAdmission(ctx);
    return 'host admitted waiting guests to study and interview boards in live browsers';
  },
};

async function findBoard({ apiRequest, config, delay }, title) {
  const deadline = Date.now() + config.timeoutMs;
  do {
    const listed = await apiRequest('pro', '/api/interviews?limit=50');
    const row = listed.body?.items?.find((item) => item.title === title);
    if (row?.id && row.roomCode) {
      const opened = await apiRequest('pro', `/api/interviews/${row.id}`);
      if (opened.body?.guestToken) return opened.body;
    }
    await delay(100);
  } while (Date.now() < deadline);
  throw new Error('browser-created collaboration board did not acquire an invite');
}

async function verifyGuestAdmission(ctx) {
  const {
    apiRequest,
    clickBrowser,
    clickBrowserByText,
    config,
    installCredential,
    navigateAndAssert,
    nonce,
    setBrowserInput,
    waitForBrowser,
    withAuditedBrowser,
  } = ctx;
  const title = `Admission browser ${nonce}`;
  let sessionId = '';
  let operationError;

  try {
    await withAuditedBrowser(async (host, network) => {
      await installCredential(host, config.credentials.pro);
      await navigateAndAssert(host, '/interviews', { selector: '#new-study-board-title' });
      await setBrowserInput(host, '#new-study-board-title', title);
      await clickBrowser(host, '.study-hub-hero__form button[type="submit"]');

      const board = await findBoard(ctx, title);
      sessionId = board.id;
      const invite = new URL(
        buildInterviewInviteUrl(
          { focus: 'canvas', sessionKind: 'interview' },
          board.roomCode,
          board.guestToken,
        ),
        config.appUrl,
      );

      try {
        await withAuditedBrowser(async (guest) => {
          await installCredential(guest, config.credentials.free);
          try {
            await guest.navigate(invite.href, config.timeoutMs);
          } catch {
            throw new Error('candidate invite navigation failed');
          }
          await waitForBrowser(
            guest,
            'candidate name form',
            `(() => ({
            ready: Boolean(document.querySelector('#guest-name-input')),
            detail: 'name form visible=' + Boolean(document.querySelector('#guest-name-input')),
          }))()`,
          );
          await setBrowserInput(guest, '#guest-name-input', 'Audit candidate');
          await clickBrowserByText(guest, 'button', 'Join board');
          await waitForBrowser(
            guest,
            'candidate waiting screen',
            `(() => ({
            ready: document.body?.innerText?.includes('Waiting for the host') &&
              document.body?.innerText?.includes('Requested as Audit candidate'),
            detail: 'waiting=' + Boolean(document.body?.innerText?.includes('Waiting for the host')),
          }))()`,
          );

          await waitForBrowser(
            host,
            'host admission alert',
            `(() => ({
            ready: Boolean(document.querySelector('[data-testid="interview-admission-alert"] button')),
            detail: 'alert visible=' + Boolean(document.querySelector('[data-testid="interview-admission-alert"]')),
          }))()`,
          );
          await clickBrowserByText(
            host,
            '[data-testid="interview-admission-alert"] button',
            'Admit',
          );
          await waitForBrowser(
            guest,
            'admitted candidate board',
            `(() => ({
            ready: Boolean(document.querySelector('.study-board-shell')) &&
              !document.querySelector('.guest-name-gate__card'),
            detail: 'board=' + Boolean(document.querySelector('.study-board-shell')) +
              ', gate=' + Boolean(document.querySelector('.guest-name-gate__card')),
          }))()`,
          );
        });
      } catch {
        throw new Error('candidate waiting or host admission browser flow failed');
      }
      await network.drainAndAssert('study host admission', {
        allowedBrowserError: resizeObserverLayoutWarning,
      });
    });
  } catch (error) {
    operationError = error;
  }

  try {
    if (!sessionId) {
      const listed = await apiRequest('pro', '/api/interviews?limit=50');
      sessionId = listed.body?.items?.find((item) => item.title === title)?.id ?? '';
    }
    if (sessionId) {
      await apiRequest('pro', `/api/interviews/${sessionId}/end`, { method: 'POST' });
      await apiRequest('pro', `/api/interviews/${sessionId}`, { method: 'DELETE' });
    }
  } catch (cleanupError) {
    operationError = operationError
      ? new AggregateError([operationError, cleanupError], 'candidate admission and cleanup failed')
      : cleanupError;
  }
  if (operationError) throw operationError;
}

async function verifyInterviewAdmission(ctx) {
  const {
    apiRequest,
    clickBrowser,
    clickBrowserByText,
    config,
    delay,
    installCredential,
    navigateAndAssert,
    setBrowserInput,
    waitForBrowser,
    withAuditedBrowser,
  } = ctx;
  const before = new Set(
    (await apiRequest('pro', '/api/interviews?limit=50')).body?.items?.map((row) => row.id) ?? [],
  );
  let sessionId = '';
  let operationError;

  try {
    await withAuditedBrowser(async (host, network) => {
      await installCredential(host, config.credentials.pro);
      await navigateAndAssert(host, '/interviews', {
        selector: '.study-hub-hero__action-btn--ideas',
      });
      await clickBrowser(host, '.study-hub-hero__action-btn--ideas');
      await waitForBrowser(
        host,
        'interview prep launch',
        `(() => ({
        ready: Boolean(document.querySelector('[data-testid="prep-header-start"]')),
        detail: 'start visible=' + Boolean(document.querySelector('[data-testid="prep-header-start"]')),
      }))()`,
      );
      await clickBrowser(host, '[data-testid="prep-header-start"]');
      await waitForBrowser(
        host,
        'interview launch decision',
        `(() => ({
        ready: Boolean(document.querySelector('[data-testid="prep-readiness-popover"]')) ||
          !document.querySelector('[data-testid="prep-header-start"]'),
        detail: 'gaps=' + Boolean(document.querySelector('[data-testid="prep-readiness-popover"]')),
      }))()`,
      );
      if (
        await host.evaluate(
          `Boolean(document.querySelector('[data-testid="prep-readiness-popover"]'))`,
        )
      ) {
        await clickBrowser(host, '[data-testid="prep-header-start"]');
      }

      const deadline = Date.now() + config.timeoutMs;
      let interview;
      do {
        const listed = await apiRequest('pro', '/api/interviews?limit=50');
        const row = listed.body?.items?.find(
          (item) => !before.has(item.id) && item.purpose !== 'study' && item.roomCode,
        );
        if (row?.id) {
          sessionId = row.id;
          const opened = await apiRequest('pro', `/api/interviews/${row.id}`);
          if (opened.body?.guestToken) {
            interview = opened.body;
            break;
          }
        }
        await delay(100);
      } while (Date.now() < deadline);
      if (!interview) throw new Error('live interview did not acquire a candidate invite');

      const invite = new URL(
        buildInterviewInviteUrl(
          { focus: 'canvas', sessionKind: 'interview' },
          interview.roomCode,
          interview.guestToken,
        ),
        config.appUrl,
      );
      try {
        await withAuditedBrowser(async (candidate) => {
          await installCredential(candidate, config.credentials.free);
          try {
            await candidate.navigate(invite.href, config.timeoutMs);
          } catch {
            throw new Error('candidate invite navigation failed');
          }
          await waitForBrowser(
            candidate,
            'interview candidate name form',
            `(() => ({
            ready: Boolean(document.querySelector('#guest-name-input')),
            detail: 'name form visible=' + Boolean(document.querySelector('#guest-name-input')),
          }))()`,
          );
          await setBrowserInput(candidate, '#guest-name-input', 'Audit candidate');
          await clickBrowserByText(candidate, 'button', 'Join interview');
          await waitForBrowser(
            candidate,
            'interview candidate waiting screen',
            `(() => ({
            ready: document.body?.innerText?.includes('Waiting for the host') &&
              document.body?.innerText?.includes('Requested as Audit candidate'),
            detail: 'waiting=' + Boolean(document.body?.innerText?.includes('Waiting for the host')),
          }))()`,
          );
          await waitForBrowser(
            host,
            'interview host admission alert',
            `(() => ({
            ready: Boolean(document.querySelector('[data-testid="interview-admission-alert"] button')),
            detail: 'alert visible=' + Boolean(document.querySelector('[data-testid="interview-admission-alert"]')),
          }))()`,
          );
          await clickBrowserByText(
            host,
            '[data-testid="interview-admission-alert"] button',
            'Admit',
          );
          await waitForBrowser(
            candidate,
            'admitted interview candidate canvas',
            `(() => ({
            ready: Boolean(document.querySelector('[data-testid="studio-transport"]')) &&
              !document.querySelector('.guest-name-gate__card'),
            detail: 'canvas=' + Boolean(document.querySelector('[data-testid="studio-transport"]')) +
              ', gate=' + Boolean(document.querySelector('.guest-name-gate__card')),
          }))()`,
          );
        });
      } catch {
        throw new Error('interview candidate waiting or host admission browser flow failed');
      }
      await network.drainAndAssert('interview host admission', {
        allowedBrowserError: resizeObserverLayoutWarning,
      });
    });
  } catch (error) {
    operationError = error;
  }

  try {
    if (!sessionId) {
      const listed = await apiRequest('pro', '/api/interviews?limit=50');
      sessionId =
        listed.body?.items?.find((row) => !before.has(row.id) && row.purpose !== 'study')?.id ?? '';
    }
    if (sessionId) {
      await apiRequest('pro', `/api/interviews/${sessionId}/end`, { method: 'POST' });
      await apiRequest('pro', `/api/interviews/${sessionId}`, { method: 'DELETE' });
    }
  } catch (cleanupError) {
    operationError = operationError
      ? new AggregateError([operationError, cleanupError], 'interview admission and cleanup failed')
      : cleanupError;
  }
  if (operationError) throw operationError;
}
