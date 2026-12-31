import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { routeHostnames } from '../../lib/wranglerConfig.mjs';
import worker, { selectUpstreamTarget } from './worker.mjs';

const ENV = {
  CORE_ORIGIN: 'https://core-internal.up.railway.app',
  LEARN_ORIGIN: 'https://learn-internal.up.railway.app',
  JOBS_ORIGIN: 'https://jobs-internal.up.railway.app',
  ERP_ORIGIN: 'https://erp-internal.up.railway.app',
  ERP_CUSTOM_HOSTS: 'shop.acme.example,erp.linearbits.com',
  ERP_WILDCARD_BASE: 'erp.linearbits.com',
  EDGE_PROXY_SECRET: 'edge-shared-secret-value',
};

test('wrangler.toml claims only the apex zone and disables preview/workers.dev URLs', () => {
  const config = readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8');
  assert.match(config, /^workers_dev = false$/m);
  assert.match(config, /^preview_urls = false$/m);
  assert.deepEqual(routeHostnames(config), ['linearbits.com']);
});

test('selectUpstreamTarget classifies Core, Learn, Jobs, ERP, custom ERP domains, and internal routes', () => {
  const targetFor = (rawUrl) => selectUpstreamTarget(new URL(rawUrl), ENV);

  assert.equal(targetFor('https://linearbits.com/'), 'core');
  assert.equal(targetFor('https://linearbits.com/pricing'), 'core');
  assert.equal(targetFor('https://linearbits.com/api/auth/login'), 'core');
  assert.equal(targetFor('https://linearbits.com/api/billing/checkout'), 'core');
  assert.equal(targetFor('https://linearbits.com/api/erp/workspaces'), 'core');
  assert.equal(targetFor('https://linearbits.com/api/mcp'), 'core');

  assert.equal(targetFor('https://linearbits.com/learn'), 'learn');
  assert.equal(targetFor('https://linearbits.com/learn/sw.js'), 'learn');
  assert.equal(targetFor('https://linearbits.com/learn/assets/app.js'), 'learn');
  assert.equal(targetFor('https://linearbits.com/courses/algorithms'), 'learn');
  assert.equal(targetFor('https://linearbits.com/dojo/arrays'), 'learn');
  assert.equal(targetFor('https://linearbits.com/r/abc'), 'learn');
  assert.equal(targetFor('https://linearbits.com/__runner/main.js'), 'learn');
  assert.equal(targetFor('https://linearbits.com/api/content/catalog'), 'learn');
  assert.equal(targetFor('https://linearbits.com/api/progress'), 'learn');
  assert.equal(targetFor('https://linearbits.com/api/ext/study-journal/entries'), 'learn');

  assert.equal(targetFor('https://linearbits.com/jobs'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/jobs/sw.js'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/jobs/manifest.webmanifest'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/jobs/pipeline'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/api/jobs/applications'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/api/employer/organizations'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/api/extension/v1/bootstrap'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/api/resumes'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/api/public/resumes/share-1'), 'jobs');
  assert.equal(targetFor('https://linearbits.com/api/mail/inbound/webhook'), 'jobs');

  assert.equal(targetFor('https://linearbits.com/erp'), 'erp');
  assert.equal(targetFor('https://linearbits.com/erp/sw.js'), 'erp');
  assert.equal(targetFor('https://linearbits.com/erp/pos'), 'erp');
  assert.equal(targetFor('https://linearbits.com/accept-invite?token=abc'), 'erp');
  assert.equal(targetFor('https://linearbits.com/api/v1/entities/Product'), 'erp');
  assert.equal(targetFor('https://linearbits.com/api/platform/tenants'), 'erp');
  assert.equal(targetFor('https://shop.acme.example/pos'), 'erp');
  assert.equal(targetFor('https://tenant-one.erp.linearbits.com/api/v1/auth/me'), 'erp');

  assert.equal(targetFor('https://linearbits.com/api/internal/v1/privacy/export'), 'internal_blocked');
  assert.equal(targetFor('https://shop.acme.example/api/internal/v1/events/webhook'), 'internal_blocked');
});

test('blocks /api/internal/* with 404 before calling any upstream', async (t) => {
  t.mock.method(globalThis, 'fetch', () => {
    throw new Error('upstream fetch must not run for internal routes');
  });
  const req = new Request('https://linearbits.com/api/internal/v1/admin/learn/summary', {
    method: 'POST',
    headers: { 'X-Request-ID': 'req-internal-1' },
  });
  const res = await worker.fetch(req, ENV);
  assert.equal(res.status, 404);
  assert.equal(res.headers.get('X-Request-ID'), 'req-internal-1');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
});

test('strips forged X-LinearBits-* headers, injects edge trust headers, and preserves cookies and host', async (t) => {
  let capturedUrl = '';
  let capturedInit;
  t.mock.method(globalThis, 'fetch', async (target, init) => {
    capturedUrl = String(target);
    capturedInit = init;
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': 'lb_session=abc; Path=/; HttpOnly; SameSite=Lax',
      },
    });
  });

  const req = new Request('https://linearbits.com/api/jobs/applications?limit=10', {
    method: 'GET',
    headers: {
      Cookie: 'lb_session=existing',
      'CF-Connecting-IP': '198.51.100.7',
      'X-LinearBits-Edge-Secret': 'forged-secret',
      'X-LinearBits-Country': 'KP',
      'X-LinearBits-Client-IP': '10.0.0.1',
      'X-LinearBits-Studio-Account': 'acct-1',
      'X-Forwarded-Host': 'evil.example',
    },
  });
  Object.defineProperty(req, 'cf', { value: { country: 'us' } });

  const res = await worker.fetch(req, ENV);
  assert.equal(res.status, 200);
  assert.equal(capturedUrl, 'https://jobs-internal.up.railway.app/api/jobs/applications?limit=10');
  assert.equal(capturedInit.redirect, 'manual');
  assert.equal(capturedInit.headers.get('Cookie'), 'lb_session=existing');
  assert.equal(capturedInit.headers.get('X-Forwarded-Host'), 'linearbits.com');
  assert.equal(capturedInit.headers.get('X-Forwarded-Proto'), 'https');
  assert.equal(capturedInit.headers.get('CF-Connecting-IP'), '198.51.100.7');
  assert.equal(capturedInit.headers.get('X-LinearBits-Client-IP'), '198.51.100.7');
  assert.equal(capturedInit.headers.get('X-LinearBits-Country'), 'US');
  assert.equal(capturedInit.headers.get('X-LinearBits-Edge-Secret'), 'edge-shared-secret-value');
  assert.equal(capturedInit.headers.get('X-LinearBits-Studio-Account'), 'acct-1');
  assert.ok(res.headers.get('X-Request-ID'));
  assert.match(res.headers.get('Set-Cookie'), /lb_session=abc/);
});

test('passes WebSocket upgrades through to ERP and Jobs upstreams', async (t) => {
  let seenUpgrade = '';
  let seenTarget = '';
  t.mock.method(globalThis, 'fetch', async (target, init) => {
    seenTarget = String(target);
    seenUpgrade = init.headers.get('Upgrade');
    return new Response(null, { status: 200 });
  });

  const res = await worker.fetch(
    new Request('https://linearbits.com/api/v1/ws', {
      headers: { Upgrade: 'websocket', Connection: 'Upgrade' },
    }),
    ENV,
  );
  assert.equal(res.status, 200);
  assert.equal(seenTarget, 'https://erp-internal.up.railway.app/api/v1/ws');
  assert.equal(seenUpgrade, 'websocket');
});

test('refuses self-routing or unconfigured upstream origins with 503', async () => {
  const res = await worker.fetch(new Request('https://linearbits.com/learn'), {
    ...ENV,
    LEARN_ORIGIN: 'https://linearbits.com',
  });
  assert.equal(res.status, 503);
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
});
