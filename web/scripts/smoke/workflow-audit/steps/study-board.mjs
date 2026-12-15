import {
  addStudyAgendaItem,
  addStudyCard,
  addStudyPost,
  addStudyProblem,
  readStudyBoard,
  setStudyAgendaDone,
  updateStudyBrief,
  updateStudyCard,
  updateStudyCardTags,
  updateStudyProblem,
} from '../../../../src/surfaces/career/interview/study/studyBoardDocument.ts';
import { buildStudyBoardMarkdown } from '../../../../src/surfaces/career/interview/study/studyBoardSelectors.ts';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  readIdeaBoard,
  updateIdeaLink,
  updateIdeaNote,
} from '../../../../src/surfaces/career/interview/board/ideaBoardDocument.ts';
import {
  collabClient,
  collabToken,
  destroyCollab,
  waitForProviderSync,
  waitForValue,
} from '../collabClient.mjs';

const resizeObserverLayoutWarning = {
  kind: 'error',
  text: 'ResizeObserver loop completed with undelivered notifications.',
  maxCount: 2,
};

export const step = {
  id: 'study-board',
  label: 'study board admission, shared edits, and reconnect persistence',
  needs: ['identities'],
  async run(ctx) {
    await verifyStudyBoardLaunch(ctx);
    await verifyStudyBoard(ctx);
    return 'browser launch and host/guest edits recovered after reconnect';
  },
};

async function verifyStudyBoardLaunch(ctx) {
  const {
    apiRequest,
    captureRollback,
    clickBrowser,
    combineRollbackError,
    config,
    installCredential,
    navigateAndAssert,
    nonce,
    setBrowserInput,
    waitForBrowser,
    withAuditedBrowser,
  } = ctx;
  const title = `Study launch ${nonce}`;
  let operationError;
  try {
    await withAuditedBrowser(async (browser, network) => {
      await installCredential(browser, config.credentials.free);
      await navigateAndAssert(browser, '/interviews', {
        selector: '#new-study-board-title',
        text: 'A world-class canvas to',
      });
      await setBrowserInput(browser, '#new-study-board-title', title);
      await clickBrowser(browser, '.study-hub-hero__form button[type="submit"]');
      await waitForBrowser(
        browser,
        'new study board canvas',
        `({ ready: document.querySelector('.study-board-topbar h1')?.textContent === ${JSON.stringify(title)} })`,
      );
      await network.drainAndAssert('study board launch', {
        allowedBrowserError: resizeObserverLayoutWarning,
      });
    });
    const listed = await apiRequest('free', '/api/interviews?limit=50');
    const row = listed.body?.items?.find?.((item) => item.title === title);
    if (!row?.id || row.purpose !== 'study' || !row.roomCode) {
      throw new Error('browser-created study board was not persisted');
    }
    const opened = await apiRequest('free', `/api/interviews/${row.id}`);
    if (opened.body?.purpose !== 'study' || !opened.body?.guestToken) {
      throw new Error('browser-created study board has no durable invite');
    }
  } catch (error) {
    operationError = error;
  }
  const cleanupError = await captureRollback(async () => {
    const listed = await apiRequest('free', '/api/interviews?limit=50');
    const row = listed.body?.items?.find?.((item) => item.title === title);
    if (row?.id) {
      await apiRequest('free', `/api/interviews/${row.id}/end`, { method: 'POST' });
      await apiRequest('free', `/api/interviews/${row.id}`, { method: 'DELETE' });
    }
  });
  operationError = combineRollbackError(operationError, cleanupError, 'study launch');
  if (operationError) throw operationError;
}

async function verifyStudyBoard(ctx) {
  const { apiRequest, captureRollback, combineRollbackError, config, delay, identities, nonce } =
    ctx;
  const title = `Study workflow ${nonce}`;
  const room = await apiRequest('pro', '/new');
  const roomCode = room.body?.code;
  if (typeof roomCode !== 'string' || roomCode.length < 4) {
    throw new Error('room reservation returned no valid code');
  }
  const created = await apiRequest('pro', '/api/interviews', {
    method: 'POST',
    body: { title, purpose: 'study' },
  });
  const session = created.body;
  if (!session?.id || session.purpose !== 'study' || !session.guestToken) {
    throw new Error('study session response is incomplete');
  }

  let operationError;
  try {
    const bound = await apiRequest('pro', `/api/interviews/${session.id}`, {
      method: 'PATCH',
      body: { roomCode },
    });
    if (bound.body?.roomCode !== roomCode || bound.body?.purpose !== 'study') {
      throw new Error('study room binding was not persisted');
    }
    let joined;
    try {
      joined = await apiRequest(
        'free',
        `/api/interviews/token/${session.guestToken}/join-request`,
        {
          method: 'POST',
          body: { displayName: 'Study partner' },
        },
      );
    } catch (error) {
      throw new Error(
        String(error instanceof Error ? error.message : error).replaceAll(
          session.guestToken,
          '[guest token]',
        ),
      );
    }
    if (joined.body?.admissionStatus !== 'pending') {
      throw new Error('guest did not enter the waiting room');
    }
    const documentName = `interview:${session.id}`;
    await apiRequest('free', '/api/collab/token', {
      method: 'POST',
      body: { documentName, guestToken: session.guestToken },
      expected: 403,
    });
    const roster = await apiRequest('pro', `/api/interviews/sessions/${session.id}/participants`);
    if (!roster.body?.items?.some?.((row) => row.profileId === identities.free.id)) {
      throw new Error('host waiting room did not list the guest');
    }
    const approved = await apiRequest(
      'pro',
      `/api/interviews/sessions/${session.id}/participants/${identities.free.id}/approve`,
      { method: 'POST' },
    );
    if (approved.body?.admissionStatus !== 'approved') {
      throw new Error('guest approval did not persist');
    }

    const [hostToken, guestToken] = await Promise.all([
      collabToken('pro', documentName, apiRequest),
      collabToken('free', documentName, apiRequest, session.guestToken),
    ]);
    const host = collabClient(documentName, hostToken, config);
    const guest = collabClient(documentName, guestToken, config);
    try {
      const hostSynced = waitForProviderSync(host.provider, 'study host', config);
      const guestSynced = waitForProviderSync(guest.provider, 'study guest', config);
      await Promise.all([host.socket.connect(), guest.socket.connect(), hostSynced, guestSynced]);

      updateStudyBrief(host.doc, 'Work through the search problem together.');
      const agendaId = addStudyAgendaItem(host.doc, 'Compare approaches', 'Host');
      addStudyProblem(
        host.doc,
        { id: 'binary-search', title: 'Binary Search', difficulty: 'Easy' },
        'Host',
      );
      await waitForValue(
        () => readStudyBoard(guest.doc).problems[0]?.id,
        'binary-search',
        'host problem to guest',
        ctx,
      );
      if (!agendaId) throw new Error('agenda item was not created');
      setStudyAgendaDone(guest.doc, agendaId, true);
      updateStudyProblem(guest.doc, 'binary-search', {
        status: 'working',
        assignee: 'Study partner',
        priority: 'focus',
      });
      const cardId = addStudyCard(guest.doc, 'Study partner');
      updateStudyCard(guest.doc, cardId, 'front', 'What halves the search range?');
      updateStudyCard(guest.doc, cardId, 'back', 'A comparison at the midpoint.');
      updateStudyCardTags(guest.doc, cardId, 'search, invariant');
      addStudyPost(guest.doc, 'Check the loop invariant first.', 'Study partner', 'binary-search');
      const sectionId = addIdeaSection(host.doc, { x: 80, y: 80 });
      const firstNote = addIdeaNote(host.doc, { x: 110, y: 160 }, 'Host', sectionId);
      const secondNote = addIdeaNote(host.doc, { x: 430, y: 160 }, 'Host', sectionId);
      if (!sectionId || !firstNote || !secondNote)
        throw new Error('idea board notes were not created');
      updateIdeaNote(host.doc, firstNote, {
        title: 'Search invariant',
        body: 'The answer stays in range.',
      });
      updateIdeaNote(host.doc, secondNote, { title: 'Binary search', body: 'Halve the range.' });
      await waitForValue(
        () => readIdeaBoard(guest.doc).notes.find((note) => note.id === firstNote)?.body,
        'The answer stays in range.',
        'host idea to guest',
        ctx,
      );
      const ideaLink = addIdeaLink(guest.doc, firstNote, secondNote);
      if (!ideaLink) throw new Error('guest could not connect notes');
      updateIdeaLink(guest.doc, ideaLink, 'explains');
      await waitForValue(
        () => readIdeaBoard(host.doc).links.find((link) => link.id === ideaLink)?.label,
        'explains',
        'guest connection to host',
        ctx,
      );
      await waitForValue(
        () => readStudyBoard(host.doc).posts[0]?.text,
        'Check the loop invariant first.',
        'guest discussion to host',
        ctx,
      );
      await waitForValue(
        () => !host.provider.hasUnsyncedChanges && !guest.provider.hasUnsyncedChanges,
        true,
        'study board acknowledgements',
        ctx,
      );
    } finally {
      destroyCollab(host);
      destroyCollab(guest);
    }

    await delay(3_000);
    const reconnectToken = await collabToken('pro', documentName, apiRequest);
    const restored = collabClient(documentName, reconnectToken, config);
    try {
      const synced = waitForProviderSync(restored.provider, 'reconnected study host', config);
      await Promise.all([restored.socket.connect(), synced]);
      await waitForValue(
        () => readStudyBoard(restored.doc).posts[0]?.text,
        'Check the loop invariant first.',
        'persisted study discussion',
        ctx,
      );
      const board = readStudyBoard(restored.doc);
      const ideas = readIdeaBoard(restored.doc);
      if (
        board.brief !== 'Work through the search problem together.' ||
        board.agenda[0]?.done !== true ||
        board.problems[0]?.status !== 'working' ||
        board.problems[0]?.assignee !== 'Study partner' ||
        board.cards[0]?.front !== 'What halves the search range?' ||
        board.cards[0]?.back !== 'A comparison at the midpoint.' ||
        board.cards[0]?.tags.join(',') !== 'search,invariant'
      ) {
        throw new Error('reconnected study board lost shared content');
      }
      if (
        ideas.notes.length !== 2 ||
        ideas.sections.length !== 1 ||
        ideas.links.length !== 1 ||
        ideas.notes.find((note) => note.title === 'Search invariant')?.body !==
          'The answer stays in range.' ||
        ideas.links[0]?.label !== 'explains'
      ) {
        throw new Error('reconnected ideas board lost notes or connections');
      }
      const notes = buildStudyBoardMarkdown(title, board);
      if (
        !notes.includes('## Memory cards') ||
        !notes.includes('Check the loop invariant first.')
      ) {
        throw new Error('study board export omitted persisted content');
      }
    } finally {
      destroyCollab(restored);
    }

    await verifyStudyBoardBrowser(ctx, title);

    const kicked = await apiRequest(
      'pro',
      `/api/interviews/sessions/${session.id}/participants/${identities.free.id}/kick`,
      { method: 'POST' },
    );
    if (kicked.body?.admissionStatus !== 'kicked') {
      throw new Error('guest removal did not persist');
    }
    await apiRequest('free', '/api/collab/token', {
      method: 'POST',
      body: { documentName, guestToken: session.guestToken },
      expected: 403,
    });
  } catch (error) {
    operationError = error;
  }
  const cleanupError = await captureRollback(async () => {
    await apiRequest('pro', `/api/interviews/${session.id}/end`, { method: 'POST' });
    await apiRequest('pro', `/api/interviews/${session.id}`, { method: 'DELETE' });
  });
  operationError = combineRollbackError(operationError, cleanupError, 'study board');
  if (operationError) throw operationError;
}

async function verifyStudyBoardBrowser(
  {
    clickBrowser,
    config,
    installCredential,
    navigateAndAssert,
    waitForBrowser,
    withAuditedBrowser,
  },
  title,
) {
  await withAuditedBrowser(async (browser, network) => {
    await installCredential(browser, config.credentials.pro);
    await browser.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await navigateAndAssert(browser, '/interviews', {
      selector: '#new-study-board-title',
      text: 'A world-class canvas to',
    });
    const openBoard = `button[aria-label="Open study board ${title}"]`;
    await waitForBrowser(
      browser,
      'study board library row',
      `({ ready: Boolean(document.querySelector(${JSON.stringify(openBoard)})) })`,
    );
    await clickBrowser(browser, openBoard);
    await waitForBrowser(
      browser,
      'study board canvas',
      `(() => ({
        ready: Boolean(document.querySelector('.study-board-shell [role="group"][aria-label="Study board"]')) &&
          document.querySelector('.study-board-topbar h1')?.textContent === ${JSON.stringify(title)},
        detail: {
          path: location.pathname,
          shell: Boolean(document.querySelector('.study-board-shell')),
          heading: document.querySelector('.study-board-topbar h1')?.textContent ?? null,
          alert: document.querySelector('[role="alert"]')?.textContent?.trim() ?? null,
          body: document.body?.innerText?.slice(0, 250) ?? '',
        },
      }))()`,
    );
    await waitForBrowser(
      browser,
      'immersive study chrome',
      `({ ready: !document.querySelector('header[aria-label="LinearBits navigation"]') &&
        !document.querySelector('.app-tab-strip') })`,
    );
    await waitForBrowser(
      browser,
      'persisted ideas board in browser',
      `(() => {
        const titles = Array.from(document.querySelectorAll('.idea-board__note .idea-node__title'))
          .map((title) => title.textContent?.trim());
        const notes = document.querySelectorAll('.idea-board__note').length;
        const links = document.querySelectorAll('.idea-board__link-label').length;
        return {
          ready: titles.includes('Search invariant') && notes === 2 && links === 1,
          detail: { titles, notes, links },
        };
      })()`,
    );
    await waitForBrowser(
      browser,
      'persisted board brief in browser',
      `({ ready: document.querySelector('textarea[aria-label="Shared study board brief"]')?.value ===
        'Work through the search problem together.' })`,
    );
    await network.drainAndAssert('study board desktop', {
      allowedBrowserError: resizeObserverLayoutWarning,
    });
    const desktop = await browser.evaluate(`(() => {
      const shell = document.querySelector('.study-board-shell');
      const canvas = document.querySelector('[role="group"][aria-label="Study board"]');
      const desk = document.querySelector('#study-workspace-panel');
      return {
        shellWidth: shell?.getBoundingClientRect().width ?? 0,
        canvasWidth: canvas?.getBoundingClientRect().width ?? 0,
        deskWidth: desk?.getBoundingClientRect().width ?? 0,
        deskVisible: getComputedStyle(desk).display !== 'none',
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      };
    })()`);
    if (
      !desktop.deskVisible ||
      desktop.canvasWidth < 600 ||
      desktop.deskWidth < 315 ||
      desktop.deskWidth > 425 ||
      desktop.horizontalOverflow
    ) {
      throw new Error(`study desktop layout is cramped: ${JSON.stringify(desktop)}`);
    }
    await clickBrowser(browser, 'button[aria-label="Focus board"]');
    await waitForBrowser(
      browser,
      'focused study canvas',
      `(() => {
        const desk = document.querySelector('#study-workspace-panel');
        const rail = desk?.querySelector('button[aria-label="Expand Shared Desk"]');
        return { ready: getComputedStyle(desk).display !== 'none' &&
          desk.getBoundingClientRect().width >= 46 && desk.getBoundingClientRect().width <= 50 &&
          getComputedStyle(rail).display !== 'none' &&
          document.querySelector('.study-board-shell')?.dataset.workspaceOpen === 'false' };
      })()`,
    );
    await clickBrowser(browser, 'button[aria-label="Expand Shared Desk"]');
    await clickBrowser(browser, 'button[aria-label="Pin Shared Desk"]');
    await clickBrowser(
      browser,
      '.study-board-topbar .board-view-switch button[aria-label="Tools"]',
    );
    await waitForBrowser(
      browser,
      'pinned study desk beside session tools',
      `(() => ({ ready: document.querySelector('.study-board-shell')?.dataset.boardView === 'tools' &&
        document.querySelector('.study-board-shell')?.dataset.workspacePinned === 'true' &&
        getComputedStyle(document.querySelector('#study-workspace-panel')).display !== 'none' }))()`,
    );
    await clickBrowser(
      browser,
      '.study-board-topbar .board-view-switch button[aria-label="Board"]',
    );
    await clickBrowser(browser, 'button[aria-label="Unpin Shared Desk"]');

    await browser.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await waitForBrowser(
      browser,
      'mobile canvas pane',
      `(() => ({ ready: innerWidth <= 390 &&
        getComputedStyle(document.querySelector('#study-workspace-panel')).display === 'none' &&
        getComputedStyle(document.querySelector('[role="group"][aria-label="Study board"]')).display !== 'none' }))()`,
    );
    await clickBrowser(browser, 'button[aria-label="Open study tools"]');
    await waitForBrowser(
      browser,
      'mobile study tools pane',
      `(() => ({ ready: getComputedStyle(document.querySelector('#study-workspace-panel')).display !== 'none' &&
        getComputedStyle(document.querySelector('[role="group"][aria-label="Study board"]')).display === 'none' }))()`,
    );
    const mobile = await browser.evaluate(`(() => {
      const desk = document.querySelector('#study-workspace-panel');
      return {
        deskHeight: desk?.getBoundingClientRect().height ?? 0,
        horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
        brief: document.querySelector('textarea[aria-label="Shared study board brief"]')?.value,
      };
    })()`);
    if (
      mobile.deskHeight < 450 ||
      mobile.horizontalOverflow ||
      mobile.brief !== 'Work through the search problem together.'
    ) {
      throw new Error(`study mobile workspace is unusable: ${JSON.stringify(mobile)}`);
    }
    await clickBrowser(browser, '.study-workspace__tabs button:nth-child(3)');
    await waitForBrowser(
      browser,
      'persisted memory card in browser',
      `({ ready: document.querySelector('#study-workspace-panel')?.textContent?.includes('What halves the search range?') })`,
    );
    await clickBrowser(browser, '.study-workspace__tabs button:nth-child(4)');
    await waitForBrowser(
      browser,
      'persisted discussion in browser',
      `({ ready: document.querySelector('#study-workspace-panel')?.textContent?.includes('Check the loop invariant first.') })`,
    );
    await clickBrowser(browser, 'button[aria-label="Back to board"]');
    await waitForBrowser(
      browser,
      'returned mobile canvas pane',
      `(() => ({ ready: getComputedStyle(document.querySelector('[role="group"][aria-label="Study board"]')).display !== 'none' }))()`,
    );
    await network.drainAndAssert('study board mobile', {
      allowedBrowserError: resizeObserverLayoutWarning,
    });
  });
}
