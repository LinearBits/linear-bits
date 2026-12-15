import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withScrollBrowser } from '../lib/scroll-browser.mjs';

const base = process.env.LINEAR_LEARN_URL || 'http://127.0.0.1:4322';
const engine = process.env.SCROLL_SMOKE_BROWSER || 'chromium';
const artifacts = process.env.SCROLL_SMOKE_ARTIFACT_DIR;
if (artifacts) mkdirSync(artifacts, { recursive: true });
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(browser, expression) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    try {
      if (await browser.evaluate(expression)) return;
    } catch {
      // Navigation and lazy chunks can replace the execution context.
    }
    await delay(250);
  }
  if (artifacts) {
    const shot = await browser.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(
      join(artifacts, `${engine}-overlay-timeout.png`),
      Buffer.from(shot.data, 'base64'),
    );
  }
  throw new Error(`Overlay did not become ready: ${expression}`);
}

async function press(browser, key) {
  const keyCode = { PageDown: 34, End: 35, Enter: 13, Escape: 27 }[key];
  const params = { key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', ...params });
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
  await delay(250);
}

const inspectSettings = `(() => {
  const panel = document.querySelector('.settings-dialog');
  const body = panel?.querySelector('.settings-dialog__body');
  if (!panel || !body) throw new Error('Settings dialog is missing');
  const rect = (element) => element.getBoundingClientRect().toJSON();
  const scroller = /auto|scroll/.test(getComputedStyle(panel).overflowY) ? panel : body;
  return {
    outerScroll: scroller === panel,
    width: innerWidth, height: innerHeight, panel: rect(panel),
    close: rect(panel.querySelector('.settings-dialog__close')),
    footer: rect(panel.querySelector('.settings-dialog__footer')),
    body: rect(body),
    scroller: { ...rect(scroller), topOffset: scroller.scrollTop, max: scroller.scrollHeight - scroller.clientHeight },
    outer: [scrollX, scrollY, document.documentElement.scrollLeft, document.documentElement.scrollTop],
  };
})()`;

function assertVisible(rect, width, height, label) {
  assert(rect.width > 0 && rect.height > 0, `${label} has no usable area`);
  assert(rect.top >= -1 && rect.bottom <= height + 1, `${label} is vertically clipped`);
  assert(rect.left >= -1 && rect.right <= width + 1, `${label} is horizontally clipped`);
}

await withScrollBrowser(engine, async (browser) => {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [667, 320],
    [320, 480],
    [320, 240],
    [667, 240],
  ]) {
    await browser.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await browser.navigate(new URL('/learn?settings=appearance', base).href);
    await waitFor(browser, `document.querySelector('.settings-dialog__body')?.clientHeight > 0`);
    await delay(350);
    const initial = await browser.evaluate(inspectSettings);
    for (const key of ['panel', 'close', ...(initial.outerScroll ? [] : ['footer', 'body'])]) {
      assertVisible(initial[key], width, height, `Settings ${key} at ${width}×${height}`);
    }
    if (artifacts) {
      const shot = await browser.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(
        join(artifacts, `${engine}-settings-${width}x${height}.png`),
        Buffer.from(shot.data, 'base64'),
      );
    }
    await browser.evaluate(`window.__overlayBackground = [...document.querySelectorAll('*')]
      .filter(e => !e.closest('.settings-dialog-backdrop') && e.scrollHeight > e.clientHeight &&
        /auto|scroll/.test(getComputedStyle(e).overflowY))
      .map(e => ({ e, top: e.scrollTop, left: e.scrollLeft })); true;`);

    if (initial.scroller.max > 1) {
      await browser.evaluate(
        `document.querySelector('.settings-dialog__body button')?.focus({preventScroll:true})`,
      );
      await press(browser, 'PageDown');
      const keyboard = await browser.evaluate(inspectSettings);
      assert(
        keyboard.scroller.topOffset > 0,
        `Settings does not scroll with PageDown at ${width}×${height}`,
      );
      await browser.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: initial.scroller.left + 4,
        y: initial.scroller.top + initial.scroller.height / 2,
        deltaX: 0,
        deltaY: 100_000,
      });
      await delay(400);
      const bottom = await browser.evaluate(inspectSettings);
      assert(
        Math.abs(bottom.scroller.topOffset - bottom.scroller.max) <= 1,
        'Settings final content is unreachable',
      );
      assertVisible(bottom.footer, width, height, 'Settings footer after scrolling');
      assert(
        bottom.footer.bottom <= bottom.panel.bottom + 1 &&
          bottom.footer.top >= bottom.panel.top - 1,
        'Settings footer is clipped by its panel',
      );
      await browser.send('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x: initial.scroller.left + 4,
        y: initial.scroller.top + initial.scroller.height / 2,
        deltaX: 0,
        deltaY: -100_000,
      });
      await delay(400);
      assert(
        (await browser.evaluate(inspectSettings)).scroller.topOffset <= 1,
        'Settings start is unreachable',
      );
    }

    assert(
      await browser.evaluate(`window.__overlayBackground.every(({e,top,left}) =>
      e.scrollTop === top && e.scrollLeft === left)`),
      'Settings scroll moves the background',
    );
    assert.deepEqual(
      (await browser.evaluate(inspectSettings)).outer,
      initial.outer,
      'Settings moves the document',
    );

    await waitFor(
      browser,
      `!!document.querySelector('.settings-dialog__footer [data-save-to-account-hint] button')`,
    );
    await browser.evaluate(`(() => {
      window.__authTrigger = document.querySelector('.settings-dialog__footer [data-save-to-account-hint] button');
      window.__overflowBeforeAuth = [document.body.style.overflow, document.documentElement.style.overflow];
      window.__authTrigger.focus();
      window.__authTrigger.click();
    })()`);
    await waitFor(browser, `!!document.querySelector('.auth-popover-panel')`);
    await delay(500);
    await browser.evaluate(
      `document.querySelector('.auth-popover-panel button[aria-expanded="false"]')?.click()`,
    );
    await waitFor(browser, `!!document.querySelector('.auth-popover-submit')`);
    const auth = await browser.evaluate(`(() => {
      const p=document.querySelector('.auth-popover-panel'), b=p.querySelector('.auth-popover-panel__inner');
      return {panel:p.getBoundingClientRect().toJSON(),body:b.getBoundingClientRect().toJSON()};
    })()`);
    assertVisible(auth.panel, width, height, 'Nested sign-in panel');
    await browser.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x: auth.body.left + 4,
      y: auth.body.top + auth.body.height / 2,
      deltaX: 0,
      deltaY: 100_000,
    });
    await delay(400);
    const submit = await browser.evaluate(
      `document.querySelector('.auth-popover-submit').getBoundingClientRect().toJSON()`,
    );
    assertVisible(submit, width, height, 'Sign-in final action');
    assert(submit.bottom <= auth.panel.bottom + 1, 'Sign-in final action is clipped by its panel');
    await press(browser, 'Escape');
    await waitFor(browser, `!document.querySelector('.auth-popover-panel')`);
    assert(
      await browser.evaluate(`!!document.querySelector('.settings-dialog') &&
      document.activeElement === window.__authTrigger`),
      'Closing sign-in loses Settings or its trigger focus',
    );
    assert(
      await browser.evaluate(`JSON.stringify(window.__overflowBeforeAuth) ===
      JSON.stringify([document.body.style.overflow, document.documentElement.style.overflow])`),
      'Sign-in leaves scroll locked',
    );

    await press(browser, 'Escape');
    await waitFor(browser, `!document.querySelector('.settings-dialog')`);
    assert(
      await browser.evaluate(`!document.querySelector('.settings-dialog-backdrop')`),
      'Settings leaves a scroll blocker',
    );
    console.log(
      `PASS ${engine} settings ${width}×${height}: bounds, ${initial.scroller.max > 1 ? 'keyboard/wheel' : 'content fits'}, nested sign-in, focus, unlock`,
    );

    const searchButton = await browser.evaluate(`(() => {
      const r=document.querySelector('[aria-label="Open search"], [aria-keyshortcuts="Meta+K Control+K"]').getBoundingClientRect();
      return {x:r.left+r.width/2,y:r.top+r.height/2};
    })()`);
    if (engine === 'webkit') {
      await browser.evaluate(
        `document.querySelector('[aria-label="Open search"], [aria-keyshortcuts="Meta+K Control+K"]').focus({preventScroll:true})`,
      );
      await press(browser, 'Enter');
    } else {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await browser.send('Input.dispatchMouseEvent', {
          type,
          ...searchButton,
          button: 'left',
          clickCount: 1,
        });
      }
    }
    await waitFor(browser, `!!document.querySelector('.command-palette input')`);
    await browser.send('Input.insertText', { text: 'a' });
    await waitFor(
      browser,
      `document.querySelectorAll('.command-palette [role="option"]').length > 0`,
    );
    await delay(800);
    await press(browser, 'End');
    await delay(1100);
    const search = await browser.evaluate(`(() => {
      const p=document.querySelector('.command-palette'), input=p.querySelector('input');
      const active=document.getElementById(input.getAttribute('aria-activedescendant'));
      return {panel:p.getBoundingClientRect().toJSON(),
        footer:p.querySelector('.command-palette__footer').getBoundingClientRect().toJSON(),
        list:p.querySelector('.command-palette__list').getBoundingClientRect().toJSON(),
        active:active?.getBoundingClientRect().toJSON(),outer:[scrollX,scrollY]};
    })()`);
    for (const key of ['panel', 'footer', 'list', 'active']) {
      assert(search[key], `Search ${key} is missing`);
      assertVisible(search[key], width, height, `Search ${key}`);
    }
    assert(
      search.active.top >= search.list.top - 1 && search.active.bottom <= search.list.bottom + 1,
      `Keyboard-selected search result is clipped: ${JSON.stringify(search)}`,
    );
    assert.deepEqual(search.outer, [0, 0], 'Search focus moves the document');
    await press(browser, 'Escape');
    await waitFor(browser, `!document.querySelector('.command-palette')`);
    console.log(`PASS ${engine} search ${width}×${height}: bounds, final keyboard result, close`);
  }
});
