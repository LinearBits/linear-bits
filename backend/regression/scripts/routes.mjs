import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
export const collectionRoot = path.resolve(scriptsDir, '..');
export const serviceRoot = path.resolve(collectionRoot, '..');

let inventoryCache;

// The production server's tags (root Dockerfile), shared by the route inventory and the
// local round and stress servers. A sibling that is absent or not required by
// backend/go.mod falls back to its no_* tag, as in scripts/qa/pad-api-check.sh.
export function serverBuildTags(root = serviceRoot) {
  const hostModule = fs.readFileSync(path.join(root, 'go.mod'), 'utf8');
  const sibling = (repo, modulePath, embedded, absent) =>
    fs.existsSync(path.join(root, '..', '..', repo, 'backend', 'go.mod')) &&
    hostModule.includes(modulePath)
      ? embedded
      : absent;
  return [
    sibling('linear-erp', 'github.com/LinearBits/linear-erp', 'erp_embedded', 'no_erp'),
    'ext_study_journal',
    sibling('linear-job', 'github.com/LinearBits/linear-job', 'jobs_embedded', 'no_jobs'),
  ].join(' ');
}

function routeInventory() {
  if (inventoryCache) return inventoryCache;
  const output = execFileSync(
    'go',
    ['run', '-tags', serverBuildTags(), './regression/tools/routeinventory'],
    {
      cwd: serviceRoot,
      encoding: 'utf8',
      env: { ...process.env, GOWORK: 'off', GOFLAGS: '-mod=readonly', AUTHORING_ENABLED: 'false' },
    },
  );
  inventoryCache = JSON.parse(output);
  return inventoryCache;
}

export function registeredRoutes() {
  return routeInventory().routes;
}

const pathValues = {
  achID: '{{missingAchievementId}}',
  code: '{{missingRoomCode}}',
  courseId: '{{missingCourseId}}',
  educatorId: '{{missingUuid2}}',
  field: '{{missingField}}',
  game: '{{missingGame}}',
  id: '{{missingUuid}}',
  itemId: '{{missingItemId}}',
  key: '{{missingEntitlementKey}}',
  learnerId: '{{missingUuid2}}',
  manageToken: '{{missingManageToken}}',
  offer_id: '{{missingOfferId}}',
  provider: '{{missingProvider}}',
  requesterID: '{{missingUuid3}}',
  resource: '{{missingResource}}',
  slug: '{{missingCredentialSlug}}',
  source: '{{missingSource}}',
  token: '{{missingToken}}',
};

export function concretePath(pattern) {
  return pattern.replace(
    /\{([^}]+)\}/g,
    (_, name) => pathValues[name] ?? `regression-missing-${name.toLowerCase()}`,
  );
}

export function routeKey(route) {
  return `${route.method} ${route.pattern}`;
}

export function routeFileName(route) {
  const slug = `${route.method}-${route.pattern}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 92);
  const digest = crypto.createHash('sha256').update(routeKey(route)).digest('hex').slice(0, 8);
  return `${slug}-${digest}.bru`;
}

export function routeNeedsAdmin(route) {
  return route.pattern.startsWith('/api/admin/') || route.pattern.startsWith('/api/erp/admin/');
}

export function routeRequiresServiceCredential(route) {
  return (
    route.pattern.startsWith('/api/extension/v1/') ||
    route.pattern === '/api/mcp' ||
    route.pattern === '/api/telegram/webhook'
  );
}

export function routeIsPublic(route) {
  const authenticatedRoutes = new Set([
    'POST /api/auth/resend-activation',
    'POST /api/auth/stop-impersonation',
    'POST /api/interviews/token/{token}/join-request',
  ]);
  if (authenticatedRoutes.has(routeKey(route))) return false;
  const publicRoutes = new Set([
    'GET /api/tech-skills',
    'GET /api/tech-skills/categories',
    'POST /api/tech-skills/lookup',
    'GET /api/tech-skills/{id}',
    'GET /api/erp/status',
  ]);
  if (publicRoutes.has(routeKey(route))) return true;
  const publicPrefixes = [
    '/api/auth/',
    '/api/calendly/book/',
    '/api/calendly/manage/',
    '/api/company/',
    '/api/credentials/public/',
    '/api/interviews/token/',
    '/api/learning-reminders/unsubscribe',
    '/api/pages/',
  ];
  return (
    route.pattern === '/' ||
    route.pattern === '/healthz' ||
    route.pattern === '/readyz' ||
    route.pattern === '/new' ||
    route.pattern === '/ws' ||
    route.pattern === '/.well-known/linearbits-credential-jwks.json' ||
    route.pattern === '/api/billing/webhook' ||
    route.pattern === '/api/config/site' ||
    publicPrefixes.some((prefix) => route.pattern.startsWith(prefix))
  );
}

export function allowsServiceUnavailable(route) {
  const routes = new Set([
    // The image gunzips the book at build; a local binary only has the .gz.
    'GET /api/admin/books/problem-memory-rooms.pdf',
    'POST /api/admin/engagement/product-updates',
    'POST /api/admin/lesson-media',
    'POST /api/admin/platform-reports/daily/send',
    'POST /api/learning/run-challenges',
    'POST /api/learning/run-token',
    'POST /api/learning/verify-run-v2',
    'POST /api/jobs/applications/{id}/apply-by-email',
    'POST /api/jobs/apply-inbox/disable',
    'POST /api/jobs/apply-inbox/enable',
    'POST /api/jobs/telegram/link-code',
    'POST /api/mail/inbound/webhook',
    'POST /api/tech-skills/skill-prep',
    'POST /api/tech-skills/skill-prep/evaluate',
    'GET /api/tech-skills',
    'GET /api/tech-skills/categories',
    'POST /api/tech-skills/lookup',
    'GET /api/tech-skills/{id}',
  ]);
  const prefixes = [
    '/api/admin/jobs/',
    '/api/auth/github/',
    '/api/auth/google/',
    '/api/auth/otp/',
    '/api/auth/wallet/',
    '/api/billing/checkout',
    '/api/billing/credits/checkout',
    '/api/billing/addons',
    '/api/billing/portal',
    '/api/billing/webhook',
    '/api/calendly/google-calendar/',
    '/api/collab/',
    '/api/integrations/storage/',
    '/api/learning/ai',
    '/api/learning/calibration',
    '/api/learning/misconceptions',
    '/api/learning/similar',
    '/api/profiles/me/integrations/ai/',
    '/api/profiles/me/integrations/storage/',
    '/api/voice/',
  ];
  return routes.has(routeKey(route)) || prefixes.some((prefix) => route.pattern.startsWith(prefix));
}

export function allowsMethodNotAllowed(route) {
  return (
    (route.method === 'GET' && route.pattern === '/api/learning/echoes') ||
    (route.method === 'DELETE' && route.pattern === '/api/problem-canvases/{itemId}')
  );
}
