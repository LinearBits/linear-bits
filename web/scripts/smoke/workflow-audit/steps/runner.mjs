import { randomBytes } from 'node:crypto';
import { loadAnimation } from '@linear-anim/animations';
import { FREE_PRACTICE_RUNNER_CASES } from '../../../../src/content/_generated/freePracticeRunnerCases.ts';
import { staticCatalog } from '../../../../src/content/staticCatalog.ts';
import { FREE_PRACTICE_ITEM_IDS } from '../../../../src/lib/freePracticeContract.ts';
import { parsePistonResponse, pistonFileName } from '../../../../src/lib/run/pistonRunner.ts';
import { buildRunnableProgram } from '../../../../src/lib/run/runnerHarness.ts';
import { runnerCaseOutputMatches } from '../../../../src/lib/run/runnerOutputMatch.ts';
import { selectRunnableCase } from '../../learnWorkflowAudit.lib.mjs';

/**
 * Execute real code: four languages end to end, then every Free runnable
 * problem through the same path the product uses.
 *
 * This is the most expensive step in the sweep — 28 sandboxed executions, each
 * paid for with its own single-use run token — which is exactly why it is worth
 * being able to run on its own.
 */
export const step = {
  id: 'runner',
  label: 'Go, Python, Java, TypeScript, and all 24 Free runnable problems',
  needs: [],
  async run(ctx) {
    await verifyRunnerAndFreePractice(ctx);
    return '28 authenticated executions';
  },
};

/**
 * Buys ONE run token the way the product does.
 *
 * The hub's own `/__runner/token` is retired — it has no session, so a mint
 * there was free sandbox time for anyone who could load the page — and tokens
 * now come from the API, which holds the session and the wallet. A token is
 * also single-use at the proxy, so this is called per execution rather than
 * once for the whole sweep; the 'pro' account is unlimited, so the sweep costs
 * nothing.
 */
async function mintRunnerToken({ apiRequest, responseSummary }) {
  const nonce = randomBytes(16).toString('hex');
  const result = await apiRequest('pro', '/api/learning/run-token', {
    method: 'POST',
    body: { action: 'run', nonce },
  });
  if (!result.body?.token) {
    throw new Error(`run-token answered without a token${responseSummary(result.body, '')}`);
  }
  return result.body.token;
}

async function executeRunner(
  { apiRequest, config, endpoint, request, responseSummary },
  language,
  source,
  stdin = '',
) {
  const token = await mintRunnerToken({ apiRequest, responseSummary });
  const result = await request(endpoint(config.appUrl, '/__runner/api/v2/execute'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: config.appUrl.origin,
      'Sec-Fetch-Site': 'same-origin',
      'X-Run-Token': token,
    },
    body: JSON.stringify({
      language,
      version: '*',
      files: [{ name: pistonFileName(language, source), content: source }],
      stdin,
      args: [],
      compile_timeout: 8_000,
      run_timeout: 3_000,
      compile_memory_limit: 512 * 1024 * 1024,
      run_memory_limit: 128 * 1024 * 1024,
    }),
  });
  if (result.status !== 200) {
    const rateHint =
      result.status === 429 ? ' (local runner limit must allow at least 29 runs)' : '';
    throw new Error(
      `execute answered HTTP ${result.status}${rateHint}${responseSummary(result.body, result.text)}`,
    );
  }
  const parsed = parsePistonResponse(result.body, 0);
  if (!parsed.ok) {
    throw new Error(
      `runner failed (${language}): ${(parsed.error || parsed.stderr || 'non-zero exit').slice(0, 240)}`,
    );
  }
  return parsed;
}

async function verifyRunnerAndFreePractice(ctx) {
  const languageCases = [
    ['go', 'package main\nimport "fmt"\nfunc main(){fmt.Println("workflow-go")}\n', 'workflow-go'],
    ['python', 'print("workflow-python")\n', 'workflow-python'],
    [
      'java',
      'public class Main { public static void main(String[] args) { System.out.println("workflow-java"); } }\n',
      'workflow-java',
    ],
    ['typescript', 'console.log("workflow-typescript")\n', 'workflow-typescript'],
  ];
  for (const [language, source, marker] of languageCases) {
    const result = await executeRunner(ctx, language, source);
    if (!result.stdout.includes(marker)) throw new Error(`${language} runner output did not match`);
  }

  if (FREE_PRACTICE_ITEM_IDS.length !== 24 || new Set(FREE_PRACTICE_ITEM_IDS).size !== 24) {
    throw new Error(
      `Free Practice contract has ${FREE_PRACTICE_ITEM_IDS.length} entries, expected 24`,
    );
  }
  for (const itemId of FREE_PRACTICE_ITEM_IDS) {
    const item = staticCatalog.getItem(itemId);
    if (!item?.pluginId) throw new Error(`${itemId}: catalog item has no animation binding`);
    const plugin = await loadAnimation(item.pluginId);
    const selected = selectRunnableCase(itemId, plugin, FREE_PRACTICE_RUNNER_CASES[itemId]);
    const built = buildRunnableProgram(selected.source, selected.language, selected.input, itemId);
    if (!built.ok) throw new Error(`${itemId}: ${built.error}`);
    const result = await executeRunner(
      ctx,
      selected.language,
      built.program.source,
      built.program.stdin,
    );
    if (!runnerCaseOutputMatches(result.stdout, selected.runnerCase)) {
      throw new Error(`${itemId}: canonical runner output did not match ${selected.runnerCase.id}`);
    }
  }
}
