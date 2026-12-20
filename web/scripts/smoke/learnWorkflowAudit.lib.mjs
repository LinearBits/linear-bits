import { rm } from 'node:fs/promises';
import { parseSmokeCredential } from './smokeCredential.lib.mjs';

export const REQUIRED_NODE_VERSION = '24.19.0';

export function serverRequestId(response) {
  const requestId = response?.headers?.get?.('X-Request-ID')?.trim();
  if (!requestId) throw new Error('mutation response did not include X-Request-ID');
  return requestId;
}

export async function resetBrowserDownloadsAndRemove(browser, downloadDir) {
  try {
    await browser.send('Browser.setDownloadBehavior', {
      behavior: 'deny',
      eventsEnabled: false,
    });
  } finally {
    await rm(downloadDir, { recursive: true, force: true });
  }
}

export const ADMIN_WORKFLOW_MODULES = Object.freeze([
  {
    id: 'content',
    path: 'content',
    title: 'Content Studio',
    readPath: '/api/admin/learn/free-set',
    mutation: {
      mode: 'reversible',
      coverage: 'draft plan-template create, read, update, and delete',
      auditResources: ['plan_templates'],
    },
  },
  {
    id: 'pages',
    path: 'pages',
    title: 'Pages & Docs',
    readPath: '/api/admin/pages?_start=0&_end=1',
    mutation: {
      mode: 'reversible',
      coverage: 'draft page create, read, update, and delete',
      auditResources: ['pages'],
    },
  },
  {
    id: 'interview',
    path: 'interview',
    title: 'Interview ops',
    readPath: '/api/admin/scheduling/bookings?_start=0&_end=1',
    mutation: {
      mode: 'reversible',
      coverage: 'availability override create, read, and delete',
      auditResources: ['scheduling_availability_override'],
    },
  },
  {
    id: 'jobs',
    path: 'jobs',
    title: 'Jobs',
    readPath: '/api/jobs/admin/kpis',
    mutation: {
      mode: 'read_only',
      coverage: 'pipeline numbers, AI Apply pacing, outbox, and extension token reads',
      reason:
        'Pacing, retry, and revoke writes act on live job applications, so the audit only reads.',
      auditResources: [],
    },
  },
  {
    id: 'errors',
    path: 'errors',
    title: 'Error reporting',
    readPath: '/api/admin/client-errors?window=24h&_start=0&_end=1&status=open',
    mutation: {
      mode: 'read_only',
      coverage: 'browser and backend error inbox reads',
      reason:
        'Triage changes monitoring state and source maps are immutable, so the audit only reads.',
      auditResources: [],
    },
  },
  {
    id: 'feedback',
    path: 'feedback',
    title: 'Feedback',
    readPath: '/api/admin/feedback?_start=0&_end=1',
    mutation: {
      mode: 'reversible',
      coverage: 'internal report create, read, update, and delete',
      auditResources: ['product_feedback'],
    },
  },
  {
    id: 'users',
    path: 'users',
    title: 'Accounts',
    readPath: '/api/admin/users?_start=0&_end=1',
    mutation: {
      mode: 'reversible',
      coverage: 'XP increment and exact decrement',
      auditResources: ['profiles'],
    },
  },
  {
    id: 'people',
    path: 'people',
    title: 'People',
    readPath: '/api/admin/people?limit=1',
    mutation: {
      mode: 'read_only',
      coverage: 'cross-product directory page and one account presence detail',
      reason: 'The People directory is a read-only view over accounts; it has no write API.',
      auditResources: [],
    },
  },
  {
    id: 'billing',
    path: 'billing',
    title: 'Revenue',
    readPath: '/api/admin/metrics',
    mutation: {
      mode: 'reversible',
      coverage: 'local credit increment and exact decrement',
      auditResources: ['user_credits'],
    },
  },
  {
    id: 'billing-catalog',
    path: 'billing-catalog',
    title: 'Billing Catalog',
    readPath: '/api/admin/billing/catalog',
    mutation: {
      mode: 'reversible',
      coverage: 'grant-rule create, read, and delete',
      auditResources: ['billing_grant_rule'],
    },
  },
  {
    id: 'database',
    path: 'data',
    title: 'Database',
    readPath: '/api/admin/resources',
    mutation: {
      mode: 'reversible',
      coverage: 'generic-safe tag create, read, update, and delete',
      auditResources: ['tags'],
    },
  },
  {
    id: 'config',
    path: 'config',
    title: 'Site Config',
    readPath: '/api/admin/config/site',
    mutation: {
      mode: 'reversible',
      coverage: 'maintenance-copy update and exact restore',
      auditResources: ['site_config'],
    },
  },
  {
    id: 'flags',
    path: 'flags',
    title: 'Feature Flags',
    readPath: '/api/admin/feature-flags',
    mutation: {
      mode: 'reversible',
      coverage: 'same-value override create and reset to default',
      auditResources: ['feature_flags'],
    },
  },
  {
    id: 'templates',
    path: 'templates',
    title: 'Templates',
    readPath: '/api/admin/templates',
    mutation: {
      mode: 'read_only',
      coverage: 'compiled mail registry and server-rendered preview',
      reason:
        'Templates are compiled into the Go mailer; the admin API exposes GET and preview only.',
      auditResources: [],
    },
  },
  {
    id: 'companies',
    path: 'companies',
    title: 'Company Plans',
    readPath: '/api/admin/enterprise/companies',
    mutation: {
      mode: 'read_only',
      coverage: 'company list and seat prices',
      reason:
        'Saving a seat price creates a Stripe price and adding a company emails its owner, so the audit only reads.',
      auditResources: [],
    },
  },
  {
    id: 'comps',
    path: 'comps',
    title: 'Free Access',
    readPath: '/api/admin/comps',
    mutation: {
      mode: 'reversible',
      coverage: 'existing Free-account comp grant and revoke lifecycle',
      auditResources: ['profiles', 'comp_invitations'],
    },
  },
  {
    id: 'access',
    path: 'access',
    title: 'Admin Access',
    readPath: '/api/admin/access',
    mutation: {
      mode: 'reversible',
      coverage: 'fixed-domain refusal and idempotent owner access write',
      auditResources: ['profiles'],
    },
  },
  {
    id: 'audit',
    path: 'audit',
    title: 'Audit log',
    readPath: '/api/admin/audit?_start=0&_end=1',
    mutation: {
      mode: 'read_only',
      coverage: 'filtered audit list, facets, and entry detail',
      reason: 'Audit log browsing has no mutation control.',
      auditResources: [],
    },
  },
  {
    id: 'system',
    path: 'system',
    title: 'System',
    readPath: '/api/admin/system/jobs',
    mutation: {
      mode: 'read_only',
      coverage: 'jobs, mail, webhooks, alerts, and AI spend reads',
      reason: 'The system overview exposes operational reads only.',
      auditResources: [],
    },
  },
  {
    id: 'extensions',
    path: 'extensions',
    title: 'Modules',
    selector: '[data-admin-workbench="extensions"]',
    readPath: '/api/admin/modules',
    mutation: {
      mode: 'read_only',
      coverage:
        'installed /api/ext modules, ERP domain modules, health, GDPR tables, and ext_* flag state',
      reason:
        'Toggling an ext_* flag changes what every learner sees, so the audit only reads; pack-contributed ext-* consoles are covered through this inventory.',
      auditResources: [],
    },
  },
  {
    id: 'erp-platform',
    path: 'erp',
    title: 'ERP Platform Ops',
    readPath: '/api/erp/admin/overview',
    mutation: {
      mode: 'read_only',
      coverage: 'embedded ERP runtime health, tenant overview, and platform control-plane reads',
      reason:
        'Tenant provisioning and plugin toggles mutate multi-tenant ERP workspaces, so the audit only reads.',
      auditResources: [],
    },
  },
  {
    id: 'community',
    path: 'community',
    title: 'Community',
    readPath: '/api/admin/community/overview',
    mutation: {
      mode: 'read_only',
      coverage: 'comment and reaction overview reads',
      reason: 'Moderation hides or deletes real learner comments, so the audit only reads.',
      auditResources: [],
    },
  },
  {
    id: 'analytics',
    path: 'analytics',
    title: 'Product Analytics',
    readPath: '/api/admin/engagement',
    mutation: {
      mode: 'read_only',
      coverage: 'engagement report read',
      reason: 'Its writes send product-update email or reschedule the feedback digest.',
      auditResources: [],
    },
  },
  {
    id: 'growth',
    path: 'growth',
    title: 'Growth',
    readPath: '/api/admin/growth/promo-codes/overview?days=7',
    mutation: {
      mode: 'read_only',
      coverage: 'promo and referral overviews, code and claim lists, and program settings',
      reason: 'Growth writes change paid trial or referral rewards and have no harmless probe.',
      auditResources: [],
    },
  },
  {
    id: 'ml',
    path: 'ml',
    title: 'ML Lab',
    readPath: '/api/learning/ml/staff/models',
    mutation: {
      mode: 'read_only',
      coverage: 'staff model catalog read',
      reason:
        'Predictions may contain private account scores, so the audit only reads model metadata.',
      auditResources: [],
    },
  },
  {
    id: 'docs',
    path: 'docs',
    title: 'Docs',
    readPath: null,
    mutation: {
      mode: 'read_only',
      coverage: 'owner handbook chapters, search, deep links, and source references',
      reason: 'The handbook is compiled from source-controlled content and has no write API.',
      auditResources: [],
    },
  },
  {
    id: 'youtube',
    path: 'articles',
    title: 'Articles admin',
    readPath: '/api/admin/youtube/summary',
    mutation: {
      mode: 'read_only',
      coverage:
        'Articles admin workspace, private studio summary and HTML, and denied learner access',
      reason:
        'The API serves private studio files through GET routes; article publishing has no harmless write probe.',
      auditResources: [],
    },
  },
]);

const SUPPORTED_RUNNER_LANGUAGES = new Set(['go', 'python', 'java', 'typescript', 'javascript']);

function requiredText(env, names) {
  for (const name of names) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  throw new Error(`missing ${names[0]}`);
}

function baseUrl(raw, name) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${name} must be an absolute http(s) URL`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`${name} must use http or https`);
  }
  parsed.hash = '';
  parsed.search = '';
  parsed.pathname = `${parsed.pathname.replace(/\/+$/, '')}/`;
  return parsed;
}

function websocketUrl(raw) {
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('LEARN_WORKFLOW_HOCUSPOCUS_URL must be an absolute ws(s) URL');
  }
  if (!['ws:', 'wss:'].includes(parsed.protocol)) {
    throw new Error('LEARN_WORKFLOW_HOCUSPOCUS_URL must use ws or wss');
  }
  return parsed;
}

function credential(env, primary, aliases = [], rawAliases = []) {
  const names = [primary, ...aliases, ...rawAliases];
  const selectedName = names.find((name) => env[name]?.trim());
  const raw = requiredText(env, names);
  const parsed = rawAliases.includes(selectedName)
    ? { name: 'linear_pad_session', value: raw }
    : parseSmokeCredential(raw, primary);
  if (!parsed || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(parsed.name)) {
    throw new Error(`${primary} has an invalid cookie name`);
  }
  if (!parsed.value || parsed.value.length < 8 || /[\r\n;]/.test(parsed.value)) {
    throw new Error(`${primary} has an invalid cookie value`);
  }
  return parsed;
}

export function parseWorkflowConfig(env, nodeVersion = process.versions.node) {
  if (nodeVersion !== REQUIRED_NODE_VERSION) {
    throw new Error(`Node ${REQUIRED_NODE_VERSION} is required; found ${nodeVersion}`);
  }
  if (env.LEARN_WORKFLOW_DISPOSABLE?.trim() !== 'true') {
    throw new Error('LEARN_WORKFLOW_DISPOSABLE=true is required for mutation checks');
  }

  const appUrl = baseUrl(
    env.LEARN_WORKFLOW_BASE_URL?.trim() || env.LINEAR_LEARN_URL?.trim() || 'http://127.0.0.1:4321/',
    'LEARN_WORKFLOW_BASE_URL',
  );
  const apiUrl = baseUrl(
    env.LEARN_WORKFLOW_API_URL?.trim() ||
      env.LINEAR_LEARN_API_URL?.trim() ||
      'http://127.0.0.1:8070/',
    'LEARN_WORKFLOW_API_URL',
  );
  const assetUrl = baseUrl(
    env.LEARN_WORKFLOW_ASSET_URL?.trim() || 'http://127.0.0.1:4390/',
    'LEARN_WORKFLOW_ASSET_URL',
  );
  const hocuspocusUrl = websocketUrl(
    env.LEARN_WORKFLOW_HOCUSPOCUS_URL?.trim() ||
      env.VITE_HOCUSPOCUS_URL?.trim() ||
      'ws://127.0.0.1:1234',
  );

  const credentials = {
    free: credential(
      env,
      'LEARN_WORKFLOW_FREE_CREDENTIAL',
      ['LINEAR_LEARN_FREE_SMOKE_CREDENTIAL'],
      ['LEARN_WORKFLOW_FREE_SESSION_COOKIE'],
    ),
    pro: credential(
      env,
      'LEARN_WORKFLOW_PRO_CREDENTIAL',
      ['LINEAR_LEARN_PRO_SMOKE_CREDENTIAL'],
      ['LEARN_WORKFLOW_PRO_SESSION_COOKIE'],
    ),
    admin: credential(
      env,
      'LEARN_WORKFLOW_ADMIN_CREDENTIAL',
      ['LINEAR_LEARN_ADMIN_SMOKE_CREDENTIAL'],
      ['LEARN_WORKFLOW_ADMIN_SESSION_COOKIE'],
    ),
  };
  const distinct = new Set(
    Object.values(credentials).map(({ name, value }) => `${name}\0${value}`),
  );
  if (distinct.size !== 3) throw new Error('Free, Pro, and admin credentials must be distinct');

  const timeoutRaw = env.LEARN_WORKFLOW_TIMEOUT_MS?.trim() || '30000';
  const timeoutMs = Number(timeoutRaw);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 5_000 || timeoutMs > 120_000) {
    throw new Error('LEARN_WORKFLOW_TIMEOUT_MS must be an integer from 5000 to 120000');
  }

  return { appUrl, apiUrl, assetUrl, hocuspocusUrl, credentials, timeoutMs };
}

export function redactSecrets(value, secrets) {
  let output = String(value);
  for (const secret of secrets) {
    if (secret) output = output.split(secret).join('[redacted]');
  }
  return output;
}

export function isExpectedBrowserCancellation(url, canceled, errorText, allowedOrigins) {
  let origin;
  try {
    origin = new URL(url).origin;
  } catch {
    return false;
  }
  const origins = allowedOrigins instanceof Set ? allowedOrigins : new Set(allowedOrigins);
  return (
    origins.has(origin) && (canceled === true || String(errorText ?? '') === 'net::ERR_ABORTED')
  );
}

export const TAKE_BROWSER_ERRORS_EXPRESSION = `(() => {
  const errors = Array.isArray(globalThis.__learnWorkflowErrors)
    ? globalThis.__learnWorkflowErrors.splice(0)
    : [];
  return errors;
})()`;

export function buildLocalImageWarmupExpression(paths) {
  if (!Array.isArray(paths) || paths.length === 0 || paths.some((path) => !path.startsWith('/'))) {
    throw new Error('local image warmup paths must be non-empty absolute paths');
  }
  return `(() => {
    const paths = ${JSON.stringify(paths)};
    const images = globalThis.__learnAuditLocalImages ??= paths.map((path) => {
      const image = new Image();
      image.src = path;
      return image;
    });
    const expected = new Set(paths);
    const localImages = images.filter((image) => {
      const pathname = new URL(image.currentSrc || image.src).pathname;
      return expected.has(pathname);
    });
    const loaded = localImages.filter((image) => image.complete && image.naturalWidth > 0);
    return {
      ready: localImages.length === paths.length && loaded.length === paths.length,
      detail: 'found=' + localImages.length + ', loaded=' + loaded.length,
    };
  })()`;
}

export function normalizeRunnerLanguage(raw, file = '', source = '') {
  const value = String(raw ?? '')
    .trim()
    .toLowerCase();
  const aliases = {
    golang: 'go',
    py: 'python',
    python3: 'python',
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
  };
  const normalized = aliases[value] ?? value;
  if (SUPPORTED_RUNNER_LANGUAGES.has(normalized)) return normalized;
  const extension = String(file).toLowerCase().split('.').pop();
  if (extension === 'go') return 'go';
  if (extension === 'py') return 'python';
  if (extension === 'java') return 'java';
  if (extension === 'ts' || extension === 'tsx') return 'typescript';
  if (extension === 'js' || extension === 'jsx') return 'javascript';
  if (/^\s*package\s+\w+/m.test(source)) return 'go';
  if (/^\s*(?:async\s+)?def\s+\w+/m.test(source)) return 'python';
  if (/\b(?:public\s+)?class\s+\w+/.test(source)) return 'java';
  return '';
}

export function selectRunnableCase(itemId, plugin, generatedEntry) {
  if (!plugin) throw new Error(`${itemId}: animation plugin did not load`);
  const runnerCase = generatedEntry?.runnerCases?.[0];
  if (!runnerCase) throw new Error(`${itemId}: no generated runner case`);
  const input = plugin.inputs?.find((candidate) => candidate.id === runnerCase.inputId);
  if (!input) throw new Error(`${itemId}: runner input ${runnerCase.inputId} is missing`);

  const sources = [plugin.code, ...(plugin.extraCode ?? [])]
    .filter((source) => source && source.role !== 'support')
    .map((source, index) => ({
      source,
      index,
      language: normalizeRunnerLanguage(source.lang, source.file, source.text),
    }))
    .filter((candidate) => candidate.language);
  sources.sort((a, b) => {
    const aPrimary = a.source.role === 'primary' || a.index === 0 ? 0 : 1;
    const bPrimary = b.source.role === 'primary' || b.index === 0 ? 0 : 1;
    return aPrimary - bPrimary || a.index - b.index;
  });
  const selected = sources[0];
  if (!selected) throw new Error(`${itemId}: no supported Go/Python/Java/TypeScript source`);
  return {
    language: selected.language,
    source: selected.source.text,
    input: input.value,
    runnerCase,
  };
}

export function listField(body, field) {
  const rows = body?.[field];
  return Array.isArray(rows) ? rows : [];
}

export async function findProWorkflowDraft(apiRequest, { itemId, language }) {
  const query = new URLSearchParams({ paged: '1' });
  do {
    const { body } = await apiRequest('pro', `/api/drafts?${query}`);
    if (!Array.isArray(body?.drafts) || typeof body.nextCursor !== 'string') {
      throw new Error('Pro workflow draft listing returned an invalid page');
    }
    const draft = body.drafts.find((row) => row.itemId === itemId && row.language === language);
    if (draft) return draft;
    if (body.nextCursor === query.get('cursor')) {
      throw new Error('Pro workflow draft listing repeated its cursor');
    }
    query.set('cursor', body.nextCursor);
  } while (query.get('cursor'));
  return null;
}

export function matchesWorkflowDraft(actual, draft) {
  return (
    actual?.code === draft.code && Date.parse(actual.updatedAt) === Date.parse(draft.updatedAt)
  );
}

export async function deleteProWorkflowDraft(apiRequest, draft) {
  const current = await findProWorkflowDraft(apiRequest, draft);
  if (!current) return;
  if (!matchesWorkflowDraft(current, draft)) {
    throw new Error('Pro workflow draft changed after it was seeded');
  }
  const query = new URLSearchParams({ language: draft.language, at: draft.updatedAt });
  await apiRequest('pro', `/api/drafts/${encodeURIComponent(draft.itemId)}?${query}`, {
    method: 'DELETE',
  });
  if (await findProWorkflowDraft(apiRequest, draft)) {
    throw new Error('deleted Pro workflow draft is still present');
  }
}

export function buildDueReviewFixture(problemId, stored, now) {
  const previousReps = stored?.reps ?? 0;
  if (!Number.isSafeInteger(previousReps) || previousReps < 0) {
    throw new Error('stored review has invalid repetition count');
  }
  const reps = previousReps + 1;
  return {
    problemId,
    due: now,
    intervalDays: 1,
    reps,
    fsrs: { ...stored?.fsrs, due: now, reps },
    updatedAt: now,
  };
}

export const WORKFLOW_READ_ITEM_ID = 'arrays-fixed-window';

export function catalogTitleMap(courses) {
  const titles = new Map();
  if (!Array.isArray(courses)) return titles;
  for (const course of courses) {
    for (const topic of course?.topics ?? []) {
      for (const item of topic?.items ?? []) {
        if (typeof item?.id === 'string' && typeof item?.title === 'string') {
          titles.set(item.id, item.title);
        }
      }
    }
  }
  return titles;
}

export function hasCleanupOwnedLearnerState(initial) {
  return (
    listField(initial?.notes?.body, 'notes').some(
      (row) => row.itemId === 'binary-search' && row.kind === 'note',
    ) ||
    listField(initial?.reads?.body, 'reads').some((row) => row.itemId === WORKFLOW_READ_ITEM_ID)
  );
}

export function isDeniedStatus(status) {
  return status === 401 || status === 403;
}

const DETERMINISTIC_RECOMMENDATION_POLICIES = new Set(['deterministic-v1', 'signal-rank-v1']);

export function hasDeterministicRecommendations(body) {
  const recommendations = body?.recommendations;
  return (
    body?.contractVersion === 1 &&
    DETERMINISTIC_RECOMMENDATION_POLICIES.has(body?.policyVersion) &&
    Array.isArray(recommendations) &&
    recommendations.length > 0 &&
    recommendations.every(
      (row) =>
        row?.policyVersion === body.policyVersion &&
        typeof row?.itemId === 'string' &&
        row.itemId.length > 0,
    )
  );
}

export function hasRetiredEchoes(body) {
  return (
    body?.contractVersion === 1 &&
    body?.source === 'ml-unavailable' &&
    body?.policyVersion === 'echoes-unavailable' &&
    Array.isArray(body?.hits) &&
    body.hits.length === 0 &&
    Array.isArray(body?.clusters) &&
    body.clusters.length === 0
  );
}

export function hasGroundedSimilarItems(body, targetItemId, catalogTitles) {
  const items = body?.items;
  if (!Array.isArray(items) || items.length === 0) return false;
  const titles = catalogTitles instanceof Map ? catalogTitles : new Map(catalogTitles);
  return items.every(
    (row) =>
      typeof row?.itemId === 'string' &&
      row.itemId !== targetItemId &&
      titles.get(row.itemId) === row.title &&
      Number.isFinite(row.score),
  );
}
