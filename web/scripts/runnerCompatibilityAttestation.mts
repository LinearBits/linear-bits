import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeCurrentRunnerPlan,
  isPlanCapturedCompatibilityInput,
  runnerExecutionDigest,
  type RunnerPlanGroup,
} from './runnerCompatibilityIncremental.mts';
import {
  discoverSiblingCoursePacks,
  resolveSiblingCoursesDir,
} from '../../scripts/lib/siblingCourses.mjs';

const learnRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = resolve(learnRoot, '..');
const attestationPath = join(
  learnRoot,
  'server',
  'judge',
  'generated',
  'runner-compatibility-attestation.json',
);
const attestationRepoPath = 'web/server/judge/generated/runner-compatibility-attestation.json';
const runnerSupportRepoPath = 'web/server/judge/generated/runner-support.json';
const runnerSupportPath = join(repositoryRoot, runnerSupportRepoPath);

const runtimeContractPath = join(
  repositoryRoot,
  'linear-services',
  'piston',
  'runtime-versions.env',
);
const executionPolicyPath = join(
  repositoryRoot,
  'linear-services',
  'piston',
  'execution-policy.json',
);
const pistonImagePath = join(repositoryRoot, 'linear-services', 'piston', 'upstream-image.txt');

/**
 * Files that bind the exact production runtimes even when the gate only reads
 * them via readFileSync (not an ESM import).
 */
export const EXPLICIT_CONTRACT_INPUTS = [
  'web/package.json',
  'web/tsconfig.json',
  'web/tsconfig.node.json',
  'web/vite.config.ts',
  'package.json',
  'linear-services/piston/execution-policy.json',
  'linear-services/piston/runtime-versions.env',
  'linear-services/piston/upstream-image.txt',
  'web/server/judge/generated/judge-bundle.json',
  runnerSupportRepoPath,
] as const;

/**
 * Closure files that cannot change whether the corpus still compiles on the
 * pinned runtimes. Changing the skip policy itself is part of the digest
 * domain so a silent widening is impossible.
 */
export const COMPATIBILITY_IGNORE_RULES = [
  '**/*.test.ts',
  '**/*.test.tsx',
  '**/*.test.mts',
  '**/*.test.mjs',
  '**/*.d.ts',
  // Views, quizzes, and story data. The gate grades source, inputs, and cases;
  // these modules cannot change that. Listed in both package layouts because
  // the closure records the installed package and tests name the sibling tree.
  'node_modules/@linear-anim/animations/src/canvas/**',
  'packages/anim-animations/src/canvas/**',
  'node_modules/@linear-anim/animations/src/imported/practice/**',
  'packages/anim-animations/src/imported/practice/**',
  'node_modules/@linear-anim/animations/src/imported/story/**',
  'packages/anim-animations/src/imported/story/**',
  'node_modules/@linear-anim/animations/src/imported/prepSimulators/designDiagrams/**',
  'packages/anim-animations/src/imported/prepSimulators/designDiagrams/**',
  'node_modules/@linear-anim/animations/src/imported/prepSimulators/workedPracticeBriefs.generated.ts',
  'packages/anim-animations/src/imported/prepSimulators/workedPracticeBriefs.generated.ts',
  'node_modules/@linear-anim/animations/src/imported/prepSimulators/designPracticeQuizzes.ts',
  'packages/anim-animations/src/imported/prepSimulators/designPracticeQuizzes.ts',
  'node_modules/@linear-anim/animations/manifest.json',
  'packages/anim-animations/manifest.json',
  'node_modules/@linear-anim/runtime/src/board/**',
  'packages/anim-runtime/src/board/**',
  'node_modules/@linear-anim/runtime/src/shared/**',
  'packages/anim-runtime/src/shared/**',
  'web/src/lib/telemetry/**',
  'web/src/lib/observability/**',
  'web/src/lib/analytics/**',
  'web/src/lib/consent/**',
  'web/src/lib/session/sessionSignal.ts',
  'web/src/lib/persistence/**',
  'web/src/lib/featureFlags.ts',
  'web/src/lib/siteConfig.ts',
  'web/src/lib/freePracticeContract.ts',
  'web/src/lib/run/codeRunnerGate.ts',
  'web/src/lib/run/runToken.ts',
] as const;

/** Directory and file rules above, matched against a repo-relative path. */
const COMPATIBILITY_IGNORE_PREFIXES = COMPATIBILITY_IGNORE_RULES.filter((rule) =>
  rule.endsWith('/**'),
).map((rule) => rule.slice(0, -2));
const COMPATIBILITY_IGNORE_FILES = COMPATIBILITY_IGNORE_RULES.filter(
  (rule) => !rule.startsWith('**') && !rule.endsWith('/**'),
);

/** Importing these from the gate is a hole: they do not belong in the proof. */
export const COMPATIBILITY_DENY_RULES = [
  'memoryRoom',
  'web/src/apps/admin/',
  'web/src/apps/admin/modules/billing',
  'web/src/surfaces/platform/admin/',
  'web/src/surfaces/platform/admin/modules/billing',
] as const;

/**
 * Generated runner-support trees: the header and every hash shard. Each file in
 * them is hashed whether or not a static import reaches it, so a shard cannot
 * drop out of the proof when the loader table changes shape.
 */
const COMPATIBILITY_GENERATED_TREES = ['web/src/lib/run/runnerVariantSupport/'] as const;

const compatibilityGeneratedInputs = new Set([
  'web/server/judge/generated/runner-support.json',
  'web/src/lib/run/runnerVariantSupport.generated.ts',
]);

/** Outputs the exact gate rewrites itself; they are excluded from the source digest only. */
function isCompatibilityGeneratedInput(logicalPath: string): boolean {
  return (
    compatibilityGeneratedInputs.has(logicalPath) ||
    COMPATIBILITY_GENERATED_TREES.some((tree) => logicalPath.startsWith(tree))
  );
}

const INPUT_DIGEST_DOMAIN = 'linear-pad-runner-compatibility-input-v3';
const SOURCE_DIGEST_DOMAIN = 'linear-pad-runner-compatibility-source-v3';

interface RunnerProductionPolicy {
  compileTimeoutMs: number;
  runTimeoutMs: number;
  compileMemoryBytes: number;
  runMemoryBytes: number;
}

interface RunnerRuntimeContract {
  go: string;
  java: string;
  node: string;
  python: string;
  typescript: string;
}

interface RunnerCompatibilityAttestation {
  schemaVersion: 1 | 2;
  kind: 'linear-pad-runner-production-compatibility';
  inputDigest: string;
  planDigest: string;
  runtimes: RunnerRuntimeContract;
  policy: RunnerProductionPolicy;
  pistonImage: string;
  counts: Record<string, unknown>;
  executionDigest?: string;
  planGroups?: Record<string, RunnerPlanGroup>;
  incremental?: {
    baselineCommit: string;
    baselineInputDigest: string;
    baselinePlanDigest: string;
    reusedTasks: number;
    executedTasks: number;
  };
}

export type CompatibilityChangeVerdict = 'must' | 'skip';

function fail(message: string): never {
  throw new Error(message);
}

function normalizeRepoPath(logicalPath: string): string {
  return logicalPath.replaceAll('\\', '/');
}

export function isIgnoredCompatibilityInput(logicalPath: string): boolean {
  const path = normalizeRepoPath(logicalPath);
  return (
    /\.test\.(?:tsx?|mts|mjs)$/.test(path) ||
    /\.d\.ts$/.test(path) ||
    COMPATIBILITY_IGNORE_FILES.some((file) => file === path) ||
    COMPATIBILITY_IGNORE_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}

export function isDeniedCompatibilityInput(logicalPath: string): boolean {
  const path = normalizeRepoPath(logicalPath);
  return (
    /memoryRoom/i.test(path) ||
    path.includes('web/src/apps/admin/') ||
    path.includes('web/src/apps/admin/modules/billing') ||
    path.includes('web/src/surfaces/platform/admin/')
  );
}

/**
 * Git tracks `packages/anim-*`. The gate hashes the installed
 * `node_modules/@linear-anim/*` path, which is that same tree. Either spelling
 * is the same input.
 */
const ANIM_PATH_ALIASES = [
  ['node_modules/@linear-anim/animations/', 'packages/anim-animations/'],
  ['node_modules/@linear-anim/runtime/', 'packages/anim-runtime/'],
] as const;

export function compatibilityPathAliases(logicalPath: string): string[] {
  const path = normalizeRepoPath(logicalPath);
  const aliases = new Set<string>([path]);
  for (const [installed, tracked] of ANIM_PATH_ALIASES) {
    if (path.startsWith(installed)) aliases.add(`${tracked}${path.slice(installed.length)}`);
    if (path.startsWith(tracked)) aliases.add(`${installed}${path.slice(tracked.length)}`);
  }
  return [...aliases];
}

export function classifyCompatibilityChange(logicalPath: string): CompatibilityChangeVerdict {
  const hashed = new Set(compatibilityHashedFiles());
  return compatibilityPathAliases(logicalPath).some((path) => hashed.has(path)) ? 'must' : 'skip';
}

function digestPolicyFingerprint(): string {
  return [
    INPUT_DIGEST_DOMAIN,
    `type-only-edges:${TYPE_ONLY_EDGE_RE.source}`,
    ...COMPATIBILITY_IGNORE_RULES,
    ...COMPATIBILITY_DENY_RULES,
    ...EXPLICIT_CONTRACT_INPUTS,
    ...COMPATIBILITY_GENERATED_TREES,
  ].join('\n');
}

export function runnerCompatibilityNodeVersion(): string {
  const manifest = JSON.parse(readFileSync(join(repositoryRoot, 'package.json'), 'utf8')) as {
    engines?: { node?: unknown };
  };
  const version = manifest.engines?.node;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
    fail('Root package.json must pin engines.node to one exact semantic version');
  }
  return version;
}

function parseRuntimeContract(): RunnerRuntimeContract {
  const values = Object.fromEntries(
    readFileSync(runtimeContractPath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const separator = line.indexOf('=');
        if (separator <= 0 || separator === line.length - 1) {
          fail(`Invalid runtime contract line: ${line}`);
        }
        return [line.slice(0, separator), line.slice(separator + 1)];
      }),
  );
  const expectedKeys = [
    'PISTON_GO_VERSION',
    'PISTON_JAVA_VERSION',
    'PISTON_PYTHON_VERSION',
    'PISTON_TYPESCRIPT_VERSION',
  ];
  const actualKeys = Object.keys(values).sort();
  if (JSON.stringify(actualKeys) !== JSON.stringify([...expectedKeys].sort())) {
    fail(`Runtime contract keys mismatch: ${actualKeys.join(', ')}`);
  }
  return {
    go: values.PISTON_GO_VERSION!,
    java: values.PISTON_JAVA_VERSION!,
    node: runnerCompatibilityNodeVersion(),
    python: values.PISTON_PYTHON_VERSION!,
    typescript: values.PISTON_TYPESCRIPT_VERSION!,
  };
}

function parseProductionPolicy(): RunnerProductionPolicy {
  const policy = JSON.parse(
    readFileSync(executionPolicyPath, 'utf8'),
  ) as Partial<RunnerProductionPolicy>;
  const expected: RunnerProductionPolicy = {
    compileTimeoutMs: 8_000,
    runTimeoutMs: 3_000,
    compileMemoryBytes: 512 * 1024 * 1024,
    runMemoryBytes: 128 * 1024 * 1024,
  };
  if (stableJson(policy) !== stableJson(expected)) {
    fail(`Production runner policy mismatch: ${JSON.stringify(policy)}`);
  }
  return expected;
}

export const RUNNER_PRODUCTION_POLICY = Object.freeze(parseProductionPolicy());

function stableValue(value: unknown, label: string): unknown {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0)
      fail(`${label} must contain non-negative integers`);
    return value;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    fail(`${label} must contain nested objects and non-negative integers`);
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) fail(`${label} must not be empty`);
  return Object.fromEntries(
    entries
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, stableValue(child, `${label}.${key}`)]),
  );
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function compatibilityDigest(files: readonly string[], domain: string): string {
  const hash = createHash('sha256');
  hash.update(domain);
  hash.update('\0');
  hash.update(digestPolicyFingerprint());
  hash.update('\0');
  hash.update(stableJson(RUNNER_PRODUCTION_POLICY));
  hash.update('\0');
  for (const logicalPath of files) {
    const contents = readFileSync(fromRepoPath(logicalPath));
    hash.update(logicalPath);
    hash.update('\0');
    hash.update(createHash('sha256').update(contents).digest('hex'));
    hash.update('\0');
  }
  return hash.digest('hex');
}

const gateEntry = 'web/scripts/check-production-runner-compatibility.mts';
const learnSrc = join(repositoryRoot, 'web', 'src');
/**
 * The animation packages the gate actually executes: whatever Node resolves
 * `@linear-anim/*` to from linear-learn. Those installed sources are hashed
 * directly, so package-lock.json is not an input. Hashing the sibling
 * linear-asset checkout instead would certify source the gate never ran.
 */
const animPackageNames = ['animations', 'runtime'] as const;
const animPackageDirs = new Map(
  animPackageNames.map((name) => {
    const candidates = [learnRoot, repositoryRoot].map((root) =>
      join(root, 'node_modules', '@linear-anim', name),
    );
    const dir = candidates.find((candidate) => existsSync(join(candidate, 'package.json')));
    return [name, dir ?? fail(`@linear-anim/${name} is not installed; run npm ci`)] as const;
  }),
);
const animPackageDir = (name: (typeof animPackageNames)[number]): string =>
  animPackageDirs.get(name)!;
const ANIM_LOGICAL_PREFIX = 'node_modules/@linear-anim/';
const moduleExtensions = ['.ts', '.tsx', '.mts', '.mjs', '.js', '.jsx', '.json'];

function firstExistingFile(base: string): string | null {
  const candidates = [
    base,
    ...moduleExtensions.map((ext) => base + ext),
    ...moduleExtensions.map((ext) => join(base, `index${ext}`)),
  ];
  return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
}

/** Mirrors the tsconfig paths the gate is compiled with; unknown bare specifiers are node_modules. */
function resolveModule(fromFile: string, specifier: string): string | null {
  if (specifier.startsWith('@linear-anim/animations/src/'))
    return firstExistingFile(
      join(
        animPackageDir('animations'),
        'src',
        specifier.slice('@linear-anim/animations/src/'.length),
      ),
    );
  if (specifier === '@linear-anim/animations')
    return firstExistingFile(join(animPackageDir('animations'), 'src/entry.ts'));
  if (specifier.startsWith('@linear-anim/runtime'))
    return firstExistingFile(
      join(
        animPackageDir('runtime'),
        'src',
        specifier.slice('@linear-anim/runtime'.length).replace(/^\//, '') || 'index.ts',
      ),
    );
  if (specifier.startsWith('@/')) return firstExistingFile(join(learnSrc, specifier.slice(2)));
  if (specifier.startsWith('.')) return firstExistingFile(resolve(dirname(fromFile), specifier));
  return null;
}

function walkModuleTree(dir: string, out: string[] = []): string[] {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
    const child = join(dir, entry.name);
    if (entry.isDirectory()) walkModuleTree(child, out);
    else out.push(child);
  }
  return out;
}

const IMPORT_RE =
  /\b(?:import|export)\b[^'"]*?from\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
const SIDE_EFFECT_RE = /\bimport\s*['"]([^'"]+)['"]/g;
/**
 * `import type` / `export type … from` statements are erased before the gate
 * runs, so they cannot change what compiles on the pinned runtimes. Following
 * them would hash type-only modules (core/types, content/types) and force a
 * re-certification for every interface edit. Mixed `import { type A, b }`
 * statements still count as value edges. The pattern must span the whole match:
 * IMPORT_RE can start at an `export type X = …` declaration and run on to the
 * next statement's specifier, and that value edge must still be followed.
 */
const TYPE_ONLY_EDGE_RE =
  /^(?:import|export)\s+type(?:\s*\{[^}]*\}|\s*\*(?:\s+as\s+[\w$]+)?|\s+[\w$]+)\s*from\s*['"][^'"]+['"]$/;

/** Whether one IMPORT_RE match is an erased `import type` / `export type … from` edge. */
export function isTypeOnlyImportEdge(statement: string): boolean {
  return TYPE_ONLY_EDGE_RE.test(statement);
}
const GLOB_RE = /import\.meta\.glob\s*(?:<[^>]*>)?\s*\(\s*['"]([^'"]+)['"]/g;

function toRepoPath(absolutePath: string): string {
  for (const [name, dir] of animPackageDirs) {
    const rel = relative(dir, absolutePath);
    if (!rel.startsWith('..') && !rel.startsWith('/'))
      return normalizeRepoPath(`${ANIM_LOGICAL_PREFIX}${name}/${rel}`);
  }
  return normalizeRepoPath(relative(repositoryRoot, absolutePath));
}

const COURSES_LOGICAL_PREFIX = 'linear-courses/';

function fromRepoPath(logicalPath: string): string {
  if (logicalPath.startsWith(ANIM_LOGICAL_PREFIX)) {
    const [name, ...rest] = logicalPath.slice(ANIM_LOGICAL_PREFIX.length).split('/');
    return join(animPackageDir(name as (typeof animPackageNames)[number]), ...rest);
  }
  if (logicalPath.startsWith(COURSES_LOGICAL_PREFIX)) {
    const coursesDir = resolveSiblingCoursesDir(repositoryRoot);
    if (!coursesDir) fail('linear-courses sibling checkout is required to hash course inputs');
    return join(coursesDir, logicalPath.slice(COURSES_LOGICAL_PREFIX.length));
  }
  return join(repositoryRoot, logicalPath);
}

let cachedClosure: string[] | null = null;

/**
 * Files a relative `import.meta.glob` can name. The static directory before the
 * first wildcard is enough; scanning all of Learn (about 125MB) to answer a
 * `./problems/*.tsx` glob was the cheap check's cost.
 */
function globCandidates(absolutePattern: string): string[] {
  const wildcard = absolutePattern.search(/[*?]/);
  if (wildcard === -1) return existsSync(absolutePattern) ? [absolutePattern] : [];
  const slash = absolutePattern.lastIndexOf('/', wildcard);
  const root = slash >= 0 ? absolutePattern.slice(0, slash) : absolutePattern;
  return walkModuleTree(root);
}

/**
 * Every module the compatibility gate actually pulls in, repo-relative.
 * Imports that resolve to ignored or denied files are recorded but not walked,
 * so a simulator barrel cannot pull memory rooms or boards back into the proof.
 */
export function gateImportClosure(): string[] {
  if (cachedClosure) return cachedClosure;
  const seen = new Set<string>();
  const stack: string[] = [];
  const enqueue = (resolved: string): void => {
    if (seen.has(resolved)) return;
    const rel = toRepoPath(resolved);
    if (isDeniedCompatibilityInput(rel)) {
      fail(
        `Runner compatibility gate imported a denied path (${rel}); thin the import instead of hashing it`,
      );
    }
    seen.add(resolved);
    if (!isIgnoredCompatibilityInput(rel)) stack.push(resolved);
  };
  enqueue(join(repositoryRoot, gateEntry));
  while (stack.length) {
    const file = stack.pop()!;
    if (file.endsWith('.json')) continue;
    let source: string;
    try {
      source = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const pattern of [IMPORT_RE, SIDE_EFFECT_RE]) {
      pattern.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(source))) {
        if (isTypeOnlyImportEdge(match[0])) continue;
        const resolved = resolveModule(file, match[1] ?? match[2]!);
        if (resolved) enqueue(resolved);
      }
    }
    GLOB_RE.lastIndex = 0;
    let glob: RegExpExecArray | null;
    while ((glob = GLOB_RE.exec(source))) {
      const pattern = glob[1]!;
      if (!pattern.startsWith('.')) continue;
      const absolute = resolve(dirname(file), pattern);
      const rx = new RegExp(
        `^${absolute
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*\*/g, '\u0000')
          .replace(/\*/g, '[^/]*')
          // NUL is the placeholder that keeps `**` from being eaten by the `*`
          // rule on the line above; it can never occur in a path, which is the
          // whole reason it was chosen. The control character is the point.
          // eslint-disable-next-line no-control-regex
          .replace(/\u0000/g, '.*')}$`,
      );
      for (const candidate of globCandidates(absolute)) if (rx.test(candidate)) enqueue(candidate);
    }
  }
  cachedClosure = [...seen].map((file) => toRepoPath(file)).sort();
  return cachedClosure;
}

export function compatibilityHashedFiles(): string[] {
  const hashed = new Set<string>(EXPLICIT_CONTRACT_INPUTS);
  const coursesDir = resolveSiblingCoursesDir(repositoryRoot);
  if (!coursesDir)
    fail('linear-courses sibling checkout is required for compatibility verification');
  for (const course of discoverSiblingCoursePacks(repositoryRoot)) {
    const pkgPath = `${COURSES_LOGICAL_PREFIX}courses/${course.slug}/package.json`;
    hashed.add(pkgPath);
    for (const file of walkModuleTree(join(course.dir, 'src'))) {
      const logicalPath = `${COURSES_LOGICAL_PREFIX}${normalizeRepoPath(relative(coursesDir, file))}`;
      if (!isIgnoredCompatibilityInput(logicalPath)) hashed.add(logicalPath);
    }
  }
  for (const tree of COMPATIBILITY_GENERATED_TREES) {
    for (const file of walkModuleTree(fromRepoPath(tree))) {
      const logicalPath = toRepoPath(file);
      if (!isIgnoredCompatibilityInput(logicalPath)) hashed.add(logicalPath);
    }
  }
  for (const file of gateImportClosure()) {
    if (!isIgnoredCompatibilityInput(file)) hashed.add(file);
  }
  for (const file of hashed) {
    if (!existsSync(fromRepoPath(file))) fail(`Missing compatibility input: ${file}`);
  }
  return [...hashed].sort();
}

/**
 * Denied paths must not appear in the closure. Every other imported file is
 * either ignored (visuals/tests/admin) or hashed.
 */
export function checkCompatibilityInputCoverage(): void {
  const hashed = new Set(compatibilityHashedFiles());
  const uncovered = gateImportClosure().filter(
    (file) => !hashed.has(file) && !isIgnoredCompatibilityInput(file),
  );
  if (uncovered.length) {
    fail(
      `Runner compatibility inputs do not cover the gate's import closure:\n  ${uncovered.join('\n  ')}`,
    );
  }
}

export function runnerCompatibilitySourceDigest(): string {
  return compatibilityDigest(
    compatibilityHashedFiles().filter((path) => !isCompatibilityGeneratedInput(path)),
    SOURCE_DIGEST_DOMAIN,
  );
}

export function runnerCompatibilityInputDigest(): string {
  return compatibilityDigest(compatibilityHashedFiles(), INPUT_DIGEST_DOMAIN);
}

function runnerSupportPlanDigest(): string {
  const support = JSON.parse(readFileSync(runnerSupportPath, 'utf8')) as {
    schema_version?: unknown;
    plan_digest?: unknown;
  };
  if (support.schema_version !== 1 || !/^[a-f0-9]{64}$/.test(String(support.plan_digest ?? ''))) {
    fail('Runner support metadata schema is invalid');
  }
  return String(support.plan_digest);
}

function currentContract() {
  const pistonImage = readFileSync(pistonImagePath, 'utf8').trim();
  if (!/^ghcr\.io\/engineer-man\/piston@sha256:[a-f0-9]{64}$/.test(pistonImage)) {
    fail(`Piston image is not digest-pinned: ${pistonImage}`);
  }
  return {
    inputDigest: runnerCompatibilityInputDigest(),
    runtimes: parseRuntimeContract(),
    policy: RUNNER_PRODUCTION_POLICY,
    pistonImage,
  };
}

export function writeRunnerCompatibilityAttestation({
  planDigest,
  counts,
  planGroups,
  executionDigest,
  incremental,
}: {
  planDigest: string;
  counts: Record<string, unknown>;
  planGroups: Record<string, RunnerPlanGroup>;
  executionDigest: string;
  incremental?: RunnerCompatibilityAttestation['incremental'];
}): void {
  if (!/^[a-f0-9]{64}$/.test(planDigest)) fail('planDigest must be a SHA-256 hex digest');
  if (planDigest !== runnerSupportPlanDigest()) {
    fail('Runner compatibility plan digest does not match generated runner support metadata');
  }
  const normalizedCounts = stableValue(counts, 'counts') as Record<string, unknown>;
  checkPlanGroups(planGroups, normalizedCounts);
  if (executionDigest !== runnerExecutionDigest()) {
    fail('Runner execution digest changed before attestation write');
  }
  if (incremental) checkIncrementalProvenance(incremental, normalizedCounts);
  checkCompatibilityInputCoverage();
  const contract = currentContract();
  const attestation: RunnerCompatibilityAttestation = {
    schemaVersion: 2,
    kind: 'linear-pad-runner-production-compatibility',
    ...contract,
    planDigest,
    counts: normalizedCounts,
    executionDigest,
    planGroups,
    ...(incremental ? { incremental } : {}),
  };
  mkdirSync(dirname(attestationPath), { recursive: true });
  writeFileSync(attestationPath, `${JSON.stringify(attestation, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${relative(repositoryRoot, attestationPath)} (${contract.inputDigest})`);
}

function certifiedProgramCount(counts: Record<string, unknown>): number {
  let total = 0;
  for (const mode of ['judge-suite', 'run-suite', 'run-case', 'snippet-run']) {
    const rows = counts[mode] as Record<string, { totalPrograms?: number }> | undefined;
    if (!rows) fail(`Runner attestation lacks ${mode} counts`);
    for (const language of ['go', 'java', 'python', 'typescript']) {
      const count = rows[language]?.totalPrograms;
      if (!Number.isSafeInteger(count) || count! < 0) {
        fail(`Runner attestation has invalid ${mode}/${language} count`);
      }
      total += count!;
    }
  }
  return total;
}

function checkPlanGroups(
  groups: Record<string, RunnerPlanGroup> | undefined,
  counts: Record<string, unknown>,
): void {
  if (!groups || typeof groups !== 'object' || Array.isArray(groups)) {
    fail('Runner attestation plan groups are missing');
  }
  let total = 0;
  for (const [key, group] of Object.entries(groups)) {
    if (
      !/^(problem|snippet):.+$/.test(key) ||
      !group ||
      !/^[a-f0-9]{64}$/.test(group.digest) ||
      !Number.isSafeInteger(group.taskCount) ||
      group.taskCount < 1
    ) {
      fail(`Runner attestation has invalid plan group ${key}`);
    }
    total += group.taskCount;
  }
  if (total !== certifiedProgramCount(counts)) {
    fail('Runner attestation plan group count differs from certified programs');
  }
}

function checkIncrementalProvenance(
  evidence: NonNullable<RunnerCompatibilityAttestation['incremental']>,
  counts: Record<string, unknown>,
): void {
  if (
    !/^[a-f0-9]{40}$/.test(evidence.baselineCommit) ||
    !/^[a-f0-9]{64}$/.test(evidence.baselineInputDigest) ||
    !/^[a-f0-9]{64}$/.test(evidence.baselinePlanDigest) ||
    !Number.isSafeInteger(evidence.reusedTasks) ||
    !Number.isSafeInteger(evidence.executedTasks) ||
    evidence.reusedTasks < 0 ||
    evidence.executedTasks < 0 ||
    evidence.reusedTasks + evidence.executedTasks !== certifiedProgramCount(counts)
  ) {
    fail('Runner incremental provenance is invalid');
  }
  const result = spawnSync('git', ['show', `${evidence.baselineCommit}:${attestationRepoPath}`], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  if (result.status !== 0) fail('Runner incremental baseline commit is unavailable');
  const baseline = JSON.parse(result.stdout) as RunnerCompatibilityAttestation;
  if (
    baseline.inputDigest !== evidence.baselineInputDigest ||
    baseline.planDigest !== evidence.baselinePlanDigest ||
    runnerExecutionDigest(evidence.baselineCommit) !== runnerExecutionDigest()
  ) {
    fail('Runner incremental baseline evidence or execution code changed');
  }
}

function lastAttestationCommit(): string | null {
  const result = spawnSync('git', ['log', '-1', '--format=%H', '--', attestationRepoPath], {
    cwd: repositoryRoot,
    encoding: 'utf8',
  });
  const sha = result.stdout.trim();
  return result.status === 0 && /^[a-f0-9]{40}$/.test(sha) ? sha : null;
}

function gitNameOnly(args: string[]): string[] {
  const result = spawnSync('git', args, { cwd: repositoryRoot, encoding: 'utf8' });
  if (result.status !== 0) return [];
  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function workingTreeFiles(): string[] {
  return [
    ...gitNameOnly(['diff', '--name-only']),
    ...gitNameOnly(['diff', '--name-only', '--cached']),
    ...gitNameOnly(['ls-files', '--others', '--exclude-standard']),
  ];
}

/**
 * Hashed paths that differ from the attestation commit, plus every dirty path.
 * History outside the hashed set is omitted: listing it made --explain print
 * thousands of skips for migrations and UI that cannot force a recertification.
 */
export function changedFilesSinceAttestation(): string[] {
  const tracked = [
    ...new Set(
      compatibilityHashedFiles().flatMap((file) =>
        compatibilityPathAliases(file).filter((alias) => !alias.startsWith('node_modules/')),
      ),
    ),
  ];
  const commit = lastAttestationCommit();
  const names = new Set<string>([
    ...workingTreeFiles(),
    ...(commit && tracked.length
      ? gitNameOnly(['diff', '--name-only', commit, '--', ...tracked])
      : []),
  ]);
  names.delete(attestationRepoPath);
  return [...names].sort();
}

async function canReuseAttestedPlan(
  attestation: RunnerCompatibilityAttestation,
  contract: ReturnType<typeof currentContract>,
  mustFiles: readonly string[],
): Promise<boolean> {
  if (
    attestation.schemaVersion !== 2 ||
    attestation.kind !== 'linear-pad-runner-production-compatibility' ||
    !/^[a-f0-9]{64}$/.test(attestation.planDigest)
  ) {
    return false;
  }
  try {
    if (attestation.planDigest !== runnerSupportPlanDigest()) return false;
    if (
      stableJson(attestation.runtimes) !== stableJson(contract.runtimes) ||
      stableJson(attestation.policy) !== stableJson(contract.policy) ||
      attestation.pistonImage !== contract.pistonImage
    ) {
      return false;
    }
    if (attestation.executionDigest !== runnerExecutionDigest()) return false;
    if (mustFiles.some((file) => !isPlanCapturedCompatibilityInput(file))) return false;
    const live = await computeCurrentRunnerPlan(contract.policy);
    return live.planDigest === attestation.planDigest;
  } catch {
    return false;
  }
}

export async function explainRunnerCompatibilityAttestation(): Promise<{
  digestMatches: boolean;
  expectedDigest: string;
  foundDigest: string | null;
  must: string[];
  skip: string[];
}> {
  checkCompatibilityInputCoverage();
  const contract = currentContract();
  const expectedDigest = contract.inputDigest;
  let foundDigest: string | null = null;
  let attestation: RunnerCompatibilityAttestation | null = null;
  if (existsSync(attestationPath)) {
    attestation = JSON.parse(
      readFileSync(attestationPath, 'utf8'),
    ) as RunnerCompatibilityAttestation;
    foundDigest = typeof attestation.inputDigest === 'string' ? attestation.inputDigest : null;
  }
  const must: string[] = [];
  const skip: string[] = [];
  for (const file of changedFilesSinceAttestation()) {
    if (classifyCompatibilityChange(file) === 'must') must.push(file);
    else skip.push(file);
  }
  let digestMatches = foundDigest === expectedDigest;
  if (!digestMatches && attestation) {
    const planMatches = await canReuseAttestedPlan(attestation, contract, must);
    if (planMatches) {
      digestMatches = true;
      skip.push(...must.splice(0, must.length));
      skip.sort();
    }
  }
  if (!digestMatches && must.length === 0 && foundDigest) {
    must.push('(digest policy or hashed contents changed without a path in git diff)');
  }
  return { digestMatches, expectedDigest, foundDigest, must, skip };
}

function printExplain(
  result: Awaited<ReturnType<typeof explainRunnerCompatibilityAttestation>>,
): void {
  if (result.digestMatches) {
    console.log(`skip ${result.expectedDigest}`);
    console.log('Runner compatibility attestation matches current hashed inputs.');
    if (result.skip.length) {
      console.log('Changed files that do not require --write-attestation:');
      for (const file of result.skip) console.log(`  skip ${file}`);
    }
    return;
  }
  console.log(`stale expected ${result.expectedDigest} found ${result.foundDigest ?? 'missing'}`);
  if (result.must.length) {
    console.log('Must run the exact gate (ask first):');
    for (const file of result.must) console.log(`  must ${file}`);
  }
  if (result.skip.length) {
    console.log('Do not regenerate for:');
    for (const file of result.skip) console.log(`  skip ${file}`);
  }
  console.log(
    'Never edit inputDigest by hand. Only `npm --prefix web run check:runner-production-compat -- --write-attestation` may write it.',
  );
}

export async function checkRunnerCompatibilityAttestation(): Promise<RunnerCompatibilityAttestation> {
  if (!existsSync(attestationPath)) {
    fail(
      'Runner compatibility attestation is missing; run --explain, then the exact production compatibility gate only if it reports must',
    );
  }
  const attestation = JSON.parse(
    readFileSync(attestationPath, 'utf8'),
  ) as RunnerCompatibilityAttestation;
  if (
    (attestation.schemaVersion !== 1 && attestation.schemaVersion !== 2) ||
    attestation.kind !== 'linear-pad-runner-production-compatibility' ||
    !/^[a-f0-9]{64}$/.test(attestation.planDigest)
  ) {
    fail('Runner compatibility attestation schema is invalid');
  }
  if (attestation.planDigest !== runnerSupportPlanDigest()) {
    fail('Runner compatibility plan digest does not match generated runner support metadata');
  }
  checkCompatibilityInputCoverage();
  const contract = currentContract();
  if (attestation.inputDigest !== contract.inputDigest) {
    const mustFiles = changedFilesSinceAttestation().filter(
      (file) => classifyCompatibilityChange(file) === 'must',
    );
    const planMatches = await canReuseAttestedPlan(attestation, contract, mustFiles);
    if (!planMatches) {
      fail(
        `Runner compatibility attestation is stale: expected ${contract.inputDigest}, found ${attestation.inputDigest}. Run npm --prefix web run check:runner-compat-attestation -- --explain before considering --write-attestation.`,
      );
    }
  }
  if (
    stableJson(attestation.runtimes) !== stableJson(contract.runtimes) ||
    stableJson(attestation.policy) !== stableJson(contract.policy) ||
    attestation.pistonImage !== contract.pistonImage
  ) {
    fail('Runner compatibility attestation contract fields do not match current production inputs');
  }
  stableValue(attestation.counts, 'counts');
  if (attestation.schemaVersion === 2) {
    checkPlanGroups(attestation.planGroups, attestation.counts);
    if (attestation.executionDigest !== runnerExecutionDigest()) {
      fail('Runner attestation execution digest is stale');
    }
    if (attestation.incremental) {
      checkIncrementalProvenance(attestation.incremental, attestation.counts);
    }
  }
  console.log(`Runner compatibility attestation OK: ${attestation.inputDigest}`);
  return attestation;
}

const explain = process.argv.includes('--explain');
const check = process.argv.includes('--check');
if (explain || check) {
  try {
    if (explain) {
      const result = await explainRunnerCompatibilityAttestation();
      printExplain(result);
      if (!result.digestMatches) process.exitCode = 1;
    } else {
      await checkRunnerCompatibilityAttestation();
    }
  } catch (error) {
    console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
