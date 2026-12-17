import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  isExpectedBrowserCancellation,
  listField,
  resetBrowserDownloadsAndRemove,
  serverRequestId,
  TAKE_BROWSER_ERRORS_EXPRESSION,
} from '../smoke/learnWorkflowAudit.lib.mjs';
import { withBrowser } from './browser-smoke.mjs';

export function actionableWorkflowBrowserErrors(errors, options = {}) {
  if (options.allowBrowserErrors) return [];
  const allowance = options.allowedBrowserError;
  let allowed = 0;
  return errors.filter((error) => {
    if (
      allowance &&
      allowed < allowance.maxCount &&
      error.kind === allowance.kind &&
      error.text === allowance.text
    ) {
      allowed += 1;
      return false;
    }
    return true;
  });
}

/**
 * The machinery every learn-workflow scenario is written against.
 *
 * The audit drives a live app with three disposable sessions, so a scenario is
 * never "call an endpoint and assert on the body" — it is a signed request that
 * fails loudly on an unexpected status, a browser that is watched for console
 * errors and undrained network failures while it clicks, and a mutation that
 * must be able to put back whatever it changed. Roughly 640 lines of that
 * machinery used to sit at the top of the audit entrypoint, which meant a
 * scenario could not live anywhere else: every verifier closed over the file's
 * module scope, so the file could only grow.
 *
 * This is a factory rather than a module of exported functions because the
 * machinery is meaningless without the run it belongs to. `config` carries the
 * three session credentials and the timeouts; `nonce` and `requestMarker` brand
 * every disposable row and every correlatable request with one run's identity.
 * Passing those to each helper on every call would be noise, and hoisting them
 * to module scope would make two runs in one process share a nonce — the state
 * one run cleans up would be the state the other is still asserting on.
 *
 * The helpers that are NOT returned (`cookieHeader`, `auditRowsFor`,
 * `installBrowserGuards`, `installBrowserNetworkAudit`, and their predicates)
 * are deliberately private: a scenario that reached for them would be
 * re-implementing the guarantees `apiRequest` and `withAuditedBrowser` already
 * make, and the guarantee is the point.
 */
export function createWorkflowHarness({ config, nonce, requestMarker }) {
  const effectiveRequestIds = new Map();

  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const endpoint = (base, path) => new URL(path.replace(/^\/+/, ''), base);

  function responseSummary(body, text) {
    const detail = body?.error ?? body?.message ?? text;
    return typeof detail === 'string' && detail.trim() ? `: ${detail.trim().slice(0, 240)}` : '';
  }

  function errorDetails(error, seen = new Set()) {
    if (!error || seen.has(error)) return [];
    seen.add(error);
    const details = [error instanceof Error ? error.message : String(error)];
    if (error instanceof AggregateError) {
      for (const nested of error.errors) details.push(...errorDetails(nested, seen));
    }
    if (error instanceof Error && error.cause) details.push(...errorDetails(error.cause, seen));
    return [...new Set(details.filter(Boolean))];
  }

  async function request(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
        cache: 'no-store',
      });
      const text = await response.text();
      let body = null;
      if (text) {
        try {
          body = JSON.parse(text);
        } catch {
          body = null;
        }
      }
      return { response, status: response.status, body, text };
    } finally {
      clearTimeout(timer);
    }
  }

  function cookieHeader(credential) {
    return `${credential.name}=${credential.value}`;
  }

  async function apiRequest(role, path, options = {}) {
    const credential = role === 'public' ? null : config.credentials[role];
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    headers.set('Origin', config.appUrl.origin);
    headers.set('Sec-Fetch-Site', 'same-origin');
    headers.set('X-Request-ID', options.requestId ?? requestMarker);
    if (credential) headers.set('Cookie', cookieHeader(credential));
    let body;
    if (options.body !== undefined) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(options.body);
    }
    const result = await request(endpoint(config.apiUrl, path), {
      method: options.method ?? 'GET',
      headers,
      ...(body !== undefined ? { body } : {}),
    });
    if (options.requestId) {
      effectiveRequestIds.set(options.requestId, serverRequestId(result.response));
    }
    const expected = Array.isArray(options.expected) ? options.expected : [options.expected ?? 200];
    if (!expected.includes(result.status)) {
      throw new Error(
        `${role} ${options.method ?? 'GET'} ${path} answered HTTP ${result.status}${responseSummary(result.body, result.text)}`,
      );
    }
    return result;
  }

  function mutationRequestId(moduleId, phase) {
    return `${requestMarker}-${moduleId}-${phase}`.slice(0, 128);
  }

  function auditRowMatches(row, expected) {
    return (
      (!expected.action || row.action === expected.action) &&
      (!expected.resource || row.resource === expected.resource) &&
      (!expected.recordId || String(row.record_id ?? '') === String(expected.recordId))
    );
  }

  async function auditRowsFor(requestId) {
    const result = await apiRequest('admin', '/api/admin/audit?_start=0&_end=200');
    const effectiveRequestId = effectiveRequestIds.get(requestId) ?? requestId;
    return listField(result.body, 'rows').filter((row) => row.request_id === effectiveRequestId);
  }

  async function requireAudit(requestId, expected) {
    const deadline = Date.now() + config.timeoutMs;
    let rows = [];
    do {
      rows = await auditRowsFor(requestId);
      const found = rows.find((row) => auditRowMatches(row, expected));
      if (found) return found;
      await delay(50);
    } while (Date.now() < deadline);
    const wanted = [expected.action, expected.resource, expected.recordId]
      .filter(Boolean)
      .join('/');
    throw new Error(`audit record ${wanted || requestId} was not written`);
  }

  async function requireNoAudit(requestId) {
    await delay(50);
    const rows = await auditRowsFor(requestId);
    if (rows.length)
      throw new Error(`read-only probe unexpectedly wrote ${rows.length} audit row(s)`);
  }

  /**
   * Run one rollback step and hand back its failure instead of letting it escape.
   *
   * Every admin mutation below restores what it changed from a `finally`, and a
   * throw that escapes a `finally` replaces whatever the operation was already
   * failing with — the audit would then report the rollback's symptom and lose the
   * defect that caused it. Holding the rollback in its own function keeps a throw
   * here an ordinary rejection: it is captured, paired with the operation error by
   * `combineRollbackError`, and both are reported.
   */
  async function captureRollback(run) {
    try {
      await run();
      return undefined;
    } catch (error) {
      return error;
    }
  }

  function combineRollbackError(operationError, rollbackError, label) {
    if (!operationError) return rollbackError;
    if (!rollbackError) return operationError;
    return new AggregateError(
      [operationError, rollbackError],
      `${label} mutation and rollback failed`,
    );
  }

  async function ok(name, run) {
    try {
      const detail = await run();
      console.log(`ok   ${name}${detail ? ` — ${detail}` : ''}`);
      return detail;
    } catch (error) {
      throw new Error(`${name}: ${error instanceof Error ? error.message : String(error)}`, {
        cause: error,
      });
    }
  }

  async function installBrowserGuards(browser) {
    await browser.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        globalThis.__learnWorkflowErrors = [];
        const remember = (kind, value) => {
          const text = value instanceof Error ? value.message : String(value ?? '');
          globalThis.__learnWorkflowErrors.push({ kind, text: text.slice(0, 500) });
        };
        addEventListener('error', (event) => remember('error', event.error || event.message));
        addEventListener('unhandledrejection', (event) => remember('unhandledrejection', event.reason));
        const original = console.error;
        console.error = (...args) => {
          remember('console.error', args.map((arg) => String(arg)).join(' '));
          original.apply(console, args);
        };
      })();`,
    });
  }

  function browserRequestLabel(rawUrl) {
    try {
      const url = new URL(rawUrl);
      return `${url.origin}${url.pathname}`;
    } catch {
      return '[invalid browser request URL]';
    }
  }

  function browserRequestMatches(request, rule) {
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return false;
    }
    return (
      (!rule.method || request.method === rule.method) &&
      url.pathname === rule.pathname &&
      (!rule.statuses || rule.statuses.includes(request.status)) &&
      (!rule.errorTexts || rule.errorTexts.includes(request.errorText))
    );
  }

  function installBrowserNetworkAudit(browser) {
    const requests = new Map();
    const pending = new Map();
    const completedBeforeRegistration = new Set();
    const failures = [];
    const expectedHttp = [];
    const expectedLoadingFailures = [];
    const disposers = [];
    const auditedOrigins = new Set([
      config.appUrl.origin,
      config.apiUrl.origin,
      config.assetUrl.origin,
    ]);
    let lastActivity = Date.now();
    let cancellationCount = 0;
    let mainLoaderId = '';

    const touch = () => {
      lastActivity = Date.now();
    };
    const finiteRequest = (type) => !['WebSocket', 'EventSource', 'Ping'].includes(type);
    const registerRule = (rules, rule, required) => {
      rules.push({ ...rule, minimum: required ? 1 : 0, maximum: 1, seen: 0 });
    };
    const consumeRule = (rules, request) => {
      const rule = rules.find(
        (candidate) =>
          candidate.seen < candidate.maximum && browserRequestMatches(request, candidate),
      );
      if (!rule) return false;
      rule.seen += 1;
      return true;
    };

    disposers.push(
      browser.on(
        'Network.requestWillBeSent',
        ({ requestId, request, type, redirectResponse, loaderId }) => {
          touch();
          if (redirectResponse && Number(redirectResponse.status) >= 400) {
            const redirected = {
              url: request.url,
              method: request.method,
              status: Number(redirectResponse.status),
            };
            if (!consumeRule(expectedHttp, redirected)) {
              failures.push(
                `${redirected.method} ${browserRequestLabel(redirected.url)} answered HTTP ${redirected.status}`,
              );
            }
          }
          const entry = {
            url: request.url,
            method: request.method,
            type: type ?? 'Other',
            loaderId: loaderId ?? '',
          };
          requests.set(requestId, entry);
          if (finiteRequest(entry.type) && !completedBeforeRegistration.delete(requestId)) {
            pending.set(requestId, entry);
          }
        },
      ),
      browser.on('Page.frameNavigated', ({ frame }) => {
        if (frame?.parentId || !frame?.loaderId || frame.loaderId === mainLoaderId) return;
        mainLoaderId = frame.loaderId;
        for (const [requestId, request] of pending) {
          if (!request.loaderId || request.loaderId === mainLoaderId) continue;
          pending.delete(requestId);
          cancellationCount += 1;
        }
      }),
      browser.on('Network.responseReceived', ({ requestId, response }) => {
        touch();
        const status = Number(response.status);
        if (
          status >= 200 &&
          status < 400 &&
          String(response.mimeType ?? '')
            .toLowerCase()
            .startsWith('text/event-stream')
        ) {
          pending.delete(requestId);
          return;
        }
        const request = requests.get(requestId) ?? {
          url: response.url,
          method: 'GET',
          type: 'Other',
        };
        if (status < 400) return;
        const received = { ...request, status };
        if (!consumeRule(expectedHttp, received)) {
          failures.push(
            `${request.method} ${browserRequestLabel(request.url)} answered HTTP ${status}`,
          );
        }
      }),
      browser.on('Network.loadingFinished', ({ requestId }) => {
        touch();
        if (!pending.delete(requestId) && !requests.has(requestId)) {
          completedBeforeRegistration.add(requestId);
        }
      }),
      browser.on('Network.requestServedFromCache', ({ requestId }) => {
        touch();
        if (!pending.delete(requestId) && !requests.has(requestId)) {
          completedBeforeRegistration.add(requestId);
        }
      }),
      browser.on('Network.loadingFailed', ({ requestId, canceled, errorText, type }) => {
        touch();
        const request = requests.get(requestId) ?? {
          url: '',
          method: 'GET',
          type: type ?? 'Other',
        };
        pending.delete(requestId);
        const loadingFailure = { ...request, errorText: String(errorText ?? '') };
        if (consumeRule(expectedLoadingFailures, loadingFailure)) return;
        const expectedCancellation = isExpectedBrowserCancellation(
          request.url,
          canceled,
          loadingFailure.errorText,
          auditedOrigins,
        );
        if (expectedCancellation) {
          cancellationCount += 1;
          return;
        }
        failures.push(
          `${request.method} ${browserRequestLabel(request.url)} failed to load (${loadingFailure.errorText || 'unknown error'})`,
        );
      }),
    );

    return {
      expectHttp({ pathname, method, statuses }) {
        registerRule(expectedHttp, { pathname, method, statuses }, true);
      },
      allowHttp({ pathname, method, statuses }) {
        registerRule(expectedHttp, { pathname, method, statuses }, false);
      },
      expectLoadingFailure({ pathname, method, errorTexts }) {
        registerRule(expectedLoadingFailures, { pathname, method, errorTexts }, true);
      },
      async drainAndAssert(label, options = {}) {
        const deadline = Date.now() + config.timeoutMs;
        while (Date.now() < deadline) {
          if (pending.size === 0 && Date.now() - lastActivity >= 150) break;
          await delay(50);
        }
        if (pending.size) {
          const first = pending.values().next().value;
          failures.push(
            `${pending.size} browser request(s) did not drain; first was ${first.method} ${browserRequestLabel(first.url)}`,
          );
          pending.clear();
        }
        for (const rule of [...expectedHttp, ...expectedLoadingFailures]) {
          if (rule.seen < rule.minimum) {
            failures.push(
              `expected ${rule.method || 'request'} ${rule.pathname} outcome was not observed`,
            );
          }
        }
        expectedHttp.length = 0;
        expectedLoadingFailures.length = 0;
        completedBeforeRegistration.clear();
        const browserErrors = actionableWorkflowBrowserErrors(
          await browser.evaluate(TAKE_BROWSER_ERRORS_EXPRESSION),
          options,
        );
        if (browserErrors.length) {
          const first = browserErrors[0];
          failures.push(
            `${browserErrors.length} browser error(s) remained after the action; first was ${first.kind}: ${first.text}`,
          );
        }
        if (failures.length) {
          const detail = failures.splice(0).join('; ');
          throw new Error(`${label} browser network audit failed: ${detail}`);
        }
        return { cancellationCount };
      },
      dispose() {
        for (const dispose of disposers.splice(0)) dispose();
      },
    };
  }

  const browserNetworkAudits = new WeakMap();

  async function withAuditedBrowser(run) {
    return withBrowser(async (browser) => {
      await installBrowserGuards(browser);
      const network = installBrowserNetworkAudit(browser);
      browserNetworkAudits.set(browser, network);
      let result;
      let operationError;
      try {
        result = await run(browser, network);
      } catch (error) {
        operationError = error;
      }
      let shutdownError;
      try {
        await network.drainAndAssert('browser shutdown');
      } catch (error) {
        shutdownError = error;
      } finally {
        network.dispose();
        browserNetworkAudits.delete(browser);
      }
      if (operationError && shutdownError) {
        throw new AggregateError(
          [operationError, shutdownError],
          'browser workflow and shutdown network audit failed',
        );
      }
      if (operationError) throw operationError;
      if (shutdownError) throw shutdownError;
      return result;
    });
  }

  async function installCredential(browser, credential) {
    for (const url of [config.apiUrl, config.appUrl]) {
      const result = await browser.send('Network.setCookie', {
        name: credential.name,
        value: credential.value,
        url: url.href,
        path: '/',
        sameSite: 'Lax',
      });
      if (!result.success) throw new Error('Chrome refused a disposable session cookie');
    }
  }

  async function waitForBrowser(browser, label, expression, timeoutMs = config.timeoutMs) {
    const deadline = Date.now() + timeoutMs;
    let last;
    do {
      last = await browser.evaluate(expression);
      if (last?.ready) return last;
      await delay(100);
    } while (Date.now() < deadline);
    const detail = last?.detail;
    throw new Error(
      `${label} did not settle${detail ? ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`,
    );
  }

  async function navigateAndAssert(browser, path, options = {}) {
    const target = endpoint(config.appUrl, path);
    await browser.navigate(target.href, config.timeoutMs);
    const selector = options.selector ?? '';
    const expectedText = options.text ?? '';
    const anyText = options.anyText ?? [];
    const state = await waitForBrowser(
      browser,
      path || '/',
      `(() => {
        const body = document.body?.innerText?.replace(/\\s+/g, ' ').trim() ?? '';
        const main = document.querySelector('main')?.innerText?.replace(/\\s+/g, ' ').trim() ?? '';
        const selectorReady = ${JSON.stringify(selector)}
          ? Boolean(document.querySelector(${JSON.stringify(selector)}))
          : true;
        const textReady = ${JSON.stringify(expectedText)}
          ? body.includes(${JSON.stringify(expectedText)})
          : true;
        const any = ${JSON.stringify(anyText)};
        const anyReady = any.length === 0 || any.some((text) => body.includes(text));
        const bootError = Boolean(document.querySelector('[aria-label="LinearBits could not start"]'));
        return {
          ready: body.length > 10 && selectorReady && textReady && anyReady && !bootError,
          detail: 'url=' + location.pathname + location.search + ', body=' + body.length +
            ', selector=' + selectorReady + ', text=' + textReady + ', main=' + main.slice(0, 240),
        };
      })()`,
    );
    if (!state.ready) throw new Error(`${path || '/'} did not render`);
    await delay(options.settleMs ?? 250);
    const inspection = await browser.evaluate(`(() => {
      const brokenMedia = [...document.images]
        .filter((image) => image.complete && image.naturalWidth === 0)
        .map((image) => image.currentSrc || image.src || '[image]')
        .concat([...document.querySelectorAll('video, audio')]
          .filter((media) => media.error)
          .map((media) => media.currentSrc || media.src || '[media]'));
      return {
        brokenMedia,
        bodyLength: document.body?.innerText?.trim().length ?? 0,
        bootError: Boolean(document.querySelector('[aria-label="LinearBits could not start"]')),
      };
    })()`);
    if (inspection.bootError) throw new Error(`${path || '/'} rendered the boot error boundary`);
    if (inspection.bodyLength < 10) throw new Error(`${path || '/'} rendered an empty document`);
    if (inspection.brokenMedia.length) {
      throw new Error(
        `${path || '/'} has ${inspection.brokenMedia.length} broken media element(s)`,
      );
    }
    await browserNetworkAudits.get(browser)?.drainAndAssert(path || '/', {
      allowBrowserErrors: options.allowErrors === true,
    });
    return inspection;
  }

  async function browserJson(browser, path) {
    const url = endpoint(config.apiUrl, path).href;
    return browser.evaluate(`(async () => {
      try {
        const response = await fetch(${JSON.stringify(url)}, {
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        const text = await response.text();
        let body = null;
        try { body = text ? JSON.parse(text) : null; } catch {}
        return { status: response.status, body };
      } catch (error) {
        return { status: 0, error: String(error) };
      }
    })()`);
  }

  async function setBrowserInput(browser, selector, value) {
    const changed = await browser.evaluate(`(() => {
      const input = document.querySelector(${JSON.stringify(selector)});
      if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return false;
      const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!changed) throw new Error(`missing browser input ${selector}`);
  }

  async function setBrowserInputAt(browser, selector, index, value) {
    const changed = await browser.evaluate(`(() => {
      const input = document.querySelectorAll(${JSON.stringify(selector)})[${index}];
      if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement)) return false;
      const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, ${JSON.stringify(value)});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!changed) throw new Error(`missing browser input ${selector} at index ${index}`);
  }

  async function clickBrowser(browser, selector) {
    const clicked = await browser.evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!(element instanceof HTMLElement)) return false;
      element.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`missing browser control ${selector}`);
  }

  async function clickBrowserByText(browser, selector, text) {
    const clicked = await browser.evaluate(`(() => {
      const normalize = (value) => String(value ?? '').replace(/\\s+/g, ' ').trim();
      const element = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .find((candidate) => normalize(candidate.textContent) === ${JSON.stringify(text)});
      if (!(element instanceof HTMLElement)) return false;
      element.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`missing browser control ${selector} with text ${text}`);
  }

  async function captureJsonDownload(browser, filename, trigger) {
    const downloadDir = await mkdtemp(join(tmpdir(), 'linear-learn-workflow-download-'));
    const disposers = [];
    let timer;
    try {
      await browser.send('Browser.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath: downloadDir,
        eventsEnabled: true,
      });
      const completed = new Promise((resolve, reject) => {
        let started;
        timer = setTimeout(
          () => reject(new Error(`${filename} download did not complete`)),
          config.timeoutMs,
        );
        disposers.push(
          browser.on('Browser.downloadWillBegin', (event) => {
            if (event.suggestedFilename !== filename) return;
            started = event;
          }),
          browser.on('Browser.downloadProgress', (event) => {
            if (!started || event.guid !== started.guid) return;
            if (event.state === 'canceled') {
              clearTimeout(timer);
              reject(new Error(`${filename} download was canceled`));
            } else if (event.state === 'completed') {
              clearTimeout(timer);
              resolve(started);
            }
          }),
        );
      });
      const [started] = await Promise.all([completed, trigger()]);
      if (!String(started.url ?? '').startsWith('blob:')) {
        throw new Error(`${filename} download did not originate from the generated browser blob`);
      }
      const files = (await readdir(downloadDir)).filter((name) => !name.endsWith('.crdownload'));
      if (files.length !== 1 || files[0] !== filename) {
        throw new Error(`${filename} download produced ${files.join(', ') || 'no file'}`);
      }
      const raw = await readFile(join(downloadDir, filename), 'utf8');
      try {
        return { filename, bytes: Buffer.byteLength(raw), data: JSON.parse(raw) };
      } catch {
        throw new Error(`downloaded ${filename} could not be parsed`);
      }
    } finally {
      clearTimeout(timer);
      for (const dispose of disposers) dispose();
      await resetBrowserDownloadsAndRemove(browser, downloadDir);
    }
  }

  async function captureJsonProjectDownload(browser) {
    const filename = `learn-workflow-${nonce}.json`;
    await clickBrowser(browser, '[aria-label="Export project as JSON file"]');
    await waitForBrowser(
      browser,
      'project export dialog',
      `({ ready: Boolean(document.querySelector('[role="dialog"] .project-dialog__input') && document.querySelector('.project-dialog__primary')) })`,
    );
    await setBrowserInput(browser, '.project-dialog__input', filename.replace(/\.json$/, ''));
    const { bytes, data: project } = await captureJsonDownload(browser, filename, () =>
      clickBrowser(browser, '.project-dialog__primary'),
    );
    if (
      project?.version !== 1 ||
      !project.share ||
      !Array.isArray(project.nodes) ||
      !Array.isArray(project.edges)
    ) {
      throw new Error('downloaded project JSON did not contain a complete project state');
    }
    return { filename, bytes };
  }

  async function assertIdentity(role) {
    const identity = await apiRequest(role, '/api/auth/me', {
      expected: role === 'public' ? [200, 204, 401] : 200,
    });
    if (role === 'public') {
      if (identity.body?.id && identity.body?.is_anonymous !== true) {
        throw new Error('public request unexpectedly resolved to an account');
      }
      return null;
    }
    if (!identity.body?.id || identity.body.is_anonymous === true) {
      throw new Error(`${role} credential did not resolve to a signed-in profile`);
    }
    if (role !== 'admin' && identity.body.plan_id !== role) {
      throw new Error(`${role} credential resolved to plan ${identity.body.plan_id || 'unknown'}`);
    }
    return identity.body;
  }

  return {
    apiRequest,
    assertIdentity,
    browserJson,
    captureJsonDownload,
    captureJsonProjectDownload,
    captureRollback,
    clickBrowser,
    clickBrowserByText,
    combineRollbackError,
    delay,
    endpoint,
    errorDetails,
    installCredential,
    mutationRequestId,
    navigateAndAssert,
    ok,
    request,
    requireAudit,
    requireNoAudit,
    responseSummary,
    setBrowserInput,
    setBrowserInputAt,
    waitForBrowser,
    withAuditedBrowser,
  };
}

/**
 * Read the step ids named by `--only` off the command line.
 *
 * Accepts `--only a,b`, `--only=a,b`, and repeats of either. Anything else is
 * rejected rather than ignored: a mistyped flag that is silently dropped runs
 * the entire sweep — every browser session, every sandboxed execution, every
 * admin mutation — when the operator asked for one step.
 */
export function parseOnlyFlags(argv) {
  const requested = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--only') {
      requested.push(...String(argv[index + 1] ?? '').split(','));
      index += 1;
    } else if (arg.startsWith('--only=')) {
      requested.push(...arg.slice('--only='.length).split(','));
    } else {
      throw new Error(`unknown argument ${arg}; usage: --only <step-id>[,<step-id>...]`);
    }
  }
  return requested.map((id) => id.trim()).filter(Boolean);
}

/**
 * Expand the requested step ids through `needs` and return them in manifest
 * order.
 *
 * `needs` is transitive on purpose. A step selected on the command line pulls
 * in its prerequisites, and theirs, because the alternative is the failure this
 * whole mechanism exists to prevent: `--only free-cold-reload` reading back
 * learner state nobody seeded, finding nothing, and reporting a pass. Manifest
 * order is preserved rather than dependency order so one step's run and the
 * full sweep exercise the surfaces in the same sequence.
 *
 * An unknown id is fatal. It is almost always a typo, and the quiet
 * alternative — running nothing, or running everything — both read as success.
 * The manifest itself is checked on every call, including a full sweep: a
 * duplicated id or a `needs` entry naming a step that does not exist breaks
 * `--only` for that step alone, so it would otherwise stay invisible until an
 * operator tried to run the one step they cared about.
 */
export function selectWorkflowSteps(steps, requested) {
  const byId = new Map(steps.map((step) => [step.id, step]));
  if (byId.size !== steps.length) {
    throw new Error('workflow manifest declares the same step id twice');
  }
  for (const step of steps) {
    for (const need of step.needs) {
      if (!byId.has(need)) throw new Error(`step ${step.id} needs unknown step ${need}`);
    }
  }
  if (!requested.length) return steps;
  const selected = new Set();
  const visit = (id) => {
    const step = byId.get(id);
    if (!step) {
      throw new Error(`unknown step ${id}; known steps: ${steps.map((one) => one.id).join(', ')}`);
    }
    if (selected.has(id)) return;
    selected.add(id);
    for (const need of step.needs) visit(need);
  };
  for (const id of requested) visit(id);
  return steps.filter(({ id }) => selected.has(id));
}
