import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withBrowser } from '../lib/browser-smoke.mjs';

function loopback(value) {
  const url = new URL(value);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') {
    throw new Error('Course-pack browser checks need a loopback test stack.');
  }
  return url.origin;
}

const app = loopback(process.env.LEARN_COURSE_AUDIT_APP ?? 'http://127.0.0.1:56522');
const api = loopback(process.env.LEARN_COURSE_AUDIT_API ?? 'http://127.0.0.1:56521');
const firstPreviewPort = Number(process.env.LEARN_COURSE_AUDIT_PREVIEW_PORT ?? 56523);
const { catalog } = JSON.parse(
  readFileSync(new URL('../../../backend/packs/catalog.json', import.meta.url)),
);
const packIds = catalog.packs.map(({ id }) => id);
const requestedLanguage = process.argv[2];
assert.ok(
  !requestedLanguage || packIds.includes(requestedLanguage),
  `expected one of: ${packIds.join(', ')}`,
);
const passwordFile = process.env.LEARN_COURSE_AUDIT_PASSWORD_FILE;
if (!passwordFile)
  throw new Error('Set LEARN_COURSE_AUDIT_PASSWORD_FILE to the disposable Pro fixture password.');
const login = await fetch(api + '/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: app },
  body: JSON.stringify({
    identifier: 'test2@linearbits.com',
    password: readFileSync(passwordFile, 'utf8').trim(),
  }),
});
assert.equal(login.status, 200, 'disposable Pro fixture login');
const cookie = login.headers.getSetCookie()[0]?.split(';', 1)[0];
assert.ok(cookie, 'fixture session');
const cookieSeparator = cookie.indexOf('=');

async function apiRequest(path, body) {
  const response = await fetch(api + path, {
    method: body === undefined ? 'GET' : 'PUT',
    headers: { 'Content-Type': 'application/json', Origin: app, Cookie: cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.ok(response.ok, `${path} returned HTTP ${response.status}`);
  return response.json();
}

async function waitFor(description, check) {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for ${description}`);
}

async function clickButton(browser, text, { prefix = false } = {}) {
  await waitFor(text, () =>
    browser.evaluate(`(() => {
    const label = ${JSON.stringify(text)};
    const button = Array.from(document.querySelectorAll('button')).find((button) => {
      const name = (button.getAttribute('aria-label') || button.innerText).trim();
      return !button.disabled && button.getClientRects().length &&
        ${prefix ? 'name.startsWith(label)' : 'name === label'};
    });
    if (!button) return false;
    button.click();
    return true;
  })()`),
  );
}

const studio = (id) => `${app}/learn/studio?item=${encodeURIComponent(id)}`;

await withBrowser(async (browser) => {
  await browser.send('Network.enable');
  await browser.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await browser.send('Network.setBlockedURLs', { urls: ['https://*'] });
  await browser.send('Network.setCookie', {
    name: cookie.slice(0, cookieSeparator),
    value: cookie.slice(cookieSeparator + 1),
    url: app,
    path: '/',
    httpOnly: true,
  });

  for (const [index, language] of packIds.entries()) {
    if (requestedLanguage && language !== requestedLanguage) continue;
    const pack = catalog.packs.find(({ id }) => id === language);
    assert.ok(pack, `${language} pack installed`);
    const [course] = pack.courses;
    const [chapter] = course.topics;
    const [lesson] = chapter.lessons;
    const lab = lesson.blocks.find((block) => block.kind === 'code' && block.run);
    const checkpoint = course.topics.flatMap((topic) => topic.checkpoints ?? [])[0];
    assert.ok(lab && checkpoint, `${language} first lab and checkpoint`);
    const [practice] = chapter.problems;
    assert.ok(practice?.doodles, `${language} chapter practice assets`);
    const doodles = await apiRequest(`/api/content/problems/${practice.id}/doodles`);
    assert.deepEqual(doodles, practice.doodles, `${language} installed practice explainer`);

    const preview = loopback(`http://127.0.0.1:${firstPreviewPort + index}`);
    await browser.navigate(preview);
    const link = await browser.evaluate(`(() => {
      const matches = Array.from(document.querySelectorAll('details'));
      const count = matches.length;
      const search = document.querySelector('#search');
      search.value = ${JSON.stringify(lesson.title)};
      search.dispatchEvent(new Event('input', { bubbles: true }));
      const visible = matches.filter((chapter) => !chapter.hidden);
      if (count < 2 || visible.length >= count) return null;
      return visible[0]?.querySelector('a[href*="?chapter="]')?.href;
    })()`);
    assert.equal(
      link,
      `${app}/learn/map/${course.id}?chapter=${chapter.id}`,
      `${language} preview search and chapter link`,
    );

    await browser.navigate(`${preview}/chapters/${chapter.id}.html`);
    await waitFor(`${language} standalone chapter includes lessons and practice`, () =>
      browser.evaluate(`(() => {
        const paths = [...document.querySelectorAll('main a')].map((link) => link.pathname);
        return paths.includes(${JSON.stringify(`/items/${lesson.id}.html`)}) &&
          paths.includes(${JSON.stringify(`/items/${practice.id}.html`)});
      })()`),
    );
    await browser.navigate(`${preview}/items/${lesson.id}.html`);
    await waitFor(`${language} standalone notebook carries lab and Doodles`, () =>
      browser.evaluate(`(() => {
        const codes = [...document.querySelectorAll('pre code')].map((code) => code.textContent);
        return codes.includes(${JSON.stringify(lab.code)}) &&
          document.body.textContent.includes(${JSON.stringify(lesson.book.doodles.title)});
      })()`),
    );
    if (lesson.book.animation?.scene.kind === 'plot') {
      await waitFor('standalone Calculus plot renders', () =>
        browser.evaluate(`(() => {
          const canvas = document.querySelector('canvas[data-scene]');
          if (!canvas) return false;
          return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
            .data.some((value, i) => i % 4 === 3 && value > 0);
        })()`),
      );
    }
    await browser.navigate(`${preview}/items/${practice.id}.html`);
    await waitFor(`${language} standalone practice includes its reference solution`, () =>
      browser.evaluate(`[...document.querySelectorAll('pre code')].some(
        (code) => code.textContent === ${JSON.stringify(practice.solutions[0].code)}
      )`),
    );
    await browser.navigate(`${preview}/items/${checkpoint.id}.html`);
    await waitFor(`${language} standalone checkpoint can be graded`, () =>
      browser.evaluate(`(() => {
        const form = document.querySelector('form[data-quiz]');
        if (!form) return false;
        for (const choice of form.querySelectorAll('input[data-correct="true"]')) choice.click();
        form.querySelector('button[type=submit]').click();
        return form.querySelector('[role=status]')?.textContent.includes('Passed');
      })()`),
    );

    const predecessor = pack.migrations?.find(({ kind }) => kind === 'move-course-progress');
    if (predecessor) {
      const oldLesson = predecessor.items.find(({ to }) => to === lesson.id);
      const oldChapter = predecessor.topics.find(({ to }) => to === chapter.id);
      assert.equal((await apiRequest(`/api/content/items/${oldLesson.from}`)).id, lesson.id);
      await browser.navigate(`${app}/learn/map/${oldChapter.from}`);
      await waitFor('historical Math chapter resolves', () =>
        browser.evaluate(
          `document.activeElement?.getAttribute('data-section-id') === ${JSON.stringify(chapter.id)}`,
        ),
      );
    }
    await browser.navigate(link);
    await waitFor(`${language} linked chapter and focus`, () =>
      browser.evaluate(`
      document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(course.title)} &&
      document.activeElement?.getAttribute('data-section-id') === ${JSON.stringify(chapter.id)}
    `),
    );
    const sectionCount = await browser.evaluate(
      "document.querySelectorAll('[data-section-id]').length",
    );
    assert.equal(sectionCount, course.topics.length);
    await browser.evaluate(
      'document.querySelector(\'input[placeholder="Search chapters and lessons"]\').focus()',
    );
    await browser.send('Input.insertText', { text: lesson.title });
    await waitFor(`${language} in-app syllabus search`, () =>
      browser.evaluate(`
      !!document.activeElement?.value &&
      document.querySelectorAll('[data-section-id]').length < ${sectionCount}
    `),
    );

    await browser.navigate(studio(lesson.id));
    await waitFor(`${language} notebook`, () =>
      browser.evaluate(`
      document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(lesson.title)}
    `),
    );
    const existingReads = await apiRequest('/api/reads');
    if (!existingReads.reads.some(({ itemId }) => itemId === lesson.id)) {
      await clickButton(browser, 'Read');
    }
    await waitFor(`${language} lesson read persisted`, async () =>
      (await apiRequest('/api/reads')).reads.some(({ itemId }) => itemId === lesson.id),
    );

    await browser.evaluate(`(() => {
      if (document.querySelector('.lesson-runner .snippet-run-float')?.getClientRects().length) return;
      const button = Array.from(document.querySelectorAll('button')).find((control) =>
        control.getClientRects().length &&
        /^\\d+\\s+(?:Run the smallest complete version|Practice)/i.test(control.innerText.trim()),
      );
      button?.click();
    })()`);
    try {
      await waitFor(`${language} certified snippet launcher`, () =>
        browser.evaluate(`(() => {
        const trigger = document.querySelector('.lesson-runner .snippet-run-float');
        if (!trigger?.getClientRects().length) return false;
        trigger.click();
        return true;
      })()`),
      );
    } catch (error) {
      const controls = await browser.evaluate(`Array.from(document.querySelectorAll('button'))
        .map((button) => (button.getAttribute('aria-label') || button.innerText).trim())
        .filter((label) => /practice|run|output|scratch/i.test(label))`);
      throw new Error(`${error.message}; visible runner controls: ${controls.join(', ')}`);
    }
    let executed;
    const runResponses = [];
    const unregister = browser.on('Network.responseReceived', ({ response, requestId }) => {
      const path = new URL(response.url).pathname;
      if (path.endsWith('/run-token') || path.endsWith('/execute')) {
        runResponses.push(`${path} ${response.status}`);
      }
      if (path.endsWith('/execute')) executed = { response, requestId };
    });
    try {
      await waitFor(`${language} Scratch run button`, () =>
        browser.evaluate(`(() => {
        const button = document.querySelector('[aria-label="Run controls"] .tal-run__run-button:not(:disabled)');
        if (!button?.getClientRects().length) return false;
        button.click();
        return true;
      })()`),
      );
      const result = await waitFor(`${language} runner response`, async () => {
        if (!executed) return null;
        const received = await browser
          .send('Network.getResponseBody', { requestId: executed.requestId })
          .catch(() => null);
        if (!received) return null;
        assert.equal(executed.response.status, 200, `${language} browser runner HTTP status`);
        return JSON.parse(
          received.base64Encoded ? Buffer.from(received.body, 'base64').toString() : received.body,
        );
      });
      assert.equal(
        result.run?.stdout?.trimEnd(),
        lab.run.expectedStdout.trimEnd(),
        `${language} browser lab stdout`,
      );
    } catch (error) {
      const runnerStatus = await browser.evaluate(`(() => {
        const dialog = document.querySelector('[aria-label="Quick Scratchpad"]');
        const button = dialog?.querySelector('.tal-run__run-button');
        return button?.getAttribute('aria-label') ?? 'Quick Scratch run button absent';
      })()`);
      throw new Error(
        `${error.message}; ${runnerStatus}; ${runResponses.join(', ') || 'no runner HTTP response'}`,
      );
    } finally {
      unregister();
    }

    await apiRequest('/api/reads', {
      reads: course.topics
        .flatMap((topic) => topic.lessons ?? [])
        .map(({ id }) => ({ itemId: id, readAt: new Date().toISOString() })),
    });
    const before = await apiRequest('/api/assessments');
    const previousAttempts =
      before.results.find(({ checkpointId }) => checkpointId === checkpoint.id)?.attempts ?? 0;
    await browser.navigate(studio(checkpoint.id));
    for (let position = 0; position < checkpoint.questions.length; position++) {
      const question = await waitFor(`${language} checkpoint question ${position + 1}`, () =>
        browser.evaluate(`document.querySelector('.checkpoint-question__count')?.textContent
          .startsWith(${JSON.stringify(`Question ${position + 1} of `)})
          ? document.querySelector('.checkpoint-question legend')?.textContent.trim()
          : null`),
      );
      const expectedQuestion = checkpoint.questions.find(({ prompt }) => prompt === question);
      assert.ok(expectedQuestion, `${language} checkpoint has an unknown prompt`);
      const correct = expectedQuestion.choices.find((choice) => choice.correct)?.label;
      assert.ok(correct, `${language} checkpoint grade fixture`);
      assert.ok(
        await browser.evaluate(`(() => {
        const label = Array.from(document.querySelectorAll('.checkpoint-choice')).find(
          (choice) => choice.textContent.trim() === ${JSON.stringify(correct)},
        );
        label?.querySelector('input')?.click();
        return Boolean(label);
      })()`),
        `${language} checkpoint did not render the expected answer choice`,
      );
      const last = position === checkpoint.questions.length - 1;
      await clickButton(browser, last ? 'Submit checkpoint' : 'Next');
    }

    await waitFor(`${language} checkpoint pass`, () =>
      browser.evaluate("!!document.querySelector('.checkpoint-result--passed')"),
    );
    await waitFor(`${language} checkpoint attempt persisted`, async () => {
      const state = await apiRequest('/api/assessments');
      return state.results.some(
        (result) =>
          result.checkpointId === checkpoint.id &&
          result.bestPct === 100 &&
          result.passedAt &&
          result.attempts > previousAttempts,
      );
    });
    console.log(
      `${language}: repo preview → linked chapter → notebook read → lab run → persisted checkpoint`,
    );
  }
});
