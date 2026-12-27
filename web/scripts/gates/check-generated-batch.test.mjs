import test from 'node:test';
import assert from 'node:assert/strict';
import { GENERATED_ARTIFACTS } from './generated.manifest.mjs';
import { isPlainViteNodeEntry, parseBatchArgs, selectArtifacts } from './check-generated-batch.mjs';

test('batch runner selects every gated artifact by default and respects --only/--skip', () => {
  const gated = GENERATED_ARTIFACTS.filter((a) => a.gated);
  assert.deepEqual(selectArtifacts(GENERATED_ARTIFACTS), gated);
  assert.deepEqual(
    selectArtifacts(GENERATED_ARTIFACTS, { only: ['themes', 'check-content-sql'] }).map(
      (a) => a.id,
    ),
    ['themes', 'content-sql'],
  );
  assert.equal(
    selectArtifacts(GENERATED_ARTIFACTS, { skip: ['api-types'] }).some((a) => a.id === 'api-types'),
    false,
  );
  assert.throws(() => selectArtifacts(GENERATED_ARTIFACTS, { only: ['does-not-exist'] }));
});

test('plain vite-node classification isolates custom env, runnerArgs, prelude, and node entries', () => {
  const byId = new Map(GENERATED_ARTIFACTS.map((a) => [a.id, a]));
  assert.equal(isPlainViteNodeEntry(byId.get('problem-briefs')), true);
  assert.equal(isPlainViteNodeEntry(byId.get('themes')), false);
  assert.equal(isPlainViteNodeEntry(byId.get('plugin-meta')), false);
  assert.equal(isPlainViteNodeEntry(byId.get('company-interviews')), false);
  assert.equal(isPlainViteNodeEntry(byId.get('pack-catalog')), false);
  assert.equal(isPlainViteNodeEntry(byId.get('depth-rooms')), false);
});

test('parseBatchArgs parses lists, flags, and rejects invalid concurrency', () => {
  assert.deepEqual(
    parseBatchArgs(['--only=a,b', '--skip=c', '--content-synced', '--list', '--concurrency=2']),
    { only: ['a', 'b'], skip: ['c'], contentSynced: true, list: true, concurrency: 2 },
  );
  assert.throws(() => parseBatchArgs(['--concurrency=0']));
});
