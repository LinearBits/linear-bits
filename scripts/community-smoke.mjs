import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const learn = `http://127.0.0.1:${process.env.PAD_DEV_WEB_PORT || 4431}`;
const api = `http://127.0.0.1:${process.env.PAD_DEV_API_PORT || 8170}`;
const catalog = `http://127.0.0.1:${process.env.PAD_DEV_CATALOG_PORT || 4490}`;
const state = resolve(
  fileURLToPath(new URL('../', import.meta.url)),
  process.env.PAD_DEV_STATE_DIR || '.local/community',
);
const password = (await readFile(resolve(state, 'admin-password'), 'utf8')).trim();

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200, new URL(url).pathname);
  return response;
}

const home = await request(learn);
const html = await home.text();
assert.match(html, /LinearBits/);
assert.ok(html.includes(`rel="canonical" href="${learn}/"`), 'Uses the contributor origin');
assert.ok(!html.includes('name="google-site-verification"'), 'Has no hosted verification tag');
const runner = await fetch(`${learn}/__runner/status`, { signal: AbortSignal.timeout(5000) });
assert.equal(runner.headers.has('x-runner-status'), false, 'Hosted runner proxy is disabled');
await request(`${api}/readyz`);
await request(`${api}/collab/healthz`);
await request(`${api}/api/ext/study-journal/_health`);
const siteConfig = await request(`${api}/api/config/site`).then((response) => response.json());
assert.equal(
  typeof siteConfig.featureFlags?.ext_study_journal_enabled,
  'boolean',
  'Public site config exposes registered ext_* flags',
);
const analytics = await request(`${api}/api/analytics/config`).then((response) => response.json());
assert.equal(analytics.providers.gtm.enabled, false, 'Hosted GTM is disabled');
assert.equal(analytics.providers.ga4.public_identifier, '', 'Has no hosted GA4 property');
const assets = await request(`${catalog}/healthz`).then((response) => response.json());
assert.equal(assets.fixtureMode, true);
assert.equal(assets.productionFallback, false);
assert.ok(assets.count > 0, 'Catalog manifest contains assets');

const problemId = 'two-sum-sorted';
const problem = await request(`${api}/api/content/problems/${problemId}?view=brief`).then(
  (response) => response.json(),
);
assert.equal(problem.id, problemId, 'The standalone database serves a seeded problem');

const manifest = JSON.parse(
  await readFile(
    new URL(
      '../node_modules/@linearbits/shared/dist/assets/catalog-manifest.json',
      import.meta.url,
    ),
    'utf8',
  ),
);
const image = Object.values(manifest.assets).find(({ key }) => key.endsWith('.webp'));
assert.ok(image, 'Catalog manifest includes a WebP asset');
const plate = await request(`${learn}/catalog/${image.key}`);
assert.match(plate.headers.get('content-type') || '', /^image\//);
await plate.body.cancel();

const email = process.env.PAD_DEV_ADMIN_EMAIL || 'community-admin@localhost.example';
const login = await request(`${api}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Origin: learn },
  body: JSON.stringify({ identifier: email, password }),
});
const cookie = login.headers
  .getSetCookie()
  .map((value) => value.split(';', 1)[0])
  .join('; ');
assert.ok(cookie, 'Login returned a session cookie');
const session = await request(`${api}/api/auth/me`, { headers: { cookie, Origin: learn } });
const owner = await session.json();
assert.equal(owner.email, email, 'Session belongs to the disposable admin');
assert.equal(owner.admin_role, 'owner');
const expectedDomain = email.split('@').at(-1);
assert.equal(
  owner.admin_email_domain,
  expectedDomain,
  'Owner session exposes its verified staff domain',
);
const access = await request(`${api}/api/admin/access`, {
  headers: { cookie, Origin: learn },
}).then((response) => response.json());
assert.deepEqual(
  access.allowed_domains,
  [expectedDomain],
  'Owner can manage the configured domain',
);
const sessionHeaders = { cookie, Origin: learn };
const erp = await request(`${api}/api/erp/status`, { headers: sessionHeaders }).then((response) =>
  response.json(),
);
const erpMode = (await readFile(resolve(state, 'erp-enabled'), 'utf8')).trim();
assert.match(erpMode, /^(true|false)$/);
assert.equal(erp.mounted, erpMode === 'true', 'ERP mounting matches the contributor build');
if (erp.mounted) {
  assert.ok(erp.moduleCount > 0, 'The embedded ERP registers its modules');
  const workspaces = await request(`${api}/api/erp/workspaces`, { headers: sessionHeaders }).then(
    (response) => response.json(),
  );
  assert.ok(Array.isArray(workspaces.workspaces), 'The signed-in ERP workspace API is available');
  if (process.env.PAD_DEV_REDIS_URL) {
    const overview = await request(`${api}/api/erp/admin/overview`, {
      headers: sessionHeaders,
    }).then((response) => response.json());
    assert.equal(overview.runtime.redisConnected, true, 'The embedded ERP is connected to Redis');
  }
}
const extAdmin = await request(`${api}/api/admin/extensions`, {
  headers: sessionHeaders,
}).then((response) => response.json());
assert.ok(
  Array.isArray(extAdmin.modules) &&
    extAdmin.modules.some((m) => m.name === 'study-journal' && m.healthy === true),
  'Owner Extensions Workbench reports healthy study-journal module',
);
assert.ok(
  Array.isArray(extAdmin.flags) &&
    extAdmin.flags.some((f) => f.key === 'ext_study_journal_enabled'),
  'Owner Extensions Workbench reports registered ext_* flags',
);
const bookmarkUrl = `${api}/api/bookmarks`;
const existing = await request(bookmarkUrl, { headers: sessionHeaders }).then((r) => r.json());
const setBookmark = (saved) =>
  request(bookmarkUrl, {
    method: 'PATCH',
    headers: { ...sessionHeaders, 'Content-Type': 'application/json' },
    body: JSON.stringify({ add: saved ? [problemId] : [], remove: saved ? [] : [problemId] }),
  });
const wasSaved = existing.itemIds.includes(problemId);
try {
  await setBookmark(!wasSaved);
  const persisted = await request(bookmarkUrl, { headers: sessionHeaders }).then((r) => r.json());
  assert.equal(persisted.itemIds.includes(problemId), !wasSaved, 'Bookmark state persists');
} finally {
  await setBookmark(wasSaved);
}
const restored = await request(bookmarkUrl, { headers: sessionHeaders }).then((r) => r.json());
assert.deepEqual(new Set(restored.itemIds), new Set(existing.itemIds), 'Bookmark state restored');
console.log(
  `Learn, API, ERP (${erp.mounted ? 'embedded' : 'disabled'}), collaboration, seeded curriculum, catalog proxy, admin session, and bookmark persistence passed.`,
);
