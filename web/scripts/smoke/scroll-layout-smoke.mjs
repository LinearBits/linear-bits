import { scrollRouteInventory } from '../lib/scroll-route-inventory.mjs';
import { expectedScrollInterior } from '../lib/scroll-route-contract.mjs';
import { checkPublicScrollHistory } from '../lib/scroll-navigation.mjs';
import { withScrollBrowser } from '../lib/scroll-browser.mjs';
import { assertSmokeIdentity, resolveSmokeSession } from '../lib/all-routes-smoke-contract.mjs';
import {
  assertScrollAdmin,
  assertScrollGeometry,
  classifyScrollCoverage,
  summarizeScrollResults,
} from '../lib/scroll-smoke-contract.mjs';
import { assertDirectDevelopmentQaOrigin } from '../lib/development-qa-origin.mjs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const baseUrl = new URL(process.env.LINEAR_LEARN_URL || 'http://localhost:4321/');
assertDirectDevelopmentQaOrigin(baseUrl, 'LINEAR_LEARN_URL');
const apiUrl = new URL(process.env.LINEAR_LEARN_API_URL || baseUrl.href);
if (!process.env.LINEAR_LEARN_API_URL && ['localhost', '127.0.0.1'].includes(baseUrl.hostname))
  apiUrl.port = '8070';
assertDirectDevelopmentQaOrigin(apiUrl, 'LINEAR_LEARN_API_URL');
const cookieFile = process.env.LINEAR_LEARN_SMOKE_SESSION_COOKIE_FILE;
if (cookieFile && process.env.LINEAR_LEARN_SMOKE_SESSION_COOKIE)
  throw new Error('Configure one session cookie input, not both.');
if (cookieFile && (await stat(cookieFile)).mode & 0o077)
  throw new Error('The session cookie file must be readable only by its owner.');
const session = resolveSmokeSession(
  process.env.LINEAR_LEARN_SMOKE_ROLE,
  cookieFile ? await readFile(cookieFile, 'utf8') : process.env.LINEAR_LEARN_SMOKE_SESSION_COOKIE,
);
const requireAdmin = process.env.SCROLL_SMOKE_REQUIRE_ADMIN === '1';
const adminRole = process.env.SCROLL_SMOKE_ADMIN_ROLE;
const engine = process.env.SCROLL_SMOKE_BROWSER || 'chromium';
const inputRoutes = new Set(
  (
    process.env.SCROLL_SMOKE_INPUT_ROUTES ||
    (requireAdmin ? '/none' : session.authenticated ? '/profile' : '/,/home')
  ).split(','),
);
const enabledInputs = new Set(
  (process.env.SCROLL_SMOKE_INTERACTIONS || 'wheel,touch,keyboard').split(','),
);
const reportPath = process.env.SCROLL_SMOKE_REPORT;
const results = [];
const navigationResults = [];
const sessionChecks = [];
let browserVersion;
let dismissedTours = 0;
let dismissedInterviewSetup = 0;

const routeSource = await readFile(
  new URL('../../src/lib/navigation/routeManifest.generated.ts', import.meta.url),
  'utf8',
);
const missingPath = `/missing-${'long-path-'.repeat(30)}`;
const routes =
  process.env.SCROLL_SMOKE_ROUTES?.split(',')
    .map((route) => route.trim())
    .filter(Boolean) ||
  scrollRouteInventory({
    routeSource,
    adminSource: requireAdmin
      ? await readFile(
          new URL('../../src/surfaces/platform/admin/shell/adminRegistry.tsx', import.meta.url),
          'utf8',
        )
      : '',
    role: session.role,
    admin: requireAdmin,
    missingPath,
  });
const screenshotDir = process.env.SCROLL_SMOKE_SCREENSHOT_DIR;
if (screenshotDir) await mkdir(screenshotDir, { recursive: true });
const defaultViewports = [
  { width: 1280, height: 720, mobile: false },
  { width: 320, height: 640, mobile: true },
  { width: 667, height: 320, mobile: true },
];
const viewports = process.env.SCROLL_SMOKE_VIEWPORTS
  ? process.env.SCROLL_SMOKE_VIEWPORTS.split(',').map((value) => {
      const match = /^(\d{3,4})x(\d{3,4})$/.exec(value.trim());
      if (!match) throw new Error('SCROLL_SMOKE_VIEWPORTS must contain WIDTHxHEIGHT pairs.');
      const width = Number(match[1]),
        height = Number(match[2]);
      if (width < 200 || height < 120 || width > 3840 || height > 2160)
        throw new Error('Unsupported scroll viewport dimensions.');
      return { width, height, mobile: width < 768 };
    })
  : defaultViewports;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failures = [];

async function screenshot(browser, name) {
  if (!screenshotDir) return;
  await delay(500);
  await browser.evaluate(
    'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
  );
  const shot = await browser.send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: false,
  });
  await writeFile(join(screenshotDir, `${name}.png`), shot.data, 'base64');
}

async function waitForContent(browser) {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    const ready = await browser.evaluate(`(() => {
      const main = document.querySelector('#main-content, .admin-app-shell');
      return Boolean(main && main.innerText.trim().length > 30 &&
        !/^(Loading|Preparing)\\b/.test(main.innerText.trim()));
    })()`);
    if (ready) {
      await delay(600);
      if (
        !(await browser.evaluate(
          `Boolean(document.querySelector('#main-content, .admin-app-shell')?.innerText.trim())`,
        ))
      )
        continue;
      await browser.evaluate(`(() => {
        const reject = [...document.querySelectorAll('[aria-label="Cookie preferences"] button')]
          .find((button) => button.textContent.trim() === 'Reject');
        reject?.click();
        document.querySelector('button[aria-label="Close the tour"]')?.click();
      })()`);
      let quiet = 0;
      for (let attempt = 0; attempt < 12 && quiet < (session.authenticated ? 3 : 1); attempt += 1) {
        const skipped = await browser.evaluate(`(() => {
          const button = document.querySelector('.tour__card button[aria-label="Skip the walkthrough"]');
          button?.click();
          const setup=document.querySelector('.interview-setup-dialog__skip');
          setup?.click();
          return {tour:Boolean(button),setup:Boolean(setup)};
        })()`);
        if (skipped.tour || skipped.setup) {
          dismissedTours += Number(skipped.tour);
          dismissedInterviewSetup += Number(skipped.setup);
          quiet = 0;
        } else quiet += 1;
        await delay(400);
      }
      const pendingTour = await browser.evaluate(`(() => {
        const el=document.querySelector('.tour__card');
        return el ? {text:el.innerText.slice(0,300),buttons:[...el.querySelectorAll('button')].map(b=>({label:b.getAttribute('aria-label'),text:b.textContent}))} : null;
      })()`);
      if (pendingTour)
        throw new Error(
          `Optional walkthrough did not dismiss; page scrolling remains intentionally locked: ${JSON.stringify(pendingTour)}`,
        );
      return;
    }
    await delay(100);
  }
  throw new Error('Page content did not become ready');
}

async function inspectPage(browser, interiorContract) {
  return browser.evaluate(`(() => {
    const main = document.querySelector('#main-content, .admin-app-shell');
    if (!main) throw new Error('Page content changed after readiness; use a stable preview for final verification');
    const label = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
      (typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).slice(0, 3).join('.') : '');
    const insideClosedDetails = el => {
      for(let p=el.parentElement;p;p=p.parentElement){
        if(p.matches('details:not([open])') && !p.querySelector(':scope > summary')?.contains(el))return true;
      }
      return false;
    };
    const visible = (el) => {
      if(insideClosedDetails(el))return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[aria-hidden=true], [inert]');
    };
    const all = [...main.querySelectorAll('*')];
    const rendered = el => !insideClosedDetails(el) && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[aria-hidden=true],[inert]') && el.getClientRects().length > 0;
    const collapsedScrollers = all.filter(el => rendered(el) && el.clientWidth > 0 && el.clientHeight === 0 && el.scrollHeight > 2 && /auto|scroll/.test(getComputedStyle(el).overflowY)).map(label);
    const horizontal = all.filter(el => visible(el) && /auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 2);
    for(const [index,el] of horizontal.entries())el.setAttribute('data-scroll-smoke-x',String(index));
    const scrolling = all.filter((el) => visible(el) &&
      /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 2);
    const primary = scrolling.filter((el) => !scrolling.some((parent) => parent !== el && parent.contains(el)));
    for (const [index, el] of scrolling.entries()) el.setAttribute('data-scroll-smoke', String(index));
    const text = main.innerText;
    const interiorSelector = ${JSON.stringify(interiorContract?.selector || '')};
    const interiorReady = Boolean(interiorSelector && [...main.querySelectorAll(interiorSelector)].some(visible));
    const headingText = [...main.querySelectorAll('h1,h2,[role=alert]')].map(el => el.textContent).join(' ');
    return {
      location: location.pathname + location.search + location.hash,
      coverageEvidence: {
        interiorReady,
        loading: Boolean(main.querySelector('[data-route-skeleton], [aria-busy="true"]')),
        accessGate: Boolean(main.querySelector('.product-auth-gate, [data-testid^="feature-plan-gate-"], [aria-label="Sign in with password or phone"]')) || /Access denied|Sign in to (?:continue|access)|Admin API unreachable|Backend unavailable/i.test(headingText),
        missing: /This page does not exist|Page not found|not found/i.test(headingText),
        unavailable: /is unavailable|paused for maintenance/i.test(text.slice(0,500)),
        error: /Something went wrong|Unable to load|Could not load|Couldn't load|Failed to load|could not be opened/i.test(headingText + text.slice(0,500)),
      },
      primaryCount: primary.length,
      collapsedScrollers,
      horizontalScrollers: horizontal.map((el,index)=>({index:'x'+index,selector:'[data-scroll-smoke-x="'+index+'"]',label:label(el),rect:el.getBoundingClientRect().toJSON()})),
      documentOverflow: [document.documentElement.scrollWidth - document.documentElement.clientWidth,
        document.documentElement.scrollHeight - document.documentElement.clientHeight],
      rootScroll: [window.scrollX, window.scrollY],
      viewportTop: document.querySelector('.app-viewport')?.getBoundingClientRect().top ?? 0,
      rootTop: document.getElementById('root')?.getBoundingClientRect().top ?? 0,
      visualPageTop: window.visualViewport?.pageTop ?? 0,
      unownedOverflow: primary.length === 0 ? main.scrollHeight - main.clientHeight : 0,
      scrollers: scrolling.map((el, index) => ({
        index, primary: primary.includes(el), label: label(el), horizontalOverflow: el.scrollWidth - el.clientWidth,
        overflowCulprits: el.scrollWidth > el.clientWidth + 2
          ? [...el.querySelectorAll('*')].filter((node) => {
              if (!visible(node)) return false;
              for (let p = node.parentElement; p && p !== el; p = p.parentElement) {
                if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return false;
              }
              const r = node.getBoundingClientRect();
              const er = el.getBoundingClientRect();
              return r.right > er.right + 2 || (!/auto|scroll/.test(getComputedStyle(node).overflowX) && node.scrollWidth > el.clientWidth + 2);
            }).slice(0, 12).map((node) => ({
              label: label(node),
              right: Math.round(node.getBoundingClientRect().right),
              width: Math.round(node.getBoundingClientRect().width),
              scrollWidth: node.scrollWidth,
              overflowX: getComputedStyle(node).overflowX,
            }))
          : [],
        tableScrollOwner: /auto|scroll/.test(getComputedStyle(el).overflowX) && [...el.querySelectorAll('table,[role=table]')].some(table => {
          if(table.getBoundingClientRect().width <= el.clientWidth + 2)return false;
          for(let parent=table.parentElement;parent&&parent!==el;parent=parent.parentElement){
            if(/auto|scroll/.test(getComputedStyle(parent).overflowX)&&parent.scrollWidth>parent.clientWidth+2)return false;
          }
          return true;
        }),
        maxScroll: el.scrollHeight - el.clientHeight, rect: el.getBoundingClientRect().toJSON(),
      })),
    };
  })()`);
}

async function checkScroller(browser, scroller, viewport, axis = 'y') {
  const selector = scroller.selector || `[data-scroll-smoke="${scroller.index}"]`;
  await browser.evaluate(
    `document.querySelector(${JSON.stringify(selector)}).scrollTo({ top: 0, left: 0, behavior: 'instant' })`,
  );
  await browser.evaluate(
    'new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))',
  );
  const point = await browser.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (el.clientHeight < 1) return null;
    const rect = el.getBoundingClientRect();
    let left = Math.max(0, rect.left), right = Math.min(${viewport.width}, rect.right);
    let top = Math.max(0, rect.top), bottom = Math.min(${viewport.height}, rect.bottom);
    for(let parent=el.parentElement;parent;parent=parent.parentElement){
      const style=getComputedStyle(parent), bounds=parent.getBoundingClientRect();
      if(/auto|scroll|hidden|clip/.test(style.overflowX)){left=Math.max(left,bounds.left);right=Math.min(right,bounds.right);}
      if(/auto|scroll|hidden|clip/.test(style.overflowY)){top=Math.max(top,bounds.top);bottom=Math.min(bottom,bounds.bottom);}
    }
    if(right<=left||bottom<=top)return null;
    for (const fx of [0.5, 0.15, 0.85, 0.01, 0.99]) {
      for (const fy of [0.35, 0.15, 0.75, 0.95]) {
        const x = left + (right - left) * fx, y = top + (bottom - top) * fy;
        const hit = document.elementFromPoint(x, y);
        if (!hit || !el.contains(hit)) continue;
        let target = hit;
        while (target !== el) {
          const style=getComputedStyle(target);
          const nestedRange=${axis === 'x' ? 'target.scrollWidth-target.clientWidth' : 'target.scrollHeight-target.clientHeight'};
          if(style.position==='fixed'||(/auto|scroll/.test(style.${axis === 'x' ? 'overflowX' : 'overflowY'})&&nestedRange>2))break;
          target=target.parentElement;
        }
        if (target === el) return { x, y };
      }
    }
    return null;
  })()`);
  if (!point) {
    const obstruction = await browser.evaluate(`(() => {
      const el=document.querySelector(${JSON.stringify(selector)}), r=el.getBoundingClientRect();
      const x=Math.max(0,Math.min(innerWidth-1,r.x+r.width/2));
      const y=Math.max(0,Math.min(innerHeight-1,r.y+r.height/2));
      const hit=document.elementFromPoint(x,y);
      return {rect:r.toJSON(),clientHeight:el.clientHeight,scrollHeight:el.scrollHeight,
        hit:hit?.outerHTML.slice(0,500),dialogs:[...document.querySelectorAll('[role=dialog],.tour__card')].map(d=>({className:d.className,rect:d.getBoundingClientRect().toJSON()}))};
    })()`);
    throw new Error(
      `${scroller.label}: no visible scroll area is available; ${JSON.stringify(obstruction)}`,
    );
  }
  const { x, y } = point;
  const hit = await browser.evaluate(`(() => {
    const chain = [];
    let el = document.elementFromPoint(${x}, ${y});
    while (el && chain.length < 12) {
      const style = getComputedStyle(el);
      chain.push({ tag: el.tagName, id: el.id, className: String(el.className).slice(0, 160),
        clientHeight: el.clientHeight, scrollHeight: el.scrollHeight, overflowY: style.overflowY,
        rect: el.getBoundingClientRect().toJSON() });
      el = el.parentElement;
    }
    return { x: ${x}, y: ${y}, chain };
  })()`);
  let state;
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const remaining = await browser.evaluate(`(() => {
      const el=document.querySelector(${JSON.stringify(selector)});
      return ${axis === 'x' ? 'el.scrollWidth-el.clientWidth-Math.abs(el.scrollLeft)' : 'el.scrollHeight-el.clientHeight-el.scrollTop'};
    })()`);
    const distance = Math.max(1, Math.min(4000, remaining));
    await browser.send('Input.dispatchMouseEvent', {
      type: 'mouseWheel',
      x,
      y,
      deltaX:
        axis === 'x'
          ? (await browser.evaluate(
              `getComputedStyle(document.querySelector(${JSON.stringify(selector)})).direction==='rtl'`,
            ))
            ? -distance
            : distance
          : 0,
      deltaY: axis === 'y' ? distance : 0,
    });
    await delay(150);
    state = await browser.evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      return { top: ${axis === 'x' ? 'Math.abs(el.scrollLeft)' : 'el.scrollTop'}, remaining: ${axis === 'x' ? 'el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft)' : 'el.scrollHeight - el.clientHeight - el.scrollTop'},
        rootScroll: [window.scrollX, window.scrollY],
        viewportTop: document.querySelector('.app-viewport')?.getBoundingClientRect().top ?? 0,
        rootTop: document.getElementById('root')?.getBoundingClientRect().top ?? 0,
        visualPageTop: window.visualViewport?.pageTop ?? 0 };
    })()`);
    if (state.remaining <= 2) break;
  }
  if (state.remaining > 2)
    throw new Error(
      `${scroller.label}: wheel cannot reach bottom (top ${Math.round(state.top)}px, ${Math.round(state.remaining)}px remaining); hit ${JSON.stringify(hit)}`,
    );
  if (
    state.rootScroll.some((value) => Math.abs(value) > 1) ||
    Math.abs(state.viewportTop) > 1 ||
    Math.abs(state.rootTop) > 1 ||
    Math.abs(state.visualPageTop) > 1
  )
    throw new Error('Wheel moved the document outside its app viewport');
  await delay(500);
}

async function checkDrawer(browser, viewport) {
  if (!viewport.mobile) return;
  await browser.navigate(new URL('/home', baseUrl).href);
  await waitForContent(browser);
  const opened = await browser.evaluate(`(() => {
    const button = document.querySelector('[aria-label="Open navigation menu"]');
    button?.click();
    return Boolean(button);
  })()`);
  if (!opened) throw new Error('Mobile navigation opener is missing');
  const deadline = Date.now() + 10_000;
  let nav;
  while (Date.now() < deadline) {
    nav = await browser.evaluate(`(() => {
      const panel = document.querySelector('#app-header-mobile-drawer[open] .app-header-drawer__panel');
      const el = panel?.querySelector('.app-header-drawer__nav');
      if (!el || panel.getAnimations().some(a => a.pending || a.playState === 'running')) return null;
      el.setAttribute('data-scroll-smoke', 'drawer');
      return { index: 'drawer', label: 'mobile navigation', rect: el.getBoundingClientRect().toJSON() };
    })()`);
    if (nav) break;
    await delay(50);
  }
  if (!nav) throw new Error('Mobile navigation did not finish opening within 10 seconds');
  const { width, height, top, bottom, left, right } = nav.rect;
  if (
    width < 1 ||
    height < 1 ||
    top < -1 ||
    left < -1 ||
    bottom > viewport.height + 1 ||
    right > viewport.width + 1
  ) {
    throw new Error(
      `Mobile navigation does not fit the available viewport: ${JSON.stringify(nav.rect)}`,
    );
  }
  await checkScroller(browser, nav, viewport);
  await screenshot(browser, `${viewport.width}x${viewport.height}-drawer-bottom`);
  await browser.evaluate(`document.querySelector('[aria-label="Close navigation menu"]')?.click()`);
}

async function checkInputs(browser, scroller, viewport) {
  const passed = [],
    unsupported = [];
  if (!scroller) return { passed, unsupported: ['page-fits-without-scrolling'] };
  const selector = scroller.selector || `[data-scroll-smoke="${scroller.index}"]`;
  const reset = () =>
    browser.evaluate(
      `document.querySelector(${JSON.stringify(selector)}).scrollTo({top:0,behavior:'instant'})`,
    );
  const top = () =>
    browser.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollTop`);
  if (viewport.mobile && enabledInputs.has('touch')) {
    if (!browser.supportsTouchSwipes) unsupported.push('native-touch-swipe');
    else {
      await reset();
      const point = await browser.evaluate(`(() => {
        const el=document.querySelector(${JSON.stringify(selector)}), r=el.getBoundingClientRect();
        const t=Math.max(0,r.top), b=Math.min(innerHeight,r.bottom);
        const exposed=(x,y)=>{
          let target=document.elementFromPoint(x,y);
          if(!target||!el.contains(target)) return false;
          while(target!==el){const s=getComputedStyle(target);if(s.position==='fixed'||s.touchAction==='none'||(s.touchAction.includes('pan-x')&&!s.touchAction.includes('pan-y'))||target.draggable||target.tagName==='CANVAS')return false;target=target.parentElement;}
          return true;
        };
        for(const fx of [.15,.5,.85])for(const fy of [.8,.55]){
          const x=r.left+r.width*fx,y1=t+(b-t)*fy,y2=t+(b-t)*.15;
          if(exposed(x,y1)&&exposed(x,y2))return{x,y1,y2};
        }
        return null;
      })()`);
      if (!point) unsupported.push('touch-target-obscured');
      else {
        const touch = (y) => ({ x: point.x, y, radiusX: 2, radiusY: 2, force: 1, id: 0 });
        await browser.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [touch(point.y1)],
        });
        for (let i = 1; i <= 6; i++) {
          await browser.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [touch(point.y1 + ((point.y2 - point.y1) * i) / 6)],
          });
          await delay(20);
        }
        await browser.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await delay(400);
        if ((await top()) < 5)
          throw new Error(`${scroller.label}: native touch swipe did not move content`);
        passed.push('touch');
      }
    }
  }
  if (enabledInputs.has('keyboard')) {
    await reset();
    const focus = await browser.evaluate(`(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const el=document.querySelector(${JSON.stringify(selector)});
      const target = [...el.querySelectorAll('a[href],button:enabled')].find(e => {
        // PageDown goes to the nearest scrollable ancestor, e.g. the profile sidebar.
        for (let node = e.parentElement; node && node !== el; node = node.parentElement) {
          if (node.scrollHeight > node.clientHeight + 1 &&
              ['auto', 'scroll'].includes(getComputedStyle(node).overflowY)) return false;
        }
        const r = e.getBoundingClientRect();
        return e.tabIndex >= 0 && r.width > 0 && r.height > 0 &&
          !e.closest('[aria-hidden="true"],[inert],[role=tablist],[role=menu],[role=listbox]') &&
          !e.matches('[role=tab],[role=menuitem]') && getComputedStyle(e).visibility === 'visible';
      });
      if (!target) return null;
      target.focus();
      if (document.activeElement !== target) throw new Error('Keyboard target did not receive focus');
      return {top: el.scrollTop, tag: target.tagName, className: target.classList[0] || ''};
    })()`);
    if (!focus) unsupported.push('no-native-keyboard-target');
    else {
      for (const type of ['keyDown', 'keyUp'])
        await browser.send('Input.dispatchKeyEvent', {
          type,
          key: 'PageDown',
          code: 'PageDown',
          windowsVirtualKeyCode: 34,
        });
      await delay(400);
      if ((await top()) <= focus.top + 2)
        throw new Error(
          `${scroller.label}: PageDown did not scroll from ${focus.tag}.${focus.className}`,
        );
      for (const type of ['keyDown', 'keyUp'])
        await browser.send('Input.dispatchKeyEvent', {
          type,
          key: 'Home',
          code: 'Home',
          windowsVirtualKeyCode: 36,
        });
      await delay(400);
      if ((await top()) > 2)
        throw new Error(`${scroller.label}: Home did not return to the beginning`);
      passed.push('keyboard');
    }
  }
  const moved = await browser.evaluate(
    `Math.abs(scrollY)>1||Math.abs(document.getElementById('root').getBoundingClientRect().top)>1||Math.abs(visualViewport?.pageTop||0)>1`,
  );
  if (moved) throw new Error('Input moved the outer document');
  return { passed, unsupported };
}

await withScrollBrowser(engine, async (browser) => {
  browserVersion = browser.version;
  if (session.authenticated) {
    const installed = await browser.send('Network.setCookie', {
      name: 'linear_pad_session',
      value: session.sessionCookie,
      url: apiUrl.href,
      path: '/',
      sameSite: 'Lax',
    });
    if (!installed.success) throw new Error('Could not install the designated scrolling session.');
  }
  for (const viewport of viewports) {
    await browser.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1 });
    await browser.navigate(baseUrl.href);
    await waitForContent(browser);
    const identity = await browser.evaluate(
      `fetch(${JSON.stringify(new URL('/api/auth/me', apiUrl).href)}, {credentials:'include',cache:'no-store'}).then(async r => ({status:r.status,body:r.status===204?null:await r.json().catch(()=>null)}))`,
    );
    assertSmokeIdentity(session.role, identity);
    assertScrollAdmin(identity, requireAdmin, adminRole);
    console.log(
      `Verified ${session.role}${requireAdmin ? ' admin' : ''} session; browser=${engine}.`,
    );

    sessionChecks.push({
      viewport: `${viewport.width}x${viewport.height}`,
      role: session.role,
      admin: requireAdmin,
      adminRole,
      entryScripts: await browser.evaluate(
        `[...document.scripts].map(script=>script.src).filter(Boolean)`,
      ),
      entryStylesheets: await browser.evaluate(
        `[...document.querySelectorAll('link[rel=stylesheet]')].map(link=>link.href)`,
      ),
    });
    for (const route of routes) {
      const name = `${viewport.width}×${viewport.height} ${route}`;
      try {
        await browser.navigate(new URL(route, baseUrl).href);
        await waitForContent(browser);
        await browser.evaluate(
          `document.querySelector('.pxp-compare:not([open]) > summary')?.click()`,
        );
        if (
          await browser.evaluate(`Boolean(document.querySelector('.interview-studio-transport'))`)
        ) {
          if (
            engine === 'webkit' &&
            (await browser.evaluate(
              `document.querySelector('.interview-transport').getBoundingClientRect().top < 0`,
            ))
          ) {
            const focused = await browser.evaluate(`(() => {
              const control=document.querySelector('.interview-transport select[aria-label="Workspace view"]');
              control?.focus({preventScroll:true});
              return control===document.activeElement;
            })()`);
            if (!focused) throw new Error('Interview chrome has no existing focus target');
          } else if (engine === 'chromium') {
            await browser.send('Input.dispatchMouseEvent', {
              type: 'mouseMoved',
              x: viewport.width / 2,
              y: 2,
            });
          }
          await delay(400);
        }
        const interiorContract = expectedScrollInterior(
          new URL(route, baseUrl).pathname,
          session.role,
          requireAdmin,
        );
        let page = await inspectPage(browser, interiorContract);
        const contentDeadline = Date.now() + 30000;
        while (
          interiorContract &&
          (!page.coverageEvidence.interiorReady || page.coverageEvidence.loading) &&
          !page.coverageEvidence.accessGate &&
          !page.coverageEvidence.error &&
          !page.coverageEvidence.missing &&
          !page.coverageEvidence.unavailable &&
          Date.now() < contentDeadline
        ) {
          await delay(250);
          page = await inspectPage(browser, interiorContract);
        }
        if (
          interiorContract &&
          (!page.coverageEvidence.interiorReady || page.coverageEvidence.loading) &&
          !page.coverageEvidence.accessGate &&
          !page.coverageEvidence.error &&
          !page.coverageEvidence.missing &&
          !page.coverageEvidence.unavailable
        )
          throw new Error(`Loaded interior did not become ready: ${interiorContract.description}`);
        if (interiorContract && page.coverageEvidence.interiorReady) {
          await waitForContent(browser);
          page = await inspectPage(browser, interiorContract);
        }
        const requested = new URL(route, baseUrl);
        const redirected = requested.pathname + requested.search + requested.hash !== page.location;
        const coverage = classifyScrollCoverage(
          { ...page.coverageEvidence, redirected },
          session.authenticated,
        );
        const interactions = [];
        const unsupported = [];

        if (['/', '/home', '/learn/analytics', '/showcase', missingPath].includes(route)) {
          await screenshot(
            browser,
            `${viewport.width}x${viewport.height}-${route === missingPath ? 'missing' : route.replaceAll('/', '-') || 'platform'}-top`,
          );
        }
        assertScrollGeometry(page);
        for (const scroller of page.scrollers) {
          if (scroller.primary && scroller.horizontalOverflow > 2 && !scroller.tableScrollOwner) {
            throw new Error(
              `${scroller.label}: horizontal overflow ${scroller.horizontalOverflow}px; culprits ${JSON.stringify(scroller.overflowCulprits)}`,
            );
          }
          await browser.evaluate(
            `document.querySelector('[data-scroll-smoke="${scroller.index}"]').scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})`,
          );
          if (enabledInputs.has('wheel')) await checkScroller(browser, scroller, viewport);
        }
        for (const scroller of page.horizontalScrollers) {
          await browser.evaluate(
            `document.querySelector(${JSON.stringify(scroller.selector)}).scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})`,
          );
          if (enabledInputs.has('wheel')) await checkScroller(browser, scroller, viewport, 'x');
        }
        if (page.horizontalScrollers.length && enabledInputs.has('wheel'))
          interactions.push('horizontal-wheel');
        if (page.scrollers.length && enabledInputs.has('wheel')) interactions.push('wheel');
        if (inputRoutes.has(route)) {
          const input = await checkInputs(
            browser,
            page.scrollers.find((item) => item.primary),
            viewport,
          );
          interactions.push(...input.passed);
          unsupported.push(...input.unsupported);
        }
        results.push({
          route,
          location: page.location,
          viewport: `${viewport.width}x${viewport.height}`,
          role: session.role,
          coverage,
          redirected,
          interiorContract: interiorContract?.description || null,
          status: 'passed',
          primaryScrollers: page.primaryCount,
          nestedScrollers: page.scrollers.length - page.primaryCount,
          interactions,
          unsupported,
        });
        console.log(
          `PASS ${name} [${coverage}] (${page.primaryCount} page / ${page.scrollers.length - page.primaryCount} nested scroll regions)`,
        );
      } catch (error) {
        const failure = `${name}: ${error.message}`;
        failures.push(failure);
        results.push({
          route,
          viewport: `${viewport.width}x${viewport.height}`,
          role: session.role,
          status: 'failed',
          error: error.message,
        });
        console.error(`FAIL ${failure}`);
        await screenshot(
          browser,
          `${viewport.width}x${viewport.height}-failure-${route.slice(1).replaceAll('/', '-').slice(0, 90) || 'platform'}`,
        );
      }
    }
    if (process.env.SCROLL_SMOKE_NAVIGATION === '1') {
      try {
        const evidence = await checkPublicScrollHistory(browser, baseUrl, waitForContent);
        navigationResults.push({
          viewport: `${viewport.width}x${viewport.height}`,
          status: 'passed',
          ...evidence,
        });
        console.log(`PASS ${viewport.width}×${viewport.height} public history`);
      } catch (error) {
        navigationResults.push({
          viewport: `${viewport.width}x${viewport.height}`,
          status: 'failed',
          error: error.message,
        });
        failures.push(`${viewport.width}×${viewport.height} public history: ${error.message}`);
      }
    }
    try {
      await checkDrawer(browser, viewport);
      if (viewport.mobile)
        console.log(`PASS ${viewport.width}×${viewport.height} mobile navigation`);
    } catch (error) {
      failures.push(`${viewport.width}×${viewport.height} mobile navigation: ${error.message}`);
    }
  }
});

const summary = summarizeScrollResults(results);
if (reportPath) {
  await mkdir(dirname(reportPath), { recursive: true });
  await writeFile(
    reportPath,
    JSON.stringify(
      {
        browser: engine,
        browserVersion,
        completedAt: new Date().toISOString(),
        dismissedTours,
        dismissedInterviewSetup,
        role: session.role,
        admin: requireAdmin,
        adminRole,
        origin: baseUrl.origin,
        apiOrigin: apiUrl.origin,
        summary,
        results,
        navigationResults,
        sessionChecks,
        failures,
        limitations:
          engine === 'webkit'
            ? [
                'WebKit desktop engine with emulated viewport; native iOS touch swipes are not verified.',
                'Native pointer clicks are not verified; auto-hidden Interview chrome is revealed through its existing focus control.',
              ]
            : [],
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
}
console.log(JSON.stringify(summary));
if (failures.length) {
  throw new Error(`Scroll layout smoke failed (${failures.length}):\n${failures.join('\n')}`);
}
console.log(`Scroll layout smoke passed: ${routes.length} routes × ${viewports.length} viewports.`);
