import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  PISTON_RUNTIME_VERSIONS,
  classifyPistonStage,
  pistonRuntimeVersion,
  sandboxConcurrency,
} from './sandboxPolicy.mjs';

describe('sandbox policy', () => {
  it('pins exactly the runtimes the production Piston image installs', () => {
    const pinned = Object.fromEntries(
      readFileSync(
        new URL('../../../linear-services/piston/runtime-versions.env', import.meta.url),
        'utf8',
      )
        .split('\n')
        .map((line) => /^PISTON_([A-Z]+)_VERSION=(.+)$/.exec(line.trim()))
        .filter(Boolean)
        .map(([, language, version]) => [language.toLowerCase(), version]),
    );
    assert.deepEqual(PISTON_RUNTIME_VERSIONS, pinned);
    assert.equal(pistonRuntimeVersion('python'), '3.12.0');
    assert.equal(
      pistonRuntimeVersion('python', { CODE_RUNNER_PIN_RUNTIME_VERSIONS: 'false' }),
      '*',
    );
  });

  it('sizes sandbox concurrency to the Piston host vCPUs unless overridden', () => {
    assert.equal(sandboxConcurrency({}), 2);
    assert.equal(sandboxConcurrency({ CODE_RUNNER_VCPUS: '4' }), 4);
    assert.equal(
      sandboxConcurrency({ CODE_RUNNER_VCPUS: '4', CODE_RUNNER_MAX_CONCURRENT: '3' }),
      3,
    );
  });

  it('separates learner verdicts from sandbox faults', () => {
    assert.equal(classifyPistonStage({ code: 0, signal: null, status: null }), 'ok');
    assert.equal(classifyPistonStage({ code: 1, signal: null, status: 'RE' }), 'nonzero-exit');
    assert.equal(classifyPistonStage({ code: null, signal: 'SIGKILL', status: 'TO' }), 'timeout');
    assert.equal(
      classifyPistonStage({ code: null, signal: 'SIGKILL', status: 'SG' }),
      'resource-kill',
    );
    assert.equal(classifyPistonStage({ code: null, signal: 'SIGSEGV', status: 'SG' }), 'crash');
    assert.equal(classifyPistonStage({ code: 0, signal: null, status: 'OL' }), 'output-limit');
    assert.equal(classifyPistonStage({ code: null, signal: null, status: 'XX' }), 'infrastructure');
    assert.equal(classifyPistonStage(undefined), 'infrastructure');
    // An older Piston without `status`: its signal alone decides, as before.
    assert.equal(classifyPistonStage({ code: null, signal: 'SIGKILL' }), 'timeout');
  });
});
