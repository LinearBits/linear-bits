import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FREE_PRACTICE_COURSE_IDS,
  FREE_PRACTICE_ITEM_IDS,
  MEMORY_ROOM_CHECKSUM,
  MEMORY_ROOM_CHECKSUM_PREFIX,
  MEMORY_ROOM_ROW_COUNT,
  MEMORY_ROOM_SOURCE_DIGEST,
  REQUIRED_MIGRATION,
  pollBackendReadiness,
  validateBackendReadiness,
} from './release/backend-release-readiness.mjs';

const sourceSha = '0123456789abcdef0123456789abcdef01234567';
const checksum = (prefix) => `${prefix}${'0'.repeat(64 - prefix.length)}`;
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function readinessPayload() {
  const makeSeed = (name, digest = checksum(name === 'achievements' ? 'aa' : 'bb')) => ({
    name,
    status: 'current',
    rowCount: 1,
    checksum: digest,
    expectedChecksum: digest,
    checksumCurrent: true,
    current: true,
  });
  const memoryChecksum = MEMORY_ROOM_CHECKSUM;
  return {
    status: 'ready',
    ok: true,
    release: { buildSha: sourceSha },
    migration: {
      appliedMax: REQUIRED_MIGRATION,
      databaseMax: REQUIRED_MIGRATION,
      requiredMax: REQUIRED_MIGRATION,
      appliedCount: 194,
      requiredCount: 194,
      checksumTracking: true,
      pending: [],
      drifted: [],
      unverified: [],
      unexpected: [],
      current: true,
    },
    requiredSeeds: {
      achievements: makeSeed('achievements'),
      content: makeSeed('content'),
      content_enrichment: makeSeed('content_enrichment'),
      memory_rooms: {
        ...makeSeed('memory_rooms', memoryChecksum),
        rowCount: MEMORY_ROOM_ROW_COUNT,
        sourceDigest: MEMORY_ROOM_SOURCE_DIGEST,
        expectedSourceDigest: MEMORY_ROOM_SOURCE_DIGEST,
      },
    },
    freePractice: {
      templatePublished: true,
      configCurrent: true,
      itemCount: FREE_PRACTICE_ITEM_IDS.length,
      uniqueCount: FREE_PRACTICE_ITEM_IDS.length,
      publishedCount: FREE_PRACTICE_ITEM_IDS.length,
      itemIds: [...FREE_PRACTICE_ITEM_IDS],
      courseIds: [...FREE_PRACTICE_COURSE_IDS],
      current: true,
    },
  };
}

test('release checks match the ordered Free Practice manifest used by the API', () => {
  const source = readFileSync(
    resolve(repoRoot, 'backend/internal/platform/database/free_practice.go'),
    'utf8',
  );
  const goList = (name) => {
    const manifest = source.match(new RegExp(String.raw`var ${name} = \[\]string\{([^}]+)\}`));
    assert.ok(manifest, `missing ${name}`);
    return [...manifest[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  };
  assert.deepEqual(FREE_PRACTICE_ITEM_IDS, goList('canonicalFreePracticeItemIDs'));
  assert.deepEqual(FREE_PRACTICE_COURSE_IDS, goList('canonicalFreePracticeCourseIDs'));
});

test('backend readiness accepts only the exact source, migration, and required seed lifecycle', () => {
  const payload = readinessPayload();
  assert.equal(validateBackendReadiness(payload, { expectedSourceSha: sourceSha }), payload);

  for (const mutate of [
    (candidate) => {
      candidate.release.buildSha = 'fedcba9876543210fedcba9876543210fedcba98';
    },
    (candidate) => {
      candidate.migration.databaseMax = '193_previous';
    },
    (candidate) => {
      candidate.requiredSeeds.content.current = false;
    },
    (candidate) => {
      candidate.requiredSeeds.content.expectedChecksum = checksum('cc');
    },
    (candidate) => {
      candidate.requiredSeeds.memory_rooms.rowCount--;
    },
    (candidate) => {
      candidate.requiredSeeds.memory_rooms.sourceDigest = 'stale';
    },
    (candidate) => {
      candidate.freePractice.current = false;
    },
    (candidate) => {
      candidate.freePracticeReferenceRequired = false;
    },
    (candidate) => {
      candidate.freePractice.itemIds[0] = 'forged-item';
    },
    (candidate) => {
      candidate.freePractice.courseIds.pop();
    },
  ]) {
    const candidate = structuredClone(payload);
    mutate(candidate);
    assert.throws(() => validateBackendReadiness(candidate, { expectedSourceSha: sourceSha }));
  }
});

test('backend readiness derives migration and Memory Room seed contracts from canonical inputs', () => {
  const moduleOrder = ['base', 'identity', 'platform', 'erp', 'billing', 'learn', 'jobs', 'collab', 'video'];
  const migrations = [];
  for (const mod of moduleOrder) {
    const dir = resolve(repoRoot, 'backend/db/migrations', mod);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)
      .map((f) => f.match(/^(\d+_[^.]+)\.sql$/)?.[1])
      .filter(Boolean)
      .sort((a, b) => Number(a.split('_', 1)[0]) - Number(b.split('_', 1)[0]) || a.localeCompare(b))) {
      migrations.push(`${mod}/${name}`);
    }
  }
  const journalDir = resolve(repoRoot, 'extensions/study-journal/backend/migrations/study_journal');
  for (const filename of readdirSync(journalDir).sort()) {
    if (/^\d+_[^.]+\.sql$/.test(filename)) {
      migrations.push(`study_journal/${filename.slice(0, -4)}`);
    }
  }
  const latestMigration = migrations.at(-1);
  const memoryRoomSeed = readFileSync(resolve(repoRoot, 'backend/db/seeds/memory_room_seed.sql'));
  const sourceDigest = memoryRoomSeed
    .toString('utf8')
    .match(/^-- .*source digest ([0-9a-f]{16})\.$/im)?.[1];

  assert.equal(REQUIRED_MIGRATION, latestMigration);
  assert.equal(MEMORY_ROOM_SOURCE_DIGEST, sourceDigest);
  assert.equal(
    MEMORY_ROOM_ROW_COUNT,
    Number(memoryRoomSeed.toString('utf8').match(/^-- Authored room specs (\d+)\.$/m)?.[1]),
  );
  assert.equal(MEMORY_ROOM_CHECKSUM, createHash('sha256').update(memoryRoomSeed).digest('hex'));
  assert.equal(MEMORY_ROOM_CHECKSUM_PREFIX, MEMORY_ROOM_CHECKSUM.slice(0, 12));
});

test('backend readiness names the missing admin session when the API hides its detail', async () => {
  const seen = [];
  await assert.rejects(
    pollBackendReadiness({
      origin: 'https://development-api.example.test',
      expectedSourceSha: sourceSha,
      timeoutMs: 1,
      retryDelayMs: 0,
      adminSession: '',
      fetchImpl: async (_url, init) => {
        seen.push(init.headers);
        return { ok: true, status: 200, json: async () => ({ status: 'ready', ok: true }) };
      },
      delayImpl: async () => {},
    }),
    /LINEAR_PAD_ADMIN_SESSION/,
  );
  assert.equal(seen[0].cookie, undefined);

  const lifecycle = await pollBackendReadiness({
    origin: 'https://development-api.example.test',
    expectedSourceSha: sourceSha,
    timeoutMs: 1_000,
    retryDelayMs: 0,
    adminSession: ' session-value ',
    fetchImpl: async (_url, init) => {
      assert.equal(init.headers.cookie, 'linear_pad_session=session-value');
      return { ok: true, status: 200, json: async () => readinessPayload() };
    },
    delayImpl: async () => {},
  });
  assert.equal(lifecycle.payload.release.buildSha, sourceSha);
});

test('backend readiness polling rejects the old release and returns the attested lifecycle', async () => {
  const oldPayload = readinessPayload();
  oldPayload.release.buildSha = 'fedcba9876543210fedcba9876543210fedcba98';
  const currentPayload = readinessPayload();
  const responses = [oldPayload, currentPayload];
  const lifecycle = await pollBackendReadiness({
    origin: 'https://development-api.example.test',
    expectedSourceSha: sourceSha,
    timeoutMs: 1_000,
    retryDelayMs: 0,
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      json: async () => responses.shift(),
    }),
    delayImpl: async () => {},
  });

  assert.equal(lifecycle.origin, 'https://development-api.example.test');
  assert.equal(lifecycle.payload.release.buildSha, sourceSha);
});
