import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { withBrowser } from '../lib/browser-smoke.mjs';
import { checkPrimaryContrast } from './theme-contrast.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';

const SMOKE_NAME = 'check:landing-visual';

const baseUrl = new globalThis.URL(
  '/',
  globalThis.process.env.LINEAR_LEARN_URL ?? 'http://127.0.0.1:4321/',
);
assertDirectDevelopmentQaOrigin(baseUrl, 'LINEAR_LEARN_URL');
const configuredOutput = globalThis.process.env.LANDING_SCREENSHOT_DIR?.trim();
const outputDir = configuredOutput
  ? resolve(configuredOutput)
  : await mkdtemp(join(tmpdir(), 'linear-learn-landing-visual-'));

// This smoke drives a REAL running app (dev server or a deployed origin): it
// clicks the hero CTA and follows the navigation, which a bare static dist
// cannot serve. Without this probe an unreachable base URL died with "Timed out
// waiting for Chrome event Page.loadEventFired", which reads as a browser bug
// rather than "nothing is listening".
async function requireReachableApp(url) {
  const target = new globalThis.URL(url);
  try {
    const controller = new globalThis.AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 5_000);
    const response = await globalThis.fetch(target, { signal: controller.signal });
    globalThis.clearTimeout(timer);
    if (response.ok || response.status === 304) return;
    globalThis.console.error(`${SMOKE_NAME}: ${target.href} answered HTTP ${response.status}.`);
  } catch (error) {
    globalThis.console.error(`${SMOKE_NAME}: cannot reach ${target.href} (${error.message}).`);
  }
  globalThis.console.error('');
  globalThis.console.error('This smoke needs the app AND its API running. Start one, then re-run:');
  globalThis.console.error(
    '  npm run dev                     # then LINEAR_LEARN_URL=http://localhost:4321/',
  );
  globalThis.console.error('  LINEAR_LEARN_URL=https://linearbits.com/ npm run ' + SMOKE_NAME);
  globalThis.process.exit(1);
}

const viewports = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'tablet', width: 934, height: 774 },
  { name: 'mobile', width: 390, height: 844 },
];

const delay = (ms) => new Promise((resolveDelay) => globalThis.setTimeout(resolveDelay, ms));

// Jobs search shares CTA styling; identify Learn's entry by its destination.
const HERO_CTA_SELECTOR = '.lb-band--hero a[href="/start#room"]';

async function openLearnFromCompany(browser, viewport) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const opened = await browser.evaluate(`(() => {
      const link = [...document.querySelectorAll('main .lb-band--hero a.lb-btn--primary[href]')].find(
        (element) =>
          element.origin === location.origin &&
          (element.pathname === '/learn/studio' || element.pathname === '/learn') &&
          element.checkVisibility(),
      );
      if (!link) return false;
      const scroller = document.querySelector('.lb-landing__scroll');
      if (
        document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 ||
        (scroller && scroller.scrollWidth > scroller.clientWidth + 1)
      ) {
        throw new Error('Platform home has horizontal overflow.');
      }
      link.click();
      return true;
    })()`);
    if (opened) {
      const readyBy = Date.now() + 15_000;
      while (Date.now() < readyBy) {
        const ready = await browser.evaluate(`(
          (location.pathname === '/learn/studio' && !!document.querySelector('main[data-route="workspace"]')) ||
          (location.pathname === '/learn' && !!document.querySelector('main[data-route="learn"]'))
        )`);
        if (ready) return;
        await delay(100);
      }
      throw new Error(`${viewport}: Platform hero primary CTA did not open Learn.`);
    }
    await delay(100);
  }
  throw new Error(`${viewport}: the platform home did not offer a primary Learn CTA.`);
}

async function waitForLanding(browser) {
  const deadline = Date.now() + 15_000;
  let state;
  do {
    state = await browser.evaluate(`(() => {
      const shell = document.querySelector('.lb-landing[data-testid="learn-landing"]');
      const launcher = document.querySelector('.lb-fb-launcher');
      const header = document.querySelector('header.lb-header');
      const brandButton = header?.querySelector('button.lb-header__brand');
      // Tablets and desktops render Primary navigation; phones put navigation in the menu button/drawer.
      const visibleWayfinding = [...document.querySelectorAll(
        'nav[aria-label="Primary navigation"], button.lb-header__menu-btn',
      )]
        .find((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        });
      const navReady = Boolean(visibleWayfinding);
      const scroller = document.querySelector('.lb-landing__scroll');
      const heroHeading = document.querySelector('.lb-band--hero h1');
      const heroPrimary = document.querySelector(${JSON.stringify(HERO_CTA_SELECTOR)});
      const heroHeadingRect = heroHeading?.getBoundingClientRect();
      const heroPrimaryRect = heroPrimary?.getBoundingClientRect();
      const launcherStyle = launcher ? getComputedStyle(launcher) : null;
      return {
        ready: Boolean(
          location.pathname === '/' && shell && launcher && header && brandButton && navReady && scroller
        ),
        pathname: location.pathname,
        viewport: { width: innerWidth, height: innerHeight },
        shell: Boolean(shell),
        header: Boolean(header),
        brand: Boolean(brandButton),
        navigation: navReady,
        scroller: Boolean(scroller),
        heroCopyVisible: Boolean(
          heroHeadingRect &&
          heroHeadingRect.width > 0 &&
          heroHeadingRect.height > 0 &&
          heroPrimaryRect &&
          heroPrimaryRect.width > 0 &&
          heroPrimaryRect.height > 0
        ),
        horizontalOverflow: Boolean(
          document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 ||
          (scroller && scroller.scrollWidth > scroller.clientWidth + 1)
        ),
        feedbackFixed: launcherStyle?.position === 'fixed',
        feedbackBottomRight: launcher?.getAttribute('data-placement') === 'bottom-right',
      };
    })()`);
    if (state?.ready) return state;
    await delay(100);
  } while (Date.now() < deadline);
  throw new Error(`Landing page did not become ready: ${JSON.stringify(state)}`);
}

/** The hero opens the free Two Sum room tour. */
const heroCtaExpects = (href) => {
  const url = new globalThis.URL(href);
  return url.pathname === '/start' && url.hash === '#room';
};

async function verifyHeroCta(browser) {
  const label = await browser.evaluate(`(() => {
    const button = document.querySelector(${JSON.stringify(HERO_CTA_SELECTOR)});
    if (!(button instanceof HTMLElement)) return null;
    const name = button.getAttribute('aria-label') || button.textContent.trim();
    button.click();
    return name;
  })()`);
  if (!label) throw new Error('The hero CTA was not available.');

  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const href = String(await browser.evaluate('location.href'));
    if (heroCtaExpects(href)) return;
    await delay(100);
  }
  throw new Error(`Hero CTA "${label}" did not open the Two Sum free room.`);
}

await requireReachableApp(baseUrl);
await mkdir(outputDir, { recursive: true });

await withBrowser(async (browser) => {
  for (const viewport of viewports) {
    await browser.send('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: viewport.name === 'mobile',
    });
    await browser.navigate(new globalThis.URL('/company', baseUrl).href);
    await openLearnFromCompany(browser, viewport.name);
    await browser.navigate(baseUrl.href);
    const state = await waitForLanding(browser);
    if (viewport === viewports[0]) await checkPrimaryContrast(browser);

    if (state.horizontalOverflow) {
      throw new Error(`${viewport.name}: landing page has horizontal overflow.`);
    }
    if (!state.heroCopyVisible) {
      throw new Error(`${viewport.name}: landing hero heading or primary CTA is hidden.`);
    }
    if (!state.feedbackFixed || !state.feedbackBottomRight) {
      throw new Error(`${viewport.name}: feedback launcher is not a floating bottom-right button.`);
    }

    // Let the hero settle (image decode, reveal transitions) so the captured
    // artifact shows the finished page, not a half-drawn frame.
    await delay(1200);

    // The journey map's hand-written notes live in the gutter by contract: a
    // note whose box crosses a station card is the fastest "unfinished" signal
    // a premium reader gets, and copy changes reintroduce it silently. Desktop
    // only — the notes are display:none under 1100px.
    const collisions = await browser.evaluate(`(() => {
      const boxes = (sel) => [...document.querySelectorAll(sel)]
        .filter((el) => getComputedStyle(el).display !== 'none')
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0);
      const hits = [];
      for (const note of boxes('.lp-stop__note')) {
        for (const card of boxes('.lp-stop__card')) {
          const a = note.r, b = card.r;
          const overlap = a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          if (overlap) hits.push(note.el.textContent.trim().slice(0, 40));
        }
      }
      return hits;
    })()`);
    if (Array.isArray(collisions) && collisions.length > 0) {
      throw new Error(
        `${viewport.name}: hand-written note(s) overlap a product card: ${collisions.join(' | ')}`,
      );
    }

    const screenshot = await browser.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: false,
    });
    await writeFile(
      join(outputDir, `${viewport.name}-${viewport.width}x${viewport.height}.png`),
      screenshot.data,
      'base64',
    );
    await verifyHeroCta(browser);
  }
});

globalThis.console.log(`Landing visual smoke passed at ${viewports.length} viewports.`);
globalThis.console.log(`Screenshots: ${outputDir}`);
