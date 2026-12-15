import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { afterEach, describe, it } from 'node:test';
import { assertJudgeSecretsAbsentFromBrowser } from './check-judge-bundle.mjs';
import { buildHarnessInMemory, verifyHarnessFreshness } from '../../server/judge/harnessBundle.mjs';

const created = [];

function fixture(browserText) {
  const root = mkdtempSync(join(tmpdir(), 'linear-learn-judge-scan-'));
  created.push(root);
  const distDir = join(root, 'dist');
  mkdirSync(distDir);
  writeFileSync(join(distDir, 'app.js'), browserText);
  const bundlePath = join(root, 'judge-bundle.json');
  const hiddenPath = join(root, 'judge-hidden.json');
  const hiddenText = JSON.stringify({
    schema_version: 1,
    kind: 'linear-learn-judge-hidden',
    policy: 'canonical-v2',
    problems: {
      sample: [
        {
          id: 'judge-hidden-random-1',
          input: { nums: [9137, 4411, 7720, 1984, 6612, 3301, 5507, 8849, 2266] },
          comparator: { kind: 'exact', expected: 1 },
        },
      ],
    },
  });
  writeFileSync(hiddenPath, hiddenText);
  writeFileSync(
    bundlePath,
    JSON.stringify({
      schema_version: 2,
      policy: 'canonical-v2',
      hidden: {
        sha256: createHash('sha256').update(hiddenText).digest('hex'),
        problems: ['sample'],
        cases: 1,
      },
      problems: {
        sample: {
          problem_id: 'sample',
          cases: [{ id: 'public-a', visibility: 'public' }],
        },
      },
    }),
  );
  return { distDir, bundlePath, hiddenPath };
}

afterEach(async () => {
  const { rm } = await import('node:fs/promises');
  await Promise.all(created.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe('browser judge secrecy scan', () => {
  it('accepts a browser build containing only public support metadata', () => {
    const paths = fixture(
      'const support={sample:{contentVersion:"1",languages:["go"]}}; // held-out-only',
    );
    assert.deepEqual(assertJudgeSecretsAbsentFromBrowser(paths), {
      files: 1,
      hiddenStatus: 'ok',
      hiddenSentinels: 1,
    });
  });

  it('fails when a hidden id or server artifact reaches dist', () => {
    const hidden = fixture('const leaked={"nums":[9137,4411,7720,1984,6612,3301,5507,8849,2266]}');
    assert.throws(
      () => assertJudgeSecretsAbsentFromBrowser(hidden),
      /Hidden judge case input leaked/,
    );

    const hiddenBundle = fixture('safe');
    writeFileSync(join(hiddenBundle.distDir, 'judge-hidden.json'), '{}');
    assert.throws(() => assertJudgeSecretsAbsentFromBrowser(hiddenBundle), /artifacts leaked/);

    const artifact = fixture('safe');
    writeFileSync(join(artifact.distDir, 'judge-bundle.json'), '{}');
    assert.throws(() => assertJudgeSecretsAbsentFromBrowser(artifact), /artifacts leaked/);

    const support = fixture('safe');
    writeFileSync(join(support.distDir, 'runner-support.json'), '{}');
    assert.throws(() => assertJudgeSecretsAbsentFromBrowser(support), /artifacts leaked/);
  });

  it('verifies judge-harness.mjs byte-for-byte against current harness sources', async () => {
    const root = mkdtempSync(join(tmpdir(), 'linear-learn-judge-harness-'));
    created.push(root);
    const entryPath = join(root, 'entry.ts');
    writeFileSync(
      entryPath,
      'export const buildRunnableSuiteProgram = () => 1;\nexport const splitSuiteOutcomes = () => [];\nexport const runnerCaseOutputMatches = () => true;\n',
    );
    const built = await buildHarnessInMemory({ appRoot: root, harnessEntry: entryPath });
    const harnessPath = join(root, 'judge-harness.mjs');
    writeFileSync(harnessPath, built.code, 'utf8');

    const verified = await verifyHarnessFreshness({
      harnessPath,
      appRoot: root,
      harnessEntry: entryPath,
    });
    assert.ok(verified.bytes > 0);

    // Mutate source while keeping exported symbol names intact in stale output: must reject!
    writeFileSync(
      entryPath,
      'export const buildRunnableSuiteProgram = () => 2;\nexport const splitSuiteOutcomes = () => [];\nexport const runnerCaseOutputMatches = () => true;\n',
    );
    await assert.rejects(
      verifyHarnessFreshness({ harnessPath, appRoot: root, harnessEntry: entryPath }),
      /judge-harness\.mjs is stale/,
    );
  });
});
