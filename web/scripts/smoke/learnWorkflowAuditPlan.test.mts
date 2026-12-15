import assert from 'node:assert/strict';
import { loadAnimation } from '@linear-anim/animations';
import { adminModules } from '../../src/surfaces/platform/admin/shell/adminRegistry';
import { FREE_PRACTICE_RUNNER_CASES } from '../../src/content/_generated/freePracticeRunnerCases';
import { staticCatalog } from '../../src/content/staticCatalog';
import { FREE_PRACTICE_ITEM_IDS } from '../../src/lib/freePracticeContract';
import { buildRunnableProgram } from '../../src/lib/run/runnerHarness';
import { ADMIN_WORKFLOW_MODULES, selectRunnableCase } from './learnWorkflowAudit.lib.mjs';
import { buildReferenceDraftFixture } from './learnWorkflowReferenceFixture';
import { step as proWorkflow } from './workflow-audit/steps/pro.mjs';

await assert.rejects(
  proWorkflow.run({ identities: { pro: { is_test: false } } }),
  /disposable test profile/,
);

assert.deepEqual(
  ADMIN_WORKFLOW_MODULES.map(({ id, path }) => ({ id, path })).sort((a, b) =>
    a.id.localeCompare(b.id),
  ),
  // Pack-contributed `ext-*` consoles are audited through the Extensions inventory step.
  [
    ...adminModules
      .filter(({ id }) => !id.startsWith('ext-'))
      .map(({ id, path }) => ({ id, path })),
    { id: 'youtube', path: 'articles' },
  ].sort((a, b) => a.id.localeCompare(b.id)),
);

assert.equal(FREE_PRACTICE_ITEM_IDS.length, 24);
assert.equal(new Set(FREE_PRACTICE_ITEM_IDS).size, 24);

for (const itemId of FREE_PRACTICE_ITEM_IDS) {
  const item = staticCatalog.getItem(itemId);
  assert.ok(item?.pluginId, `${itemId}: missing plugin binding`);
  const plugin = await loadAnimation(item.pluginId);
  const selected = selectRunnableCase(itemId, plugin, FREE_PRACTICE_RUNNER_CASES[itemId]);
  const built = buildRunnableProgram(selected.source, selected.language, selected.input, itemId);
  assert.equal(built.ok, true, `${itemId}: ${built.ok ? '' : built.error}`);
  if (built.ok) {
    assert.ok(built.program.source.trim(), `${itemId}: runnable source is empty`);
  }
}

const binarySearch = await loadAnimation('binary-search');
assert.ok(binarySearch, 'binary-search: plugin failed to load');
const referenceFixture = buildReferenceDraftFixture('binary-search', binarySearch);
assert.equal(referenceFixture.language, 'java');
assert.equal(referenceFixture.identity, 'java:primary');
assert.ok(referenceFixture.reference.trim());
assert.doesNotMatch(referenceFixture.reference, /TODO: implement/);
assert.deepEqual(
  referenceFixture.storageEntries.map(([key]) => key),
  ['linear-pad:programming-language', 'linear-pad:code-variant:binary-search'],
);
const referenceStorage = new Map(referenceFixture.storageEntries);
assert.equal(
  JSON.parse(referenceStorage.get('linear-pad:programming-language') ?? 'null'),
  referenceFixture.language,
);
assert.equal(
  referenceStorage.get('linear-pad:code-variant:binary-search'),
  referenceFixture.identity,
);
assert.deepEqual(referenceFixture.draft, {
  itemId: 'binary-search',
  language: 'run-recall:java:primary',
  code: referenceFixture.reference,
});

const authoritativeFixture = buildReferenceDraftFixture('binary-search', {
  solutions: [
    {
      language: 'java',
      file: 'Solution.java',
      code: 'class Solution { int search() { return 0; } }',
      isPrimary: false,
    },
  ],
});
assert.equal(authoritativeFixture.identity, 'java:Solution.java');
assert.deepEqual(
  authoritativeFixture.storageEntries.map(([key]) => key),
  ['linear-pad:programming-language', 'linear-pad:code-variant:binary-search'],
);
assert.deepEqual(authoritativeFixture.draft, {
  itemId: 'binary-search',
  language: 'run-recall:java:Solution.java',
  code: authoritativeFixture.reference,
});

console.log('learn workflow runnable plan: 24/24 assembled');
