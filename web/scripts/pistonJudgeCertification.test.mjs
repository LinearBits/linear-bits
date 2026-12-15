import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  certifyJudgeSuitesOnPiston,
  pistonCertificationTarget,
} from './pistonJudgeCertification.mjs';
import * as harness from '../server/judge/generated/judge-harness.mjs';

const MARK = '<<<LB_RUNNER_CASE:';

test('selects Piston certification only with --piston and a staging URL, never with attestation', () => {
  assert.equal(pistonCertificationTarget({}, ['node', 'x']), null);
  assert.throws(() => pistonCertificationTarget({}, ['--piston']), /RUNNER_CERTIFY_PISTON_URL/);
  assert.throws(
    () =>
      pistonCertificationTarget({ RUNNER_CERTIFY_PISTON_URL: 'https://piston.staging' }, [
        '--piston',
        '--write-attestation',
      ]),
    /evidence only/,
  );
  assert.deepEqual(
    pistonCertificationTarget(
      {
        RUNNER_CERTIFY_PISTON_URL: 'https://piston.staging/api/v2',
        RUNNER_CERTIFY_PISTON_TOKEN: 't',
      },
      ['--piston'],
    ),
    { env: { CODE_RUNNER_URL: 'https://piston.staging/api/v2', CODE_RUNNER_AUTH_TOKEN: 't' } },
  );
});

test('judges each suite through the production executor with pinned versions and reports faults', async () => {
  const requests = [];
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    requests.push({ url: String(url), auth: init.headers.Authorization, version: body.version });
    if (requests.length === 1) {
      return new Response(
        JSON.stringify({
          run: { code: null, signal: 'SIGKILL', status: 'OL', stdout: '', stderr: '' },
        }),
        { status: 200 },
      );
    }
    const mark = body.files[0].content.match(/<<<LB_RUNNER_CASE_[0-9a-f]{32}:/)?.[0] ?? MARK;
    const stdout = `${mark}0:BEGIN>>>\n3\n${mark}0:END>>>\n`;
    return new Response(JSON.stringify({ run: { code: 0, signal: null, stdout, stderr: '' } }), {
      status: 200,
    });
  };
  const task = (language) => ({
    id: 'two-sum',
    variantId: `${language}:primary`,
    language,
    harnessSlug: 'two-sum',
    source:
      language === 'go'
        ? 'package main\nfunc twoSum(nums []int, target int) int { return 3 }\n'
        : 'def two_sum(nums, target):\n    return 3\n',
    cases: [
      {
        input: { nums: [1, 2], target: 3 },
        runnerCase: { id: 'c1', comparator: { kind: 'exact', expected: 3 } },
      },
    ],
  });
  const target = pistonCertificationTarget(
    {
      RUNNER_CERTIFY_PISTON_URL: 'https://piston.staging/api/v2',
      RUNNER_CERTIFY_PISTON_TOKEN: 'tok',
    },
    ['--piston'],
  );
  const { rows, failures } = await certifyJudgeSuitesOnPiston({
    tasks: [task('python'), task('python')],
    target,
    harness,
    fetchImpl,
    concurrency: 1,
  });
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1], {
    problemId: 'two-sum',
    variantId: 'python:primary',
    language: 'python',
    verdict: 'accepted',
    passed: 1,
    total: 1,
  });
  assert.equal(failures.length, 1);
  assert.equal(failures[0].verdict, 'infrastructure');
  assert.equal(failures[0].infrastructure, 'runner-output-limit');
  assert.equal(requests[0].url, 'https://piston.staging/api/v2/execute');
  assert.equal(requests[0].auth, 'Bearer tok');
  assert.equal(requests[0].version, '3.12.0');
});
