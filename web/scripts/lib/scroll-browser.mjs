import { pathToFileURL } from 'node:url';
import { withBrowser } from './browser-smoke.mjs';

export async function withScrollBrowser(engine, run) {
  if (engine === 'chromium') {
    return withBrowser(async (browser) => {
      browser.supportsTouchSwipes = true;
      browser.engine = engine;
      browser.version = (await browser.send('Browser.getVersion')).product;
      browser.resizeViewport = (width, height) =>
        browser.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          mobile: width < 768,
          deviceScaleFactor: 1,
        });
      await run(browser);
    });
  }
  if (engine !== 'webkit') throw new Error('SCROLL_SMOKE_BROWSER must be chromium or webkit');
  const configured = process.env.SCROLL_SMOKE_PLAYWRIGHT_PATH;
  const { webkit } = configured
    ? await import(pathToFileURL(configured).href)
    : await import('@playwright/test');
  const instance = await webkit.launch({ headless: true });
  let context = await instance.newContext();
  let page = await context.newPage();
  const browser = {
    engine,
    version: `WebKit ${instance.version()}`,
    supportsTouchSwipes: false,
    resizeViewport: (width, height) => page.setViewportSize({ width, height }),
    navigate: (url, timeoutMs = 45_000) =>
      page.goto(url, { waitUntil: 'load', timeout: timeoutMs }),
    evaluate: (expression) => page.evaluate(expression),
    async send(method, params) {
      if (method === 'Emulation.setDeviceMetricsOverride') {
        const cookies = await context.cookies();
        await context.close();
        context = await instance.newContext({
          viewport: { width: params.width, height: params.height },
          isMobile: false,
          hasTouch: false,
          deviceScaleFactor: 1,
        });
        await context.addCookies(cookies);
        page = await context.newPage();
        return {};
      }
      if (method === 'Network.setCookie') {
        await context.addCookies([
          { name: params.name, value: params.value, url: params.url, sameSite: params.sameSite },
        ]);
        return { success: true };
      }
      if (method === 'Input.dispatchMouseEvent') {
        await page.mouse.move(params.x, params.y);
        if (params.type === 'mouseWheel') await page.mouse.wheel(params.deltaX, params.deltaY);
        if (params.type === 'mousePressed')
          await page.mouse.down({
            button: params.button || 'left',
            clickCount: params.clickCount || 1,
          });
        if (params.type === 'mouseReleased')
          await page.mouse.up({
            button: params.button || 'left',
            clickCount: params.clickCount || 1,
          });
        return {};
      }
      if (method === 'Input.insertText') {
        await page.keyboard.insertText(params.text);
        return {};
      }
      if (method === 'Input.dispatchKeyEvent') {
        await page.keyboard[params.type === 'keyUp' ? 'up' : 'down'](params.key);
        return {};
      }
      if (method === 'Page.captureScreenshot') {
        return { data: (await page.screenshot({ type: 'png' })).toString('base64') };
      }
      throw new Error(`Unsupported WebKit scrolling command: ${method}`);
    },
  };
  try {
    await run(browser);
  } finally {
    await context.close();
    await instance.close();
  }
}
