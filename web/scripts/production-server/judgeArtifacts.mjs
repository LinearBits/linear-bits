/**
 * Where the trusted judge's server-only artifacts live, and how the public bundle
 * pins the hidden one.
 *
 * The public bundle (server/judge/generated/judge-bundle.json, committed) holds the
 * public sample cases and the SHA-256 of the hidden bundle. The hidden bundle
 * (server/judge/private/judge-hidden.json, gitignored) holds every hidden input and
 * expectation; build:judge writes it from the private corpus in linear-private and
 * the image build copies it in. A hidden bundle whose digest differs from the pin
 * is refused, so an image can only ever judge the hidden set that was certified.
 * With no hidden bundle the judge stays up for metadata but refuses every submit.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const JUDGE_BUNDLE_SCHEMA_VERSION = 2;
export const HIDDEN_BUNDLE_SCHEMA_VERSION = 1;
export const HIDDEN_BUNDLE_KIND = 'linear-learn-judge-hidden';
export const HIDDEN_CORPUS_KIND = 'linear-learn-hidden-judge-corpus';
export const HIDDEN_CORPUS_FILE = 'hidden-cases.json';

export function sha256Hex(text) {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * The private checkout, following scripts/lib/private-repo.mjs: LINEARBITS_PRIVATE_ROOT
 * when set (empty means none), else the sibling ../linear-private.
 */
export function privateRepoRoot(repoRoot, env = {}) {
  if (Object.hasOwn(env, 'LINEARBITS_PRIVATE_ROOT')) {
    const configured = String(env.LINEARBITS_PRIVATE_ROOT ?? '').trim();
    return configured ? resolve(configured) : null;
  }
  return resolve(repoRoot, '..', 'linear-private');
}

/** The private hidden-case corpus (linear-private/linear-bits/judge/hidden-cases.json). */
export function hiddenCorpusPath(repoRoot, env = {}) {
  const explicit = String(env.LINEARBITS_JUDGE_CORPUS ?? '').trim();
  if (explicit) return resolve(explicit);
  const root = privateRepoRoot(repoRoot, env);
  return root ? join(root, 'linear-bits', 'judge', HIDDEN_CORPUS_FILE) : null;
}

/** The hidden bundle next to a generated/ artifact root, or JUDGE_HIDDEN_BUNDLE_PATH. */
export function hiddenBundlePath(generatedRoot, env = {}) {
  const explicit = String(env.JUDGE_HIDDEN_BUNDLE_PATH ?? '').trim();
  if (explicit) return resolve(explicit);
  return join(dirname(resolve(generatedRoot)), 'private', 'judge-hidden.json');
}

function validHiddenCase(testCase) {
  return (
    testCase &&
    typeof testCase === 'object' &&
    !Array.isArray(testCase) &&
    typeof testCase.id === 'string' &&
    testCase.id.length > 0 &&
    Object.hasOwn(testCase, 'input') &&
    testCase.comparator &&
    typeof testCase.comparator === 'object' &&
    testCase.comparator.kind !== 'predicate'
  );
}

/**
 * Read and verify the hidden bundle against the public pin. Never throws: the
 * caller turns a status into "Submit unavailable" rather than a crash.
 */
export function readHiddenBundle(publicBundle, path) {
  const pin = publicBundle?.hidden;
  if (!pin || typeof pin.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(pin.sha256)) {
    return { status: 'hidden-pin-missing', problems: null };
  }
  if (!path || !existsSync(path)) return { status: 'hidden-missing', problems: null };
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return { status: 'hidden-missing', problems: null };
  }
  if (sha256Hex(text) !== pin.sha256) return { status: 'hidden-digest-mismatch', problems: null };
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 'hidden-malformed', problems: null };
  }
  if (
    !parsed ||
    parsed.schema_version !== HIDDEN_BUNDLE_SCHEMA_VERSION ||
    parsed.kind !== HIDDEN_BUNDLE_KIND ||
    parsed.policy !== publicBundle.policy ||
    !parsed.problems ||
    typeof parsed.problems !== 'object' ||
    Array.isArray(parsed.problems)
  ) {
    return { status: 'hidden-malformed', problems: null };
  }
  for (const [problemId, cases] of Object.entries(parsed.problems)) {
    if (!Object.hasOwn(publicBundle.problems ?? {}, problemId)) {
      return { status: 'hidden-malformed', problems: null };
    }
    if (!Array.isArray(cases) || cases.length === 0 || !cases.every(validHiddenCase)) {
      return { status: 'hidden-malformed', problems: null };
    }
  }
  return { status: 'ok', problems: parsed.problems };
}

/**
 * The judge's working bundle: every public case, then that problem's hidden cases.
 * A problem with no hidden case is dropped — it cannot be certified.
 */
export function mergeHiddenCases(publicBundle, hiddenProblems) {
  const problems = Object.create(null);
  for (const [problemId, problem] of Object.entries(publicBundle.problems ?? {})) {
    const hidden = Object.hasOwn(hiddenProblems ?? {}, problemId) ? hiddenProblems[problemId] : [];
    if (!hidden.length) continue;
    const ids = new Set(problem.cases.map((testCase) => testCase.id));
    if (hidden.some((testCase) => ids.has(testCase.id))) continue;
    problems[problemId] = Object.freeze({
      ...problem,
      cases: Object.freeze([
        ...problem.cases,
        ...hidden.map((testCase) =>
          Object.freeze({
            id: testCase.id,
            input: testCase.input,
            comparator: testCase.comparator,
            visibility: 'hidden',
          }),
        ),
      ]),
    });
  }
  return { ...publicBundle, problems };
}

/** Public bundle + verified hidden bundle, for the certification gates. Throws on any gap. */
export function loadMergedJudgeBundle(generatedRoot, env = {}) {
  const publicText = readFileSync(join(generatedRoot, 'judge-bundle.json'), 'utf8');
  const publicBundle = JSON.parse(publicText);
  const hidden = readHiddenBundle(publicBundle, hiddenBundlePath(generatedRoot, env));
  if (hidden.status !== 'ok') {
    throw new Error(
      `Hidden judge bundle is ${hidden.status}. Run \`npm run build:judge\` with the private corpus (LINEARBITS_PRIVATE_ROOT).`,
    );
  }
  return { publicText, bundle: mergeHiddenCases(publicBundle, hidden.problems) };
}

/**
 * A certified content version in its published form. The catalog publishes
 * semver ("1.0.0"); artifacts certified before it did carry the bare "1".
 */
export function normalizeContentVersion(value) {
  const version = String(value ?? '').trim() || '1';
  const numeric = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(version);
  if (!numeric) return version;
  return `${Number(numeric[1])}.${Number(numeric[2] ?? 0)}.${Number(numeric[3] ?? 0)}`;
}
