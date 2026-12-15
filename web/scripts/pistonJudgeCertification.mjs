// Piston-backed judge certification: runs each certified judge suite through the
// exact production judge executor (pinned runtime versions, production limits,
// Piston's own output cap and stage statuses) against a staging Piston. Local
// certification cannot see those: a suite that fits locally can still be cut
// by PISTON_OUTPUT_MAX_SIZE or killed by the sandbox's memory limit.
//
// Evidence only. It never writes the attestation, which stays bound to the
// exact local toolchains; it reports per-suite verdicts and fails the process
// on any rejected or infrastructure-faulted suite.
import { createPistonJudgeExecutor } from './judgeServer.mjs';

/** `--piston` with RUNNER_CERTIFY_PISTON_URL (+ token) selects this mode; null otherwise. */
export function pistonCertificationTarget(env, argv) {
  if (!argv.includes('--piston')) return null;
  const url = String(env.RUNNER_CERTIFY_PISTON_URL ?? '').trim();
  if (!url) throw new Error('--piston requires RUNNER_CERTIFY_PISTON_URL (a staging Piston).');
  for (const flag of [
    '--write-attestation',
    '--incremental',
    '--discovery',
    '--snippet-discovery',
  ]) {
    if (argv.includes(flag))
      throw new Error(`--piston is evidence only; it cannot run with ${flag}.`);
  }
  return {
    env: {
      CODE_RUNNER_URL: url,
      // The judge's own rule applies: https, or http only on loopback (an SSH tunnel).
      CODE_RUNNER_AUTH_TOKEN: String(env.RUNNER_CERTIFY_PISTON_TOKEN ?? '').trim(),
    },
  };
}

async function mapPool(items, concurrency, work) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const index = next;
        next += 1;
        results[index] = await work(items[index]);
      }
    }),
  );
  return results;
}

/**
 * Judge every task's source on the target Piston. A task is
 * `{ id, variantId, language, harnessSlug, source, cases: [{ input, runnerCase }] }`.
 */
export async function certifyJudgeSuitesOnPiston({
  tasks,
  target,
  harness,
  fetchImpl = globalThis.fetch,
  concurrency = 2,
}) {
  const judge = createPistonJudgeExecutor({ env: target.env, fetchImpl, harness });
  const rows = await mapPool(tasks, concurrency, async (task) => {
    const problem = {
      plugin_id: task.harnessSlug,
      cases: task.cases.map((testCase) => ({ ...testCase.runnerCase, input: testCase.input })),
    };
    const row = { problemId: task.id, variantId: task.variantId, language: task.language };
    try {
      const verdict = await judge(problem, task.language, task.source);
      return { ...row, verdict: verdict.code, passed: verdict.passed, total: verdict.total };
    } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? error.code : 'unknown';
      return {
        ...row,
        verdict: 'infrastructure',
        infrastructure: String(code),
        passed: 0,
        total: problem.cases.length,
      };
    }
  });
  const failures = rows.filter((row) => row.verdict !== 'accepted');
  return { rows, failures };
}
