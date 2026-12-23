/**
 * Mirror of the `code_runner` release flag for `runCode`.
 *
 * Every execution path — Run Studio, lesson snippets, Quick Scratch, board run
 * bars, debug traces — funnels through `runCode`, which runs outside React, so
 * SiteConfigProvider publishes the resolved flag onto `AppRuntime` (see
 * `shell/config/flagMirrors.ts`). Checking at that one chokepoint is what makes
 * the switch cover browser-worker runs too: the API's run-token refusal only
 * stops the sandbox, and JavaScript never asks for a token on a plain run.
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { DEFAULT_FEATURE_FLAGS } from '@/lib/siteConfig';

interface CodeRunnerGateState {
  enabled: boolean;
}

const CODE_RUNNER_GATE_TOKEN = createRuntimeToken<CodeRunnerGateState>('lib/run/codeRunnerGate');

function codeRunnerState(runtime: AppRuntime): CodeRunnerGateState {
  return runtime.get(CODE_RUNNER_GATE_TOKEN, () => ({
    enabled: DEFAULT_FEATURE_FLAGS.code_runner,
  }));
}

export const CODE_RUNNER_PAUSED_MESSAGE =
  'Code execution is paused for maintenance. Your code is safe; try again shortly.';

export function setCodeRunnerEnabled(
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  codeRunnerState(runtime).enabled = enabled;
}

export function isCodeRunnerEnabled(runtime: AppRuntime = currentAppRuntime()): boolean {
  return codeRunnerState(runtime).enabled;
}
