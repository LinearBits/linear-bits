#!/usr/bin/env node
/**
 * Real-Chrome end-to-end verification of the unified LinearBits enterprise
 * application across Learn, Embedded ERP, Jobs, Admin, Unified Search,
 * Notification Center, and cross-module continuity APIs.
 *
 * Expects the frontend (`LINEAR_LEARN_URL`, default http://127.0.0.1:4321) and
 * unified Go server (`LINEAR_LEARN_API_URL`, default http://127.0.0.1:8070) to
 * be running locally.
 */
import { withBrowser } from '../lib/browser-smoke.mjs';

const BASE_URL = (process.env.LINEAR_LEARN_URL || 'http://127.0.0.1:4321').replace(/\/+$/, '');
const API_URL = (process.env.LINEAR_LEARN_API_URL || 'http://127.0.0.1:8070').replace(/\/+$/, '');
const ADMIN_EMAIL = process.env.SMOKE_ADMIN_EMAIL || 'admin@linearbits.com';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD || 'VerifyAdmin123!';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(browser, expression, { timeoutMs = 20_000, label = 'condition' } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastValue = null;
  while (Date.now() < deadline) {
    lastValue = await browser.evaluate(expression);
    if (lastValue && (typeof lastValue !== 'object' || lastValue.ok)) return lastValue;
    await delay(150);
  }
  throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(lastValue)}`);
}

const MOUNTED_EXPR = `(() => {
  const root = document.getElementById('root');
  if (!root) return { ok: false, reason: 'no #root' };
  const shell = root.querySelector('.boot-shell, [data-boot-shell]');
  const text = (document.body.innerText || '').trim();
  return {
    ok: !shell && text.length > 20,
    path: location.pathname,
    textLen: text.length,
    sample: text.slice(0, 140),
  };
})()`;

const uncaught = [];
const serverErrors = [];
const report = [];

await withBrowser(async (browser) => {
  await browser.send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  browser.on('Runtime.exceptionThrown', (params) => {
    const desc =
      params.exceptionDetails?.exception?.description ||
      params.exceptionDetails?.text ||
      'Uncaught exception';
    uncaught.push(desc);
  });

  const consoleErrors = [];
  browser.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      const msg = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      consoleErrors.push(msg);
    }
  });

  browser.on('Network.responseReceived', (params) => {
    const url = params.response?.url || '';
    const status = params.response?.status || 0;
    if (status >= 500 && (url.startsWith(BASE_URL) || url.startsWith(API_URL))) {
      serverErrors.push(`${status} ${url}`);
    }
  });

  // 1. Public routes
  for (const path of ['/', '/home', '/learn']) {
    await browser.navigate(`${BASE_URL}${path}`);
    const mounted = await waitFor(browser, MOUNTED_EXPR, { label: `public ${path}` });
    report.push(`public ${path}: mounted (${mounted.textLen} chars)`);
  }

  // 2. Sign in through the real browser session (sets HttpOnly session cookie)
  const login = await browser.evaluate(`(async () => {
    const res = await fetch(${JSON.stringify(`${API_URL}/api/auth/login`)}, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: ${JSON.stringify(ADMIN_EMAIL)},
        password: ${JSON.stringify(ADMIN_PASSWORD)},
      }),
    });
    const body = await res.json().catch(() => null);
    return { status: res.status, ok: res.ok, email: body?.profile?.email || body?.email || null };
  })()`);
  if (!login?.ok) {
    throw new Error(`Admin sign-in failed: ${JSON.stringify(login)}`);
  }
  report.push(`auth login: HTTP ${login.status} (${login.email ?? ADMIN_EMAIL})`);

  // 3. Verify live cross-module continuity endpoints with browser credentials
  const apiChecks = [
    { path: '/healthz', expectKey: null },
    { path: '/readyz', expectKey: null },
    { path: '/api/people/me', expectKey: 'learn' },
    { path: '/api/erp/workspaces', expectKey: 'workspaces' },
    { path: '/api/erp/certifications', expectKey: 'certifications' },
    { path: '/api/notifications?limit=10', expectKey: 'notifications' },
    { path: '/api/notifications/preferences', expectKey: 'preferences' },
    { path: '/api/search?q=Two', expectKey: 'hits' },
    { path: '/api/admin/audit?limit=5', expectKey: 'rows' },
    { path: '/api/admin/billing/unified-ledger?limit=5', expectKey: 'rows' },
    { path: '/api/erp/admin/overview', expectKey: 'tenantSummary' },
  ];
  for (const check of apiChecks) {
    const res = await browser.evaluate(`(async () => {
      const r = await fetch(${JSON.stringify(`${API_URL}${check.path}`)}, { credentials: 'include' });
      const text = await r.text();
      let json = null;
      try { json = JSON.parse(text); } catch {}
      return {
        status: r.status,
        ok: r.ok,
        hasKey: ${JSON.stringify(check.expectKey)} ? Boolean(json && Object.prototype.hasOwnProperty.call(json, ${JSON.stringify(check.expectKey)})) : true,
        keys: json && typeof json === 'object' ? Object.keys(json).slice(0, 8) : [],
      };
    })()`);
    if (!res?.ok || !res?.hasKey) {
      throw new Error(`API continuity check failed for ${check.path}: ${JSON.stringify(res)}`);
    }
    report.push(`API ${check.path}: HTTP ${res.status} (keys: ${res.keys.join(', ')})`);
  }

  // 4. Signed-in shell continuity: Notification Center + Global Search
  await browser.navigate(`${BASE_URL}/learn`);
  await waitFor(browser, MOUNTED_EXPR, { label: 'signed-in /learn' });

  const bellOpened = await waitFor(
    browser,
    `(() => {
      const btn = document.querySelector('button[aria-label*="Notification" i]');
      if (!btn) return { ok: false, reason: 'bell not rendered yet' };
      return { ok: true, label: btn.getAttribute('aria-label') };
    })()`,
    { label: 'Notification Center bell in AppHeader' },
  );
  await browser.evaluate(`document.querySelector('button[aria-label*="Notification" i]')?.click()`);
  const notifPopover = await waitFor(
    browser,
    `(() => {
      const dialog = document.querySelector('[role="dialog"][aria-label*="Notification" i], [aria-label="Notification Center"]');
      const text = (dialog?.innerText || document.body.innerText || '');
      const hasTabs = text.includes('All') && text.includes('Learn') && text.includes('ERP');
      return { ok: Boolean(dialog && hasTabs), hasDialog: Boolean(dialog), hasTabs };
    })()`,
    { label: 'Notification Center popover & module filter tabs' },
  );
  report.push(
    `Notification Center: bell="${bellOpened.label}", dialog=${notifPopover.hasDialog}, tabs=${notifPopover.hasTabs}`,
  );
  // Close Notification Center cleanly by toggling the bell button
  await browser.evaluate(`document.querySelector('button[aria-label*="Notification" i]')?.click()`);
  await delay(150);

  // Open Global Search (⌘K / SearchTrigger) and query "Two Sum"
  const searchReady = await waitFor(
    browser,
    `(() => {
      let input = document.querySelector('input[role="combobox"]');
      if (!input) {
        const trigger =
          document.querySelector('button[aria-keyshortcuts*="Meta+K"]') ||
          document.querySelector('header button[aria-label*="Search" i]');
        trigger?.click();
        return {
          ok: false,
          reason: 'waiting for command palette combobox',
          triggerLabel: trigger?.getAttribute('aria-label') || null,
          dialogs: [...document.querySelectorAll('[role="dialog"]')].map((d) => d.getAttribute('aria-label') || d.className),
          toasts: [...document.querySelectorAll('[role="status"], [role="alert"]')].map((e) => e.textContent?.trim()),
        };
      }
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'Two Sum');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return { ok: true };
    })()`,
    { label: 'Global Search modal input', timeoutMs: 12_000 },
  );
  const searchHits = await waitFor(
    browser,
    `(() => {
      const dialog = document.querySelector('[role="dialog"] [role="listbox"]');
      const text = dialog?.innerText || '';
      const hasHit = /Two Sum/i.test(text);
      const options = document.querySelectorAll('[role="dialog"] [role="option"]').length;
      return { ok: hasHit && options > 0, hasHit, options };
    })()`,
    { label: 'Global Search results for "Two Sum"' },
  );
  report.push(`Global Search (⌘K): input=${searchReady.ok}, options=${searchHits.options}`);
  await browser.evaluate(
    `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`,
  );
  await delay(150);

  // 5. ERP Workspace surface (/erp)
  await browser.navigate(`${BASE_URL}/erp`);
  const erpState = await waitFor(
    browser,
    `(() => {
      const text = (document.body.innerText || '').trim();
      const ready = text.length > 40 && !/Loading workspace/i.test(text);
      return {
        ok: ready,
        path: location.pathname,
        hasLinearBits: /LinearBits|Workspace|Personal|Organization|Dashboard/i.test(text),
        sample: text.slice(0, 140),
      };
    })()`,
    { label: '/erp workspace' },
  );
  report.push(`route /erp: mounted at ${erpState.path} (erpContent=${erpState.hasLinearBits})`);

  // 6. Jobs surface (/jobs)
  await browser.navigate(`${BASE_URL}/jobs`);
  const jobsState = await waitFor(browser, MOUNTED_EXPR, { label: '/jobs' });
  report.push(`route /jobs: mounted at ${jobsState.path} (${jobsState.textLen} chars)`);

  // 7. Admin Control Plane: /admin/audit, /admin/billing, /admin/erp
  await browser.navigate(`${BASE_URL}/admin/audit`);
  const auditState = await waitFor(
    browser,
    `(() => {
      const text = document.body.innerText || '';
      const select = [...document.querySelectorAll('select')].find((el) =>
        [...el.options].some((o) => /All sources/i.test(o.textContent || '')),
      );
      return {
        ok: Boolean(select) && /Audit/i.test(text),
        hasSourceSelect: Boolean(select),
        options: select ? [...select.options].map((o) => o.textContent?.trim()) : [],
      };
    })()`,
    { label: '/admin/audit unified Source filter' },
  );
  report.push(
    `route /admin/audit: sourceFilter=${auditState.hasSourceSelect} (${auditState.options.join(', ')})`,
  );

  await browser.navigate(`${BASE_URL}/admin/billing`);
  const billingState = await waitFor(
    browser,
    `(() => {
      const text = document.body.innerText || '';
      const select = document.querySelector('select[aria-label="Revenue source"]');
      if (!select) {
        const ledgersBtn = [...document.querySelectorAll('button, [role="tab"]')].find((el) =>
          /^Ledgers$/i.test((el.textContent || '').trim()),
        );
        ledgersBtn?.click();
      }
      return {
        ok: Boolean(select),
        hasUnifiedLedger: Boolean(select),
        options: select ? [...select.options].map((o) => o.textContent?.trim()) : [],
        hasBillingText: /Billing|Revenue|Unified/i.test(text),
      };
    })()`,
    { label: '/admin/billing Unified Revenue Ledger panel (Ledgers preset)' },
  );
  report.push(
    `route /admin/billing (Unified Ledger): sourceSelect=${billingState.hasUnifiedLedger} (${billingState.options.join(', ')})`,
  );

  await browser.navigate(`${BASE_URL}/admin/erp`);
  const erpAdminState = await waitFor(
    browser,
    `(() => {
      const text = document.body.innerText || '';
      const tenantsTab = [...document.querySelectorAll('button, [role="tab"]')].find((el) =>
        /^Tenants$/i.test((el.textContent || '').trim()),
      );
      const typeGroup = document.querySelector('[aria-label="Filter tenant type"]');
      if (!typeGroup && tenantsTab) tenantsTab.click();
      const labels = typeGroup
        ? [...typeGroup.querySelectorAll('button')].map((b) => b.textContent?.trim())
        : [];
      return {
        ok: Boolean(typeGroup) && labels.includes('All types') && labels.includes('Personal'),
        hasTypeFilter: Boolean(typeGroup),
        options: labels,
      };
    })()`,
    { label: '/admin/erp Platform Tenants tab with tenant_type filter' },
  );
  report.push(
    `route /admin/erp (Tenants): typeFilter=${erpAdminState.hasTypeFilter} (${erpAdminState.options.join(', ')})`,
  );

  await delay(300);
});

if (uncaught.length > 0 || serverErrors.length > 0) {
  console.error('Enterprise continuity smoke FAILED:');
  if (uncaught.length) console.error('  Uncaught JS exceptions:', uncaught);
  if (serverErrors.length) console.error('  HTTP 5xx responses:', serverErrors);
  process.exit(1);
}

console.log('Enterprise continuity browser smoke PASSED:');
for (const line of report) {
  console.log(`  ✓ ${line}`);
}
