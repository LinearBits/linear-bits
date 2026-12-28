#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const MIGRATIONS_DIR = resolve(REPO_ROOT, 'backend/db/migrations');
const MEMORY_ROOM_SEED_PATH = resolve(REPO_ROOT, 'backend/db/seeds/memory_room_seed.sql');
const MIGRATION_MODULES = [
  'base',
  'identity',
  'platform',
  'erp',
  'billing',
  'learn',
  'jobs',
  'collab',
  'video',
  'study_journal',
];

function requiredMigration() {
  const migrations = [];
  for (const mod of MIGRATION_MODULES) {
    const modDir =
      mod === 'study_journal'
        ? resolve(REPO_ROOT, 'extensions/study-journal/backend/migrations', mod)
        : resolve(MIGRATIONS_DIR, mod);
    if (!existsSync(modDir)) continue;
    const modFiles = readdirSync(modDir)
      .map((name) => name.match(/^(\d+_[^.]+)\.sql$/)?.[1])
      .filter(Boolean)
      .sort((left, right) => {
        const numberDelta = Number(left.split('_', 1)[0]) - Number(right.split('_', 1)[0]);
        return numberDelta || left.localeCompare(right);
      });
    for (const file of modFiles) {
      migrations.push(`${mod}/${file}`);
    }
  }
  const latest = migrations.at(-1);
  if (!latest) throw new Error(`no canonical migrations found in ${MIGRATIONS_DIR}`);
  return latest;
}

function memoryRoomSeedContract() {
  const body = readFileSync(MEMORY_ROOM_SEED_PATH);
  const source = body.toString('utf8');
  const matches = [...source.matchAll(/^-- .*source digest ([0-9a-f]{16})\.$/gim)];
  if (matches.length !== 1) {
    throw new Error(`canonical Memory Room seed must declare exactly one source digest`);
  }
  const specCounts = [...source.matchAll(/^-- Authored room specs ([1-9][0-9]*)\.$/gm)];
  if (specCounts.length !== 1 || !Number.isSafeInteger(Number(specCounts[0][1]))) {
    throw new Error('canonical Memory Room seed must declare a valid authored room count');
  }
  return {
    checksum: createHash('sha256').update(body).digest('hex'),
    sourceDigest: matches[0][1].toLowerCase(),
    rowCount: Number(specCounts[0][1]),
  };
}

const MEMORY_ROOM_SEED_CONTRACT = memoryRoomSeedContract();

export const REQUIRED_MIGRATION = requiredMigration();
export const REQUIRED_SEEDS = ['achievements', 'content', 'content_enrichment', 'memory_rooms'];
export const MEMORY_ROOM_ROW_COUNT = MEMORY_ROOM_SEED_CONTRACT.rowCount;
export const MEMORY_ROOM_SOURCE_DIGEST = MEMORY_ROOM_SEED_CONTRACT.sourceDigest;
export const MEMORY_ROOM_CHECKSUM = MEMORY_ROOM_SEED_CONTRACT.checksum;
export const MEMORY_ROOM_CHECKSUM_PREFIX = MEMORY_ROOM_CHECKSUM.slice(0, 12);
export const FREE_PRACTICE_ITEM_IDS = [
  'prep-arrays-two-sum',
  'valid-palindrome-core',
  'frequency-counts-core',
  'reverse-linked-list',
  'validate-parentheses-core',
  'tree-traversals',
  'binary-search',
  'climbing-stairs',
  'max-subarray-sum-k',
  'prep-arrays-max-profit-selling-stocks',
  'prep-strings-is-anagram',
  'linked-list-cycle',
  'prep-trees-get-height',
  'prep-trees-flip-tree',
  'prep-matrices-nearest-bikes',
  'prep-arrays-merge-two-sorted-arrays',
  'imp-32-generate-binary-strings',
  'imp-0-04-graph-traversal',
  'imp-0-05-has-path-from-source-to-destination',
  'insertion-sort',
  'prep-intervals-schedule-meetings',
  'prep-math-add-binary',
  'prep-streams-io-check-palindrome-in-stream',
  'prep-design-design-parking-system',
];
export const FREE_PRACTICE_COURSE_IDS = [
  'arrays',
  'backtracking',
  'binary-search',
  'design',
  'dynamic-programming',
  'graphs',
  'hash-maps',
  'intervals',
  'linked-lists',
  'math',
  'matrices',
  'sorting',
  'stacks-queues',
  'streams-io',
  'strings',
  'trees',
];

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} is missing`);
  }
  return value;
}

function nonempty(value, label) {
  const normalized = typeof value === 'string' ? value.trim() : '';
  if (!normalized) throw new Error(`${label} is missing`);
  return normalized;
}

function sha256(value, label) {
  const normalized = nonempty(value, label);
  if (!/^[0-9a-f]{64}$/i.test(normalized)) throw new Error(`${label} is not a SHA-256 digest`);
  return normalized.toLowerCase();
}

export function validateBackendReadiness(
  payload,
  { expectedSourceSha, expectedMigration = REQUIRED_MIGRATION },
) {
  const readiness = object(payload, 'readiness payload');
  if (readiness.ok !== true) throw new Error('readiness ok is not true');
  // The API answers a public caller with {status, ok} only. The lifecycle
  // detail needs a loopback caller or an admin session (see pollBackendReadiness).
  if (readiness.release === undefined && readiness.migration === undefined) {
    throw new Error(
      'readiness detail is hidden from public callers; set LINEAR_PAD_ADMIN_SESSION to an admin session cookie value',
    );
  }

  const expectedSha = nonempty(expectedSourceSha, 'expected backend source SHA');
  const release = object(readiness.release, 'readiness release');
  const buildSha = nonempty(release.buildSha, 'readiness release.buildSha');
  if (buildSha !== expectedSha) {
    throw new Error(`backend source SHA mismatch: expected ${expectedSha}, received ${buildSha}`);
  }

  const migration = object(readiness.migration, 'readiness migration');
  if (migration.current !== true) throw new Error('database migration is not current');
  for (const field of ['appliedMax', 'databaseMax', 'requiredMax']) {
    if (migration[field] !== expectedMigration) {
      throw new Error(
        `migration.${field} mismatch: expected ${expectedMigration}, received ${String(migration[field])}`,
      );
    }
  }

  const requiredSeeds = object(readiness.requiredSeeds, 'readiness requiredSeeds');
  for (const seedName of REQUIRED_SEEDS) {
    const seed = object(requiredSeeds[seedName], `required seed ${seedName}`);
    if (seed.current !== true || seed.checksumCurrent !== true) {
      throw new Error(`required seed ${seedName} is not current`);
    }
    const checksum = sha256(seed.checksum, `required seed ${seedName} checksum`);
    const expectedChecksum = sha256(
      seed.expectedChecksum,
      `required seed ${seedName} expected checksum`,
    );
    if (checksum !== expectedChecksum) {
      throw new Error(`required seed ${seedName} checksum does not match its expected checksum`);
    }
    if (seed.sourceDigest !== undefined || seed.expectedSourceDigest !== undefined) {
      const sourceDigest = nonempty(seed.sourceDigest, `required seed ${seedName} source digest`);
      const expectedSourceDigest = nonempty(
        seed.expectedSourceDigest,
        `required seed ${seedName} expected source digest`,
      );
      if (sourceDigest !== expectedSourceDigest) {
        throw new Error(`required seed ${seedName} source digest is not current`);
      }
    }
  }

  const memoryRooms = requiredSeeds.memory_rooms;
  if (memoryRooms.rowCount !== MEMORY_ROOM_ROW_COUNT) {
    throw new Error(
      `memory_rooms row count mismatch: expected ${MEMORY_ROOM_ROW_COUNT}, received ${String(memoryRooms.rowCount)}`,
    );
  }
  if (
    memoryRooms.sourceDigest !== MEMORY_ROOM_SOURCE_DIGEST ||
    memoryRooms.expectedSourceDigest !== MEMORY_ROOM_SOURCE_DIGEST
  ) {
    throw new Error(`memory_rooms source digest must be ${MEMORY_ROOM_SOURCE_DIGEST}`);
  }
  if (memoryRooms.expectedChecksum !== MEMORY_ROOM_CHECKSUM) {
    throw new Error(`memory_rooms checksum must match the canonical seed`);
  }

  const freePractice = object(readiness.freePractice, 'readiness freePractice');
  if (readiness.freePracticeReferenceRequired === false) {
    throw new Error('release requires the reference free-practice policy');
  }
  if (freePractice.current !== true || freePractice.templatePublished !== true) {
    throw new Error('free-practice contract is not current and published');
  }
  if (freePractice.configCurrent !== true) {
    throw new Error('free-practice site configuration is not current');
  }
  for (const field of ['itemCount', 'uniqueCount', 'publishedCount']) {
    if (freePractice[field] !== FREE_PRACTICE_ITEM_IDS.length) {
      throw new Error(
        `freePractice.${field} mismatch: expected ${FREE_PRACTICE_ITEM_IDS.length}, received ${String(freePractice[field])}`,
      );
    }
  }
  if (JSON.stringify(freePractice.itemIds) !== JSON.stringify(FREE_PRACTICE_ITEM_IDS)) {
    throw new Error('free-practice item ids or order do not match the canonical contract');
  }
  if (JSON.stringify(freePractice.courseIds) !== JSON.stringify(FREE_PRACTICE_COURSE_IDS)) {
    throw new Error('free-practice category coverage does not match the canonical contract');
  }

  return readiness;
}

function normalizeOrigin(value) {
  const origin = new URL(nonempty(value, 'backend origin'));
  if (
    origin.protocol !== 'https:' &&
    origin.hostname !== '127.0.0.1' &&
    origin.hostname !== 'localhost'
  ) {
    throw new Error('backend origin must use HTTPS unless it is loopback');
  }
  origin.pathname = origin.pathname.replace(/\/+$/, '');
  origin.search = '';
  origin.hash = '';
  return origin.toString().replace(/\/$/, '');
}

const delay = (milliseconds) =>
  new Promise((resolveDelay) => globalThis.setTimeout(resolveDelay, milliseconds));

export async function pollBackendReadiness({
  origin,
  expectedSourceSha,
  expectedMigration = REQUIRED_MIGRATION,
  timeoutMs = 600_000,
  retryDelayMs = 5_000,
  requestTimeoutMs = 10_000,
  fetchImpl = globalThis.fetch,
  delayImpl = delay,
  adminSession = process.env.LINEAR_PAD_ADMIN_SESSION,
}) {
  const normalizedOrigin = normalizeOrigin(origin);
  const url = `${normalizedOrigin}/readyz`;
  // /readyz shows the lifecycle detail only to a loopback caller or a signed-in
  // admin; a deployed API is reached with the operator's session cookie.
  const session = typeof adminSession === 'string' ? adminSession.trim() : '';
  const headers = {
    accept: 'application/json',
    ...(session ? { cookie: `linear_pad_session=${session}` } : {}),
  };
  const deadline = Date.now() + timeoutMs;
  let lastError = new Error('readiness was not checked');
  do {
    try {
      const response = await fetchImpl(url, {
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      validateBackendReadiness(payload, { expectedSourceSha, expectedMigration });
      return { origin: normalizedOrigin, verifiedAt: new Date().toISOString(), payload };
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
    if (Date.now() >= deadline) break;
    await delayImpl(Math.min(retryDelayMs, Math.max(0, deadline - Date.now())));
  } while (Date.now() < deadline);
  throw new Error(`backend readiness did not attest the release: ${lastError.message}`);
}

function parseArgs(argv) {
  const values = {};
  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index];
    const value = argv[index + 1];
    if (!name?.startsWith('--') || value === undefined) {
      throw new Error(`invalid argument near ${name ?? '<end>'}`);
    }
    values[name.slice(2)] = value;
  }
  return values;
}

function required(values, name) {
  return nonempty(values[name], `--${name}`);
}

async function main() {
  if (process.versions.node !== '24.19.0') {
    throw new Error(`Node 24.19.0 is required; received ${process.versions.node}`);
  }
  const values = parseArgs(process.argv.slice(2));
  const timeoutSeconds = Number(values['timeout-seconds'] ?? 600);
  if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 30 || timeoutSeconds > 1200) {
    throw new Error('--timeout-seconds must be an integer from 30 to 1200');
  }
  const output = resolve(required(values, 'output'));
  const lifecycle = await pollBackendReadiness({
    origin: required(values, 'origin'),
    expectedSourceSha: required(values, 'expected-source-sha'),
    timeoutMs: timeoutSeconds * 1_000,
  });
  const temporary = `${output}.tmp-${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(lifecycle, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, output);
  const verified = JSON.parse(readFileSync(output, 'utf8'));
  process.stdout.write(
    `${JSON.stringify({ origin: verified.origin, verifiedAt: verified.verifiedAt })}\n`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(
      `backend-release-readiness: ${error instanceof Error ? error.message : error}\n`,
    );
    process.exitCode = 1;
  });
}
