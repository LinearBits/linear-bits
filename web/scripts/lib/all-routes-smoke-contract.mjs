import { readFileSync } from 'node:fs';
import { MEMORY_GALLERY_TOUR_ITEM_IDS } from '../../src/content/publicProblemPreviewContract.ts';
import { FREE_PRACTICE_ITEM_IDS } from '../../src/lib/freePracticeContract.ts';

const DEFAULT_TIMEOUT_MS = 25_000;
const MIN_TIMEOUT_MS = 5_000;
const MAX_TIMEOUT_MS = 120_000;
const SMOKE_ROLES = new Set(['public', 'free', 'pro']);

function assertSmokeRole(role) {
  if (!SMOKE_ROLES.has(role)) {
    throw new Error(
      `LINEAR_LEARN_SMOKE_ROLE must be one of public, free, pro; received ${JSON.stringify(role)}`,
    );
  }
}

export function resolveSmokeSession(rawRole, rawCookie) {
  const role = String(rawRole ?? '').trim() || 'public';
  const sessionCookie = String(rawCookie ?? '').trim();
  assertSmokeRole(role);
  if (role === 'public' && sessionCookie) {
    throw new Error('LINEAR_LEARN_SMOKE_SESSION_COOKIE must be empty for the public smoke role');
  }
  if (role !== 'public' && !sessionCookie) {
    throw new Error(`LINEAR_LEARN_SMOKE_SESSION_COOKIE is required for the ${role} smoke role`);
  }
  return {
    role,
    sessionCookie,
    authenticated: role !== 'public',
    canOpenPaidRoutes: role === 'pro',
  };
}

export function assertSmokeIdentity(role, identity) {
  assertSmokeRole(role);
  if (role === 'public') {
    if (
      (identity?.status === 204 && identity.body == null) ||
      (identity?.status === 401 && !identity.body?.id) ||
      ((identity?.status === 200 || identity?.status === 401) &&
        identity.body?.is_anonymous === true)
    ) {
      return;
    }
    throw new Error(
      `The public test session did not resolve to a signed-out viewer (HTTP ${identity?.status ?? 'unknown'}).`,
    );
  }
  if (identity?.status !== 200 || !identity.body?.id || identity.body.is_anonymous === true) {
    throw new Error(
      `The ${role} test session did not resolve to a signed-in learner (HTTP ${identity?.status ?? 'unknown'}).`,
    );
  }
  if (identity.body.plan_id !== role) {
    throw new Error(
      `The ${role} test session resolved to plan ${identity.body.plan_id || 'unknown'}.`,
    );
  }
}

export function paidContentExpectation(role, { paidSelector, gateSelector, gateTextByRole }) {
  assertSmokeRole(role);
  if (role === 'pro') {
    return {
      expectedSelector: paidSelector,
      forbiddenSelector: gateSelector,
    };
  }
  const expectedAnyText = gateTextByRole?.[role];
  if (!Array.isArray(expectedAnyText) || expectedAnyText.length === 0) {
    throw new Error(`A role-specific paid gate text contract is required for ${role}`);
  }
  return {
    expectedSelector: gateSelector,
    expectedAnyText,
    expectedStateMode: 'all',
    forbiddenSelector: paidSelector,
  };
}

export function studioContentExpectation(role, selector) {
  assertSmokeRole(role);
  return { expectedSelector: selector };
}

export function studioProblemRunExpectation(role, { runnerDisabled = false, freeQuota } = {}) {
  assertSmokeRole(role);
  const signIn = 'button[aria-label="Run code on LinearBits, sign in to continue"]';
  const upgrade = 'button[aria-label="Run code, requires Pro"]';
  if (role === 'public') return { expectedSelector: signIn };
  if (
    role === 'free' &&
    (!freeQuota || !Number.isInteger(freeQuota.remaining) || !Number.isInteger(freeQuota.limit))
  ) {
    throw new Error('A live Free plan run allowance is required to verify Studio Run');
  }
  if (runnerDisabled && (role === 'pro' || freeQuota?.unlimited || freeQuota?.remaining > 0)) {
    return {
      expectedSelector: 'button.tal-run__run-button:disabled[aria-label^="Code execution for "]',
      forbiddenSelector: `${signIn}, ${upgrade}`,
    };
  }
  if (role === 'free') {
    if (freeQuota.unlimited) {
      return { expectedSelector: 'button[aria-label="Run code"]:enabled' };
    }
    if (freeQuota.remaining <= 0) return { expectedSelector: upgrade };
    const units = freeQuota.limit === 1 ? 'run' : 'runs';
    const remaining = Math.min(freeQuota.remaining, freeQuota.limit);
    return {
      expectedSelector: `button[aria-label^="Run code, ${remaining} of ${freeQuota.limit} ${units} left"]:enabled`,
      forbiddenSelector: `${signIn}, ${upgrade}`,
    };
  }
  return {
    expectedSelector: '[aria-label="Solution workspace"]',
    forbiddenSelector: `${signIn}, ${upgrade}`,
  };
}

export function profileContentExpectation(role) {
  assertSmokeRole(role);
  if (role === 'public') {
    return {
      expectedSelector: '[data-surface="profile"] .auth-button--signin',
      forbiddenSelector: '[data-surface="profile"] nav[aria-label="Profile sections"]',
    };
  }
  return {
    expectedSelector: '[data-surface="profile"] nav[aria-label="Profile sections"]',
    forbiddenSelector: '[data-surface="profile"] .auth-button--signin',
  };
}

export function scratchContentExpectation(role, selector) {
  assertSmokeRole(role);
  return {
    expectedSelector: selector,
    forbiddenSelector: '.product-auth-gate',
  };
}

// The 25-stop Memory Gallery tour (8 open Easy rooms + 17 locked Medium/Hard previews).
const publicRoomItemIds = new Set(MEMORY_GALLERY_TOUR_ITEM_IDS);
const publicProblemRedirects = JSON.parse(
  readFileSync(new URL('../../public/seo-redirects.json', import.meta.url), 'utf8'),
);
const publicRoomItemIdByPath = new Map(
  [...FREE_PRACTICE_ITEM_IDS, ...MEMORY_GALLERY_TOUR_ITEM_IDS].map((itemId) => {
    const itemPath = `/learn/problems/${encodeURIComponent(itemId)}`;
    return [publicProblemRedirects[itemPath] ?? itemPath, itemId];
  }),
);

export function acquisitionSeoDetailRoutes(routeShells, role = 'public') {
  assertSmokeRole(role);
  if (!routeShells || typeof routeShells !== 'object' || Array.isArray(routeShells)) {
    throw new Error('SEO route shell manifest must be an object');
  }
  const paths = Object.keys(routeShells);
  const problems = paths.filter((path) => /^\/learn\/problems\/[^/]+$/.test(path));
  const chapters = paths.filter((path) => /^\/learn\/memory-language\/[^/]+$/.test(path));
  // Every public statement problem and Memory Language chapter gets a crawler shell.
  if (problems.length !== 373 || chapters.length !== 15) {
    throw new Error(
      `SEO route shell manifest must contain 373 public problems and 15 Memory Language chapters; received ${problems.length} and ${chapters.length}`,
    );
  }
  return [
    ...problems.map((path) => {
      const itemId = publicRoomItemIdByPath.get(path) ?? path.split('/').at(-1);
      return {
        id: `public-problem-${itemId}`,
        path: path.slice(1),
        expectedSelector: publicRoomItemIds.has(itemId)
          ? 'main#main-content[data-route="problems"] .mroom-page'
          : '.public-problem-detail',
      };
    }),
    ...chapters.map((path) => ({
      id: `memory-language-chapter-${path.split('/').at(-1)}`,
      path: path.slice(1),
      expectedSelector: '.memory-language-chapter',
    })),
  ];
}

/** `{ id, path }` of every page in `ROUTE_DEFS`, read from the generated route manifest's text. */
export function canonicalAppRoutes(source) {
  const routes = source.split('const ROUTE_DEFS = {')[1]?.split('\n} as const')[0] ?? '';
  const pages = [...routes.matchAll(/^\s*'?([a-z-]+)'?:\s*\{\s*segment:\s*'([^']+)'/gm)].map(
    ([, id, path]) => ({ id, path }),
  );
  if (pages.length === 0) throw new Error('Could not read canonical app routes');
  return pages;
}

export function canonicalAppRoutePaths(source) {
  return canonicalAppRoutes(source).map(({ path }) => path);
}

/**
 * A smoke entry for every page the hand-written list does not visit: the main
 * region the shell tags with the page id. A page added with only its
 * `*.route.ts` is smoked from the first run; a bespoke entry replaces this one.
 */
export function uncoveredPageRoutes(source, routes) {
  const covered = new Set(routes.map((route) => String(route.path ?? '').split(/[?#]/)[0]));
  return canonicalAppRoutes(source)
    .filter(({ path }) => !covered.has(path))
    .map(({ id, path }) => ({
      id: `page-${id}`,
      path,
      expectedSelector: `main[data-route=${JSON.stringify(id)}]`,
    }));
}

export function assertCompleteRouteReport(
  report,
  { role, selectedRouteIds = [], generatedRoutes = [], appRoutePaths = [] },
) {
  assertSmokeRole(role);
  const routes = report.routes ?? [];
  const routeIds = routes.map(({ id }) => id);
  const viewports = ['desktop', 'mobile'];
  const fail = (message) => {
    throw new Error(`Invalid ${role} route report: ${message}`);
  };
  if (report.role !== role) fail('role mismatch');
  if (!routeIds.length || new Set(routeIds).size !== routeIds.length) {
    fail('empty inventory or duplicate route IDs');
  }
  if (selectedRouteIds.length) {
    if (JSON.stringify(routeIds) !== JSON.stringify(selectedRouteIds)) {
      fail('route IDs do not match the focused selection');
    }
  } else {
    const actualGenerated = new Map(
      routes
        .filter(({ id }) => /^(?:public-problem|memory-language-chapter)-/.test(id))
        .map(({ id, path }) => [id, path]),
    );
    if (
      !generatedRoutes.length ||
      actualGenerated.size !== generatedRoutes.length ||
      generatedRoutes.some(({ id, path }) => actualGenerated.get(id) !== path)
    ) {
      fail('published route IDs and paths do not match the SEO manifest');
    }
    const actualPaths = new Set(routes.map(({ path }) => path.split(/[?#]/)[0]));
    if (!appRoutePaths.length || appRoutePaths.some((path) => !actualPaths.has(path))) {
      fail('missing canonical app routes');
    }
  }

  if (JSON.stringify(report.viewports?.map(({ name }) => name)) !== JSON.stringify(viewports)) {
    fail('expected desktop and mobile viewports');
  }
  const missing = new Set(
    routeIds.flatMap((id) => viewports.map((viewport) => `${id}/${viewport}`)),
  );
  const expectedChecks = missing.size;
  for (const { route, viewport, status } of report.results ?? []) {
    const check = `${route}/${viewport}`;
    if (status !== 'passed' || !missing.delete(check)) fail(`failed or duplicate check ${check}`);
  }
  if (missing.size || report.passed !== expectedChecks || report.failed !== 0) {
    fail('incomplete result matrix');
  }
}

export function freePracticeMemoryRoomRoutes(role = 'public') {
  assertSmokeRole(role);
  return FREE_PRACTICE_ITEM_IDS.map((itemId) => ({
    id: `free-practice-memory-room-${itemId}`,
    path: `learn/memory-rooms#p/${itemId}`,
    expectedPath: `learn/memory-rooms#p/${itemId}`,
    expectedSelector: 'main#main-content[data-route="memory-rooms"]',
  }));
}

export function parseSmokeTimeout(rawValue) {
  const raw = String(rawValue ?? '').trim();
  if (!raw) return DEFAULT_TIMEOUT_MS;
  const timeoutMs = Number(raw);
  if (!Number.isInteger(timeoutMs) || timeoutMs < MIN_TIMEOUT_MS || timeoutMs > MAX_TIMEOUT_MS) {
    throw new Error(
      `LINEAR_LEARN_SMOKE_TIMEOUT_MS must be an integer from ${MIN_TIMEOUT_MS} to ${MAX_TIMEOUT_MS}; received ${JSON.stringify(raw)}`,
    );
  }
  return timeoutMs;
}

export function expectedRoutePath(route, viewportName) {
  return route?.expectedPathByViewport?.[viewportName] ?? route?.expectedPath ?? null;
}

export function expectedRouteUrl(route, requestedUrl, baseUrl, viewportName) {
  if (route?.kind === 'sibling-redirect') return null;
  const expectedPath = expectedRoutePath(route, viewportName);
  return expectedPath ? new globalThis.URL(expectedPath, baseUrl).href : requestedUrl;
}

export function shouldAwaitImageState(image) {
  return image?.complete !== true && (image?.loading === 'eager' || image?.inViewport === true);
}

export function isImageRectInViewport(rect, viewportWidth, viewportHeight) {
  return (
    Number(rect?.width) > 0 &&
    Number(rect?.height) > 0 &&
    Number(rect?.bottom) > 0 &&
    Number(rect?.right) > 0 &&
    Number(rect?.top) < Number(viewportHeight) &&
    Number(rect?.left) < Number(viewportWidth)
  );
}

export function isBrokenImageState(image) {
  return (
    image?.explicitError === true || (image?.complete === true && Number(image?.naturalWidth) === 0)
  );
}

export function isAwaitedImageTimedOut(image) {
  return Number(image?.naturalWidth) === 0;
}

export function requireSiteFeatureFlag(config, key) {
  const value = config?.featureFlags?.[key];
  if (typeof value !== 'boolean') {
    throw new Error(`/api/config/site.featureFlags.${key} must be a boolean`);
  }
  return value;
}

export function techRouteContract(enabled) {
  if (typeof enabled !== 'boolean') throw new Error('Tech route flag must be a boolean');
  if (enabled) {
    return {
      expectedSelector:
        'main[data-route="tech"][aria-label="Tech Encyclopedia — skills & tools knowledge base"]',
    };
  }
  return {
    expectedPath: 'learn/studio?page=gallery',
    expectedSelector: '.studio-gallery-body',
  };
}

export function isVisibleSelectorState(state) {
  return (
    Number(state?.width) > 0 &&
    Number(state?.height) > 0 &&
    Number(state?.visibleWidth ?? state?.width) > 0 &&
    Number(state?.visibleHeight ?? state?.height) > 0 &&
    state?.display !== 'none' &&
    state?.visibility === 'visible' &&
    Number(state?.effectiveOpacity ?? state?.opacity) > 0 &&
    state?.contentVisibility !== 'hidden' &&
    state?.treeHidden !== true &&
    state?.fullyClipped !== true &&
    state?.checkVisibility !== false
  );
}

/** Browser-only geometry snapshot, stringified into the CDP page evaluators. */
export function elementVisibilityState(element) {
  const rect = element.getBoundingClientRect();
  const style = globalThis.getComputedStyle(element);
  const viewportWidth = globalThis.document.documentElement.clientWidth;
  const viewportHeight = globalThis.document.documentElement.clientHeight;
  let left = Math.max(0, rect.left);
  let top = Math.max(0, rect.top);
  let right = Math.min(viewportWidth, rect.right);
  let bottom = Math.min(viewportHeight, rect.bottom);
  let effectiveOpacity = 1;
  let fullyClipped = false;
  let treeHidden = false;

  for (let current = element; current; current = current.parentElement) {
    const currentStyle = globalThis.getComputedStyle(current);
    effectiveOpacity *= Number(currentStyle.opacity);
    if (
      current.hidden ||
      current.inert ||
      current.getAttribute('aria-hidden') === 'true' ||
      currentStyle.contentVisibility === 'hidden'
    ) {
      treeHidden = true;
    }
    const clip = String(currentStyle.clip ?? '').trim();
    const clipPath = String(currentStyle.clipPath ?? '').trim();
    if (
      /^rect\(\s*0(?:px)?(?:\s*,\s*|\s+)0(?:px)?(?:\s*,\s*|\s+)0(?:px)?(?:\s*,\s*|\s+)0(?:px)?\s*\)$/i.test(
        clip,
      ) ||
      /^inset\(\s*(?:50|100)%/i.test(clipPath) ||
      /^circle\(\s*0(?:px|%|em|rem)?(?:\s|at|\))/i.test(clipPath)
    ) {
      fullyClipped = true;
    }
    if (current === element) continue;
    const currentRect = current.getBoundingClientRect();
    if (/^(?:auto|clip|hidden|scroll)$/i.test(currentStyle.overflowX)) {
      left = Math.max(left, currentRect.left);
      right = Math.min(right, currentRect.right);
    }
    if (/^(?:auto|clip|hidden|scroll)$/i.test(currentStyle.overflowY)) {
      top = Math.max(top, currentRect.top);
      bottom = Math.min(bottom, currentRect.bottom);
    }
  }

  let checkVisibility = true;
  if (typeof element.checkVisibility === 'function') {
    checkVisibility = element.checkVisibility({
      checkOpacity: true,
      checkVisibilityCSS: true,
    });
  }
  return {
    width: rect.width,
    height: rect.height,
    visibleWidth: Math.max(0, right - left),
    visibleHeight: Math.max(0, bottom - top),
    display: style.display,
    visibility: style.visibility,
    opacity: style.opacity,
    effectiveOpacity,
    contentVisibility: style.contentVisibility,
    treeHidden,
    fullyClipped,
    checkVisibility,
  };
}

export function isVisibleTextRect(rect, viewportWidth, viewportHeight, clippingAncestors = []) {
  let left = Math.max(0, Number(rect?.left));
  let top = Math.max(0, Number(rect?.top));
  let right = Math.min(Number(viewportWidth), Number(rect?.right));
  let bottom = Math.min(Number(viewportHeight), Number(rect?.bottom));
  if (![left, top, right, bottom].every(Number.isFinite)) return false;

  for (const ancestor of clippingAncestors) {
    const ancestorRect = ancestor?.rect;
    if (ancestor?.clipX) {
      left = Math.max(left, Number(ancestorRect?.left));
      right = Math.min(right, Number(ancestorRect?.right));
    }
    if (ancestor?.clipY) {
      top = Math.max(top, Number(ancestorRect?.top));
      bottom = Math.min(bottom, Number(ancestorRect?.bottom));
    }
  }
  return right > left && bottom > top;
}

/** Browser-only visible text snapshot, stringified into the CDP page evaluators. */
export function visibleBodyText(visible, visibleTextRect) {
  const body = globalThis.document.body;
  if (!body) return '';
  const walker = globalThis.document.createTreeWalker(body, globalThis.NodeFilter.SHOW_TEXT);
  const viewportWidth = globalThis.document.documentElement.clientWidth;
  const viewportHeight = globalThis.document.documentElement.clientHeight;
  const clippingCache = new WeakMap();
  const clippingAncestors = (element) => {
    const cached = clippingCache.get(element);
    if (cached) return cached;
    const ancestors = [];
    for (let current = element; current; current = current.parentElement) {
      const style = globalThis.getComputedStyle(current);
      const clipX = /^(?:auto|clip|hidden|scroll)$/i.test(style.overflowX);
      const clipY = /^(?:auto|clip|hidden|scroll)$/i.test(style.overflowY);
      if (clipX || clipY) {
        const rect = current.getBoundingClientRect();
        ancestors.push({
          clipX,
          clipY,
          rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
        });
      }
    }
    clippingCache.set(element, ancestors);
    return ancestors;
  };
  const blockChunks = new Map();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.trim();
    const parent = node.parentElement;
    if (!text || !parent || !visible(parent)) continue;
    const range = globalThis.document.createRange();
    range.selectNodeContents(node);
    const textVisible = [...range.getClientRects()].some((rect) =>
      visibleTextRect(rect, viewportWidth, viewportHeight, clippingAncestors(parent)),
    );
    range.detach?.();
    if (!textVisible) continue;
    let block = parent;
    while (block.parentElement) {
      const display = globalThis.getComputedStyle(block).display;
      if (display !== 'inline' && display !== 'contents') break;
      block = block.parentElement;
    }
    const chunks = blockChunks.get(block) ?? [];
    chunks.push(text);
    blockChunks.set(block, chunks);
  }
  return [...blockChunks.values()]
    .map((chunks) => chunks.join(' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

export function findExpectedVisibleText(expectedAnyText, visibleText) {
  const normalize = (value) =>
    String(value ?? '')
      .replace(/\s+/g, ' ')
      .replace(/([“‘([{])\s+/g, '$1')
      .replace(/\s+([”’\])},.!?:;])/g, '$1')
      .trim();
  const normalizedBlocks = (Array.isArray(visibleText) ? visibleText : [visibleText]).map(
    normalize,
  );
  return (
    expectedAnyText.find((text) => {
      const expected = normalize(text);
      return expected && normalizedBlocks.some((block) => block.includes(expected));
    }) ?? null
  );
}

export function matchesExpectedState(expectation) {
  if (!expectation) return false;
  const hasTextAlternatives = Array.isArray(expectation.expectedAnyText)
    ? expectation.expectedAnyText.length > 0
    : false;
  const hasSelector = Boolean(expectation.expectedSelector);
  const textMatched = hasTextAlternatives && Boolean(expectation.matchedText);
  const selectorMatched = hasSelector && expectation.selectorFound === true;
  if (expectation.expectedStateMode === 'all') {
    return (
      (hasTextAlternatives || hasSelector) &&
      (!hasTextAlternatives || textMatched) &&
      (!hasSelector || selectorMatched)
    );
  }
  return textMatched || selectorMatched;
}

export function collectStructureIssues(inspection, redirectContract = false) {
  if (!inspection || redirectContract) return [];
  return [
    ...(inspection.mainCount !== 1
      ? [`structure: expected exactly one <main>, found ${inspection.mainCount}`]
      : []),
    ...(inspection.h1Count < 1 ? ['structure: expected at least one <h1>'] : []),
    ...(inspection.mainCount === 1 && inspection.mainTextLength < 1
      ? ['structure: expected non-empty <main> content']
      : []),
    ...(inspection.h1Count > 0 && !inspection.h1Texts?.some(Boolean)
      ? ['structure: expected a non-empty <h1>']
      : []),
  ];
}

export function collectLocationIssues(
  actualUrl,
  expectedUrl,
  expectedHashPrefix = '',
  allowExtraSearchParams = false,
  alternatePath,
) {
  if (!actualUrl || !expectedUrl) return [];
  let actual;
  let expected;
  try {
    actual = new globalThis.URL(actualUrl);
    expected = new globalThis.URL(expectedUrl);
  } catch {
    return [
      `location: could not compare ${JSON.stringify(actualUrl)} with ${JSON.stringify(expectedUrl)}`,
    ];
  }
  const hashMatches =
    actual.hash === expected.hash ||
    (expectedHashPrefix &&
      !expected.hash &&
      actual.hash.startsWith(expectedHashPrefix) &&
      /^[a-z0-9-]+$/.test(actual.hash.slice(expectedHashPrefix.length)));
  const actualTheme = actual.searchParams.getAll('theme');
  const ignoreTheme =
    !expected.searchParams.has('theme') &&
    actualTheme.length === 1 &&
    (actualTheme[0] === 'light' || actualTheme[0] === 'dark');
  const actualSearch = new globalThis.URLSearchParams(actual.search);
  if (ignoreTheme) actualSearch.delete('theme');
  const searchMatches =
    actualSearch.toString() === expected.searchParams.toString() ||
    (allowExtraSearchParams &&
      [...expected.searchParams].every(([key, value]) =>
        actual.searchParams.getAll(key).includes(value),
      ));
  if (
    actual.origin === expected.origin &&
    (actual.pathname === expected.pathname || actual.pathname === alternatePath) &&
    searchMatches &&
    hashMatches
  ) {
    return [];
  }
  return [`location: expected ${expected.href}, received ${actual.href}`];
}

export function assertSemanticRouteContracts(routes) {
  const landmarkOnly = (routes ?? []).filter((route) => {
    if (route.kind?.endsWith('redirect')) return false;
    const selector = String(route.expectedSelector ?? '').trim();
    const text = Array.isArray(route.expectedAnyText)
      ? route.expectedAnyText.some((value) => String(value).trim())
      : false;
    return !selector && !text;
  });
  if (!landmarkOnly.length) return;
  throw new Error(
    `Every ordinary route needs a semantic selector or text expectation; missing: ${landmarkOnly
      .map((route) => route.id || route.path || '(unnamed route)')
      .join(', ')}`,
  );
}

export function collectExpectationIssues(expectation) {
  if (!expectation || matchesExpectedState(expectation)) return [];
  const hasText = Boolean(expectation.expectedAnyText?.length);
  const hasSelector = Boolean(expectation.expectedSelector);
  const textMatched = hasText && Boolean(expectation.matchedText);
  const selectorMatched = hasSelector && expectation.selectorFound === true;
  const textContract = hasText
    ? `text ${expectation.expectedAnyText.map((text) => JSON.stringify(text)).join(' or ')}`
    : '';
  const selectorContract = hasSelector
    ? `visible selector ${JSON.stringify(expectation.expectedSelector)} (${Number(
        expectation.selectorVisibleCount ?? 0,
      )} visible of ${Number(expectation.selectorMatchCount ?? 0)} matches)`
    : '';
  if (expectation.expectedStateMode === 'all') {
    return [
      ...(hasText && !textMatched ? [`state: expected ${textContract}`] : []),
      ...(hasSelector && !selectorMatched ? [`state: expected ${selectorContract}`] : []),
    ];
  }
  const alternatives = [textContract, selectorContract].filter(Boolean);
  return alternatives.length ? [`state: expected ${alternatives.join(' or ')}`] : [];
}

export function collectForbiddenSelectorIssues(expectation) {
  if (!expectation?.forbiddenSelector || expectation.forbiddenSelectorFound !== true) return [];
  return [
    `state: forbidden selector ${JSON.stringify(expectation.forbiddenSelector)} is present (${Number(
      expectation.forbiddenSelectorMatchCount ?? 0,
    )} matches, ${Number(expectation.forbiddenSelectorVisibleCount ?? 0)} visible)`,
  ];
}

export function collectActionableBrowserErrors(
  browserErrors,
  route = {},
  expectedHttpOutcomes = [],
) {
  if (route.kind === 'sibling-redirect') return [];
  return (browserErrors ?? []).filter((entry) => {
    if (entry.kind !== 'browser-log') return true;
    const expectedHttpResourceFailure = expectedHttpOutcomes.some(
      (outcome) =>
        entry.text.includes(outcome.url) && entry.text.includes(`status of ${outcome.status}`),
    );
    if (expectedHttpResourceFailure) return false;
    const expectedApiFailure =
      /(?:Failed to load resource|blocked by CORS policy)/i.test(entry.text) &&
      /\/api(?:[/?#]|\s|$)/i.test(entry.text);
    return !(route.allowResourceErrors && expectedApiFailure);
  });
}
