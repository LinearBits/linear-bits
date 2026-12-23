import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Pins every path literal in learningApi against the Go `HandleFunc` lines (`mux`, and the
 * `free` and `saved` entitlement groups).
 *
 * The failure this exists to stop has already shipped three times: a client and a
 * server built in parallel agreed on a feature and disagreed on its URL, so the
 * request 404'd, the result fell back to local state, and the feature *looked*
 * like it worked. `src/platform/api/progression.test.ts` pins the four progression
 * routes behaviourally for exactly that reason — but that left ~50 endpoints,
 * including all of progress/reviews/notes/drafts, entirely unguarded.
 *
 * This is a source-level pin rather than a behavioural one so a single test
 * covers every route without standing up 30 fetch mocks, and so it fails on an
 * *unlisted* path too — a new endpoint added to the client with no server
 * counterpart is the same bug as a renamed one.
 *
 * EXPECTED is transcribed from the Go route files in GO_ROUTE_FILES below.
 * If a test here fails, check the Go registration first — fix the client to
 * match the server, not the expectation to match the client.
 */
const LEARNING_API = join(import.meta.dirname, 'learningApi.ts');

/**
 * Modules other than learningApi that call the Go service by path literal.
 *
 * The memory-room surfaces sit outside learningApi — two public mirrors fetched
 * once at boot from the shell, and the admin console's own client — but they
 * are exactly as capable of drifting from the server, so they are pinned here
 * rather than left unguarded. Paths are resolved relative to this file.
 */
const EXTRA_CLIENTS = [
  './learningEngagementApi.ts',
  './learningPersonalizationApi.ts',
  '../../shell/config/loadMemoryRoomOverrides.ts',
  '../../shell/config/loadMemoryRoomAnnotations.ts',
  '../../surfaces/platform/admin/modules/content/memory/memoryRoomsApi.ts',
  // Memory-room study sync (room notes, recall log, drill scores).
  './memoryRoomStudyApi.ts',
  // Reactions + comments: its own client module beside this one, its own Go
  // package, and the same way to drift.
  './orbitApi.ts',
  // The rest of Learn's clients. Some name their route through a constant, a
  // path function or an injected transport; the extractor follows those.
  './learningActivityApi.ts',
  './learningMistakeApi.ts',
  './learningRemindersApi.ts',
  './progression.ts',
  './submissions.ts',
  './mlApi.ts',
  './runQuotaApi.ts',
  './contentApi.ts',
  './learningAi.ts',
  './queries/courseEvidenceQueries.ts',
  './trustedRunApi.ts',
].map((relative) => join(import.meta.dirname, relative));

const PAD_BACKEND = resolve(import.meta.dirname, '../../../../backend');
const GO_ROUTE_FILES = [
  'internal/domains/learning/learning/api.go',
  'internal/domains/learning/learning/memory_cards_api.go',
  'internal/domains/learning/learning/memory_rooms_api.go',
  'internal/domains/learning/learning/memory_room_admin_api.go',
  'internal/domains/learning/learning/memory_room_annotations_api.go',
  'internal/domains/learning/learning/memory_room_study_api.go',
  'internal/domains/learning/learning/scenes_api.go',
  'internal/domains/learning/learning/premium_operations_api.go',
  'internal/domains/learning/learning/recall_dojo_api.go',
  'internal/domains/learning/learning/run_attestation_v2.go',
  'internal/domains/learning/learning/synced_records_api.go',
  'internal/domains/learning/learning/trust.go',
  'internal/domains/learning/learning/activity_days.go',
  'internal/domains/learning/learning/daily_api.go',
  'internal/domains/learning/learning/rewards_api.go',
  'internal/domains/learning/learning/run_token_api.go',
  'internal/domains/learning/learning/run_token_helpers.go',
  'internal/domains/learning/learning/submissions_api.go',
  'internal/domains/learning/reminders/reviewdigest_api.go',
  'internal/domains/learning/content/api.go',
  'internal/domains/learning/content/problem_quiz_answer.go',
  'internal/domains/learning/techskills/api.go',
  'internal/domains/learning/certifications/api.go',
  'internal/domains/collab/collab/api.go',
  'internal/domains/learning/orbit/api.go',
].map((relative) => join(PAD_BACKEND, relative));
const HAS_SIBLING_BACKEND = existsSync(PAD_BACKEND);

/** Registered on the Go mux. Sorted, so a diff reads cleanly. */
const EXPECTED_PATHS = [
  '/api/activity',
  // From memoryRoomsApi.ts. The template-literal calls all collapse to the
  // `/api/admin/memory-rooms` prefix (see requestedPaths); the annotations
  // listing is its own literal.
  '/api/admin/memory-rooms',
  '/api/admin/memory-rooms/annotations',
  '/api/assessments',
  '/api/bookmarks',
  '/api/certifications/rules',
  '/api/collab/token',
  '/api/content-reactions',
  '/api/content/browse',
  '/api/content/catalog',
  '/api/content/checkpoints',
  '/api/content/items',
  '/api/content/pattern-quests',
  '/api/content/patterns',
  '/api/content/problems',
  '/api/content/public-previews',
  '/api/drafts',
  '/api/enrollments',
  // GET /api/learn/scenes and /api/learn/scenes/{topicId}, from scenes_api.go.
  // The book is public; the `scenes` release flag is the kill switch.
  '/api/learn/scenes',
  '/api/learning-reminders/preferences',
  '/api/learning/activity/ping',
  '/api/learning/ai',
  '/api/learning/ai/history',
  '/api/learning/calibration',
  '/api/learning/daily',
  '/api/learning/daily/complete',
  '/api/learning/fsrs-params',
  '/api/learning/grade-checkpoint',
  '/api/learning/guest-import',
  '/api/learning/mastery',
  '/api/learning/memory-language-progress',
  '/api/learning/memory-room-study',
  '/api/learning/misconceptions',
  '/api/learning/mistake-journal',
  // mlApi.ts posts to /api/learning/ml/{insights|tools}/{module}.
  '/api/learning/ml',
  // POST /api/learning/premium-operations/{operation}/authorize — the
  // server-side re-check for printable packs and timed assessments, whose
  // payloads are built entirely in the browser (premium_operations_api.go).
  '/api/learning/premium-operations',
  '/api/learning/prereq-audit',
  '/api/learning/recall-dojo',
  '/api/learning/recommendations',
  '/api/learning/rewards',
  '/api/learning/rewards/recompute',
  '/api/learning/run-challenges',
  '/api/learning/run-challenges/release',
  '/api/learning/run-history',
  '/api/learning/run-quota',
  '/api/learning/scratch-pads',
  '/api/learning/similar',
  '/api/learning/streak',
  '/api/learning/streak-freezes',
  '/api/learning/submissions',
  '/api/learning/typealong-records',
  '/api/learning/verify-run-v2',
  // The two public, proxy-cached mirrors fetched once at app boot from
  // SiteConfigProvider — display metadata and operator dot placements.
  '/api/memory-room-annotations',
  '/api/memory-room-choices',
  '/api/memory-room-overrides',
  '/api/memory-scene-preferences',
  '/api/notes',
  // From orbitApi.ts: the per-entity routes collapse to the `/api/orbit`
  // prefix (entityType/entityId are wildcards), and the comment edit/delete
  // routes to `/api/orbit/comments`. The learner's own comments are a literal.
  '/api/orbit',
  '/api/orbit/comments',
  '/api/orbit/comments/mine',
  '/api/problem-memory-cards',
  '/api/problem-tags',
  '/api/progress',
  '/api/progress/attempts',
  '/api/progress/mistakes',
  '/api/reads',
  '/api/reviews',
  '/api/reviews/due',
  '/api/reviews/grade',
  '/api/tech-skills',
  '/api/typealong-progress',
];

/** The source with comments blanked out; strings and templates are kept. */
function withoutComments(source: string): string {
  let out = '';
  let quote: "'" | '"' | '`' | null = null;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]!;
    const next = source[index + 1];
    if (quote) {
      out += char;
      if (char === '\\') {
        out += next ?? '';
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '/' && next === '/') {
      const end = source.indexOf('\n', index);
      index = end < 0 ? source.length : end - 1;
      continue;
    }
    if (char === '/' && next === '*') {
      const end = source.indexOf('*/', index + 2);
      index = end < 0 ? source.length : end + 1;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') quote = char;
    out += char;
  }
  return out;
}

/** Preserve the full route while giving every dynamic segment one stable name. */
function normalizeRouteShape(raw: string): string {
  const [withoutQuery] = raw.trim().split('?');
  let shape = (withoutQuery ?? '')
    .replace(/\$\{[^}]+\}/g, '{param}')
    .replace(/\/$/, '')
    .replace(/\/\{[^/}]+\}/g, '/{param}');
  // An interpolation glued to the end of a segment is a query string built
  // elsewhere (`${qs}`), not part of the route.
  while (/[^/]\{param\}$/.test(shape)) shape = shape.slice(0, -'{param}'.length);
  return shape;
}

/** The route a shape names up to its first dynamic segment — the registered prefix. */
function pathOf(shape: string): string {
  return shape.replace(/\/\{param\}.*$/, '');
}

const API_LITERAL = /'(\/api\/[^'\n]*)'|"(\/api\/[^"\n]*)"|`(\/api\/(?:\\.|[^`\\])*)`/g;

/** Every `/api/` string or template literal in `text`. */
function apiLiterals(text: string): string[] {
  return [...text.matchAll(API_LITERAL)].map((match) => match[1] ?? match[2] ?? match[3] ?? '');
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The routes a call's first argument names: a literal, a constant, a local
 * (`const path = id ? a : b`) or a zero-argument path function.
 */
function routeArguments(source: string, args: string): string[] {
  const first = args.trimStart();
  if (/^['"`]/.test(first)) {
    const literal = first.match(new RegExp(`^(?:${API_LITERAL.source})`));
    return literal ? [literal[1] ?? literal[2] ?? literal[3] ?? ''] : [];
  }
  const name = first.match(/^([A-Za-z_$][\w$]*)\s*(\(\s*\))?/);
  if (!name?.[1]) return [];
  const id = escapeRegExp(name[1]);
  const definition = name[2]
    ? source.match(new RegExp(`function\\s+${id}\\s*\\([^)]*\\)[^{]*\\{([\\s\\S]*?)\\n\\s*\\}`))
    : source.match(new RegExp(`\\b(?:const|let)\\s+${id}\\b[^=]*=\\s*([\\s\\S]*?);`));
  return definition?.[1] ? apiLiterals(definition[1]) : [];
}

/** Local helpers that pass one of their arguments to a platform GET as its route. */
const ROUTE_FORWARDERS: Readonly<Record<string, number>> = { loadProblemResult: 1 };

/** A call's top-level arguments (commas inside strings and brackets do not split). */
function topLevelArguments(args: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let from = 0;
  for (let index = 0; index < args.length; index += 1) {
    const char = args[index]!;
    if (quote) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') quote = char;
    else if ('([{'.includes(char)) depth += 1;
    else if (')]}'.includes(char)) depth -= 1;
    else if (char === ',' && depth === 0) {
      parts.push(args.slice(from, index));
      from = index + 1;
    }
  }
  parts.push(args.slice(from));
  return parts;
}

const REQUEST_CALL =
  /\b(?:platform(?:FetchResult|FetchStatus|Fetch|SyncRequest|AuthRequest)|progressionRequest|progressionFetch|transport\.(get|post|put|patch|delete))\s*(?:<[^>]*>)?\s*\(/g;

/** HTTP method + normalized route shape for every client call that names a route. */
function requestedOperations(rawSource: string): Set<string> {
  const source = withoutComments(rawSource);
  const operations = new Set<string>();
  for (const match of source.matchAll(REQUEST_CALL)) {
    const args = callArguments(source, (match.index ?? 0) + match[0].length);
    const method =
      args.match(/\bmethod:\s*['"]([A-Z]+)['"]/)?.[1] ?? match[1]?.toUpperCase() ?? 'GET';
    for (const route of routeArguments(source, args)) {
      operations.add(`${method} ${normalizeRouteShape(route)}`);
    }
  }
  for (const [name, position] of Object.entries(ROUTE_FORWARDERS)) {
    for (const match of source.matchAll(new RegExp(`\\b${name}\\s*\\(`, 'g'))) {
      const args = callArguments(source, (match.index ?? 0) + match[0].length);
      const route = topLevelArguments(args)[position];
      for (const raw of route ? routeArguments(source, route) : []) {
        operations.add(`GET ${normalizeRouteShape(raw)}`);
      }
    }
  }
  // The paginated pull helpers receive the route as `args.path` and always GET.
  for (const match of source.matchAll(/\bpath:\s*'([^']+)'/g)) {
    const raw = (match[1] ?? '').trim();
    if (raw.startsWith('/api/')) operations.add(`GET ${normalizeRouteShape(raw)}`);
  }
  return operations;
}

/** Route prefixes the client calls, collapsed at the first dynamic segment. */
function requestedPaths(operations: Iterable<string>): Set<string> {
  return new Set([...operations].map((operation) => pathOf(operation.split(' ')[1] ?? '')));
}

/** `/api/` literals the extractor never tied to a call: a route nothing pins. */
function unpinnedLiterals(rawSource: string, operations: ReadonlySet<string>): string[] {
  const shapes = new Set([...operations].map((operation) => operation.split(' ')[1]));
  return apiLiterals(withoutComments(rawSource))
    .map(normalizeRouteShape)
    .filter((shape) => !shapes.has(shape));
}

const GO_HANDLE = /\.HandleFunc\(\s*"(?:([A-Z]+)\s+)?([^"]+)"/g;

/** Collapse Go 1.22 method patterns and path wildcards to the client prefix. */
function registeredGoPaths(source: string): Set<string> {
  const registered = new Set<string>();
  for (const match of source.matchAll(GO_HANDLE)) {
    const raw = (match[2] ?? '').trim().replace(/\/$/, '');
    if (!raw.startsWith('/api/')) continue;
    registered.add(raw.replace(/\/\{[^/}]+\}.*$/, ''));
  }
  return registered;
}

function registeredGoOperations(source: string): Set<string> {
  const registered = new Set<string>();
  for (const match of source.matchAll(GO_HANDLE)) {
    if (match[1]) registered.add(`${match[1]} ${normalizeRouteShape(match[2] ?? '')}`);
  }
  return registered;
}

/** A client wildcard may stand for a fixed Go segment (`/ml/${kind}` → `/ml/insights`). */
function operationRegistered(operation: string, registered: ReadonlySet<string>): boolean {
  if (registered.has(operation)) return true;
  const [method, shape = ''] = operation.split(' ');
  const segments = shape.split('/');
  return [...registered].some((candidate) => {
    const [goMethod, goShape = ''] = candidate.split(' ');
    const goSegments = goShape.split('/');
    return (
      goMethod === method &&
      goSegments.length === segments.length &&
      goSegments.every(
        (segment, index) =>
          segment === segments[index] || segment === '{param}' || segments[index] === '{param}',
      )
    );
  });
}

function callArguments(source: string, start: number): string {
  let depth = 1;
  let quote: "'" | '"' | '`' | null = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index]!;
    const next = source[index + 1];
    if (lineComment) {
      if (char === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === '*' && next === '/') {
        blockComment = false;
        index += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === '\\') {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '/' && next === '/') {
      lineComment = true;
      index += 1;
      continue;
    }
    if (char === '/' && next === '*') {
      blockComment = true;
      index += 1;
      continue;
    }
    if (char === "'" || char === '"' || char === '`') {
      quote = char;
      continue;
    }
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (depth === 0) return source.slice(start, index);
  }
  return source.slice(start);
}

describe('Learn client route contract with the Go learning domains', () => {
  const clients = [LEARNING_API, ...EXTRA_CLIENTS].map((file) => ({
    file,
    source: readFileSync(file, 'utf8'),
  }));
  const operationsByFile = clients.map(({ file, source }) => ({
    file,
    source,
    operations: requestedOperations(source),
  }));
  const requested = new Set(operationsByFile.flatMap(({ operations }) => [...operations]));
  const paths = [...requestedPaths(requested)].sort();

  it('finds the path literals', () => {
    expect(paths.length).toBeGreaterThan(20);
  });

  it('preserves suffixes after every dynamic route segment', () => {
    expect(
      normalizeRouteShape(
        '/api/admin/memory-rooms/${encodeURIComponent(slug)}/annotations/${annotationId}',
      ),
    ).toBe('/api/admin/memory-rooms/{param}/annotations/{param}');
    expect(normalizeRouteShape('/api/admin/memory-rooms/{slug}/annotations/{annotationId}')).toBe(
      '/api/admin/memory-rooms/{param}/annotations/{param}',
    );
    expect(normalizeRouteShape('/api/learning/mistake-journal${qs}')).toBe(
      '/api/learning/mistake-journal',
    );
  });

  it('follows routes named through a constant, a local or a path function', () => {
    const source = `
      const PREFS = '/api/prefs';
      function feedPath(): string {
        return \`/api/feed?tz=\${zone}\`;
      }
      export const a = () => platformFetchResult(PREFS, { method: 'PUT' });
      export const b = () => platformFetchResult(feedPath(), { method: 'POST' });
      export const c = (id?: string) => {
        const path = id ? \`/api/items/\${id}\` : '/api/items';
        return platformFetchResult(path, { method: 'DELETE' });
      };
      export const d = () => transport.post('/api/submissions', {});
    `;
    expect([...requestedOperations(source)].sort()).toEqual([
      'DELETE /api/items',
      'DELETE /api/items/{param}',
      'POST /api/feed',
      'POST /api/submissions',
      'PUT /api/prefs',
    ]);
  });

  it('reads the method of routes the clients name indirectly', () => {
    for (const operation of [
      'PUT /api/learning-reminders/preferences',
      'GET /api/learning/daily',
      'POST /api/learning/daily/complete',
      'POST /api/learning/rewards/recompute',
      'POST /api/learning/streak-freezes',
      'POST /api/learning/submissions',
      'GET /api/learning/submissions/{param}',
      'POST /api/learning/ml/{param}/{param}',
      'GET /api/content/catalog',
      'GET /api/content/problems/{param}/doodles',
      'DELETE /api/learning/ai/history/{param}',
    ]) {
      expect(requested, operation).toContain(operation);
    }
  });

  it('ties every /api/ literal in a client to a call it can check', () => {
    const unpinned = operationsByFile.flatMap(({ file, source, operations }) =>
      unpinnedLiterals(source, operations).map((shape) => `${file.split('/').pop()}: ${shape}`),
    );
    expect(
      unpinned,
      'the extractor could not follow these routes to a request, so nothing here pins them',
    ).toEqual([]);
  });

  it('pins the course evidence and solution-view reads', () => {
    expect(requested).toContain('GET /api/enrollments/{param}/evidence');
    expect(requested).toContain('GET /api/content/problems/{param}/solutions');
  });

  it('pins the trusted-run chain, its refund release included', () => {
    expect(requested).toContain('POST /api/learning/run-challenges');
    expect(requested).toContain('POST /api/learning/run-challenges/release');
    expect(requested).toContain('POST /api/learning/verify-run-v2');
  });

  it('calls no path the Go service does not register', () => {
    const unexpected = paths.filter((path) => !EXPECTED_PATHS.includes(path));
    expect(
      unexpected,
      'these client paths have no matching Go mux.HandleFunc — a request to one 404s and ' +
        'degrades to local state, which is indistinguishable from being offline',
    ).toEqual([]);
  });

  it('keeps the expectation honest — every listed route is still called', () => {
    // A stale entry is how a list like this rots into decoration.
    const unused = EXPECTED_PATHS.filter((path) => !paths.includes(path));
    expect(unused, 'listed but no longer called — drop it from EXPECTED_PATHS').toEqual([]);
  });

  it.skipIf(!HAS_SIBLING_BACKEND)(
    'matches the sibling Go mux registrations when the backend checkout is present',
    () => {
      const goSource = GO_ROUTE_FILES.map((file) => readFileSync(file, 'utf8')).join('\n');
      const registered = registeredGoPaths(goSource);
      const missing = paths.filter(
        (path) =>
          !registered.has(path) && ![...registered].some((goPath) => goPath.startsWith(`${path}/`)),
      );
      expect(
        missing,
        'these client paths are absent from the sibling Go mux registrations',
      ).toEqual([]);
    },
  );

  it.skipIf(!HAS_SIBLING_BACKEND)(
    'matches client HTTP methods to the sibling Go mux patterns',
    () => {
      const goSource = GO_ROUTE_FILES.map((file) => readFileSync(file, 'utf8')).join('\n');
      const registered = registeredGoOperations(goSource);
      expect(requested.size).toBeGreaterThan(60);
      const missing = [...requested].filter(
        (operation) => !operationRegistered(operation, registered),
      );
      expect(missing, 'these client method/path pairs have no matching Go mux pattern').toEqual([]);
    },
  );
});
