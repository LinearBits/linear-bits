// Run against a local guest app with the same Playwright path as check:scroll-layout.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const base = new URL(process.argv[2]);
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname));
const configured = process.env.SCROLL_SMOKE_PLAYWRIGHT_PATH;
const { webkit } = await import(configured ? pathToFileURL(configured).href : 'playwright');
const browser = await webkit.launch();

async function checkReplay(page, method) {
  const body = page.locator('.problem-animation-dialog__body');
  const tab = page.locator('.problem-animation-dialog__tabs button').filter({ hasText: method });
  await tab.click();
  await page.locator('.problem-animation-dialog__body[aria-label="' + method + '"]').waitFor();
  await body.locator('.anim-replay__board:not([aria-busy]) .anim-transport').waitFor();
  const visible = () =>
    body.evaluate((panel) => {
      const bounds = panel.getBoundingClientRect();
      const buttons = [...panel.querySelectorAll('.anim-transport button')];
      return (
        buttons.length > 0 &&
        buttons.every((button) => {
          const { top, bottom, left, right } = button.getBoundingClientRect();
          return (
            top >= bounds.top &&
            bottom <= bounds.bottom &&
            bottom <= panel.ownerDocument.defaultView.innerHeight &&
            left >= bounds.left &&
            right <= bounds.right &&
            button.contains(
              panel.ownerDocument.elementFromPoint((left + right) / 2, (top + bottom) / 2),
            )
          );
        })
      );
    });
  // Playwright click() auto-scrolls even overflow:hidden containers. Test real wheel
  // reachability first, including after switching back to the reference replay.
  const box = await body.boundingBox();
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  for (let i = 0; i < 15 && !(await visible()); i++) {
    await page.mouse.wheel(0, 36);
    await page.waitForTimeout(100);
  }
  assert(
    await visible(),
    method + ' controls unreachable at ' + JSON.stringify(page.viewportSize()),
  );
  const count = body.locator('.anim-transport__count');
  const before = await count.innerText();
  await body.getByRole('button', { name: 'Next step', exact: true }).click();
  assert.notEqual(await count.innerText(), before);
}

try {
  for (const width of [388, 875]) {
    for (const [item, alternate, reference] of [
      ['two-sum-sorted', 'Per-index complement search', 'Two pointers'],
      ['prep-arrays-two-sum', 'Brute-force pairs', 'Hash map'],
    ]) {
      const page = await browser.newPage({ viewport: { width, height: 480 } });
      await page.goto(new URL('/learn/studio?item=' + item + '&focus=problem', base).href);
      await page.locator('.two-sum-steps__anim-btn:visible').first().click();
      await checkReplay(page, alternate);
      await checkReplay(page, reference);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
