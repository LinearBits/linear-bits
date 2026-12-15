/**
 * Mirror of the `code_runner` release flag for `runCode`.
 *
 * Every execution path — Run Studio, lesson snippets, Quick Scratch, board run
 * bars, debug traces — funnels through `runCode`, which runs outside React, so
 * SiteConfigProvider publishes the resolved flag here (see
 * `shell/config/flagMirrors.ts`). Checking at that one chokepoint is what makes
 * the switch cover browser-worker runs too: the API's run-token refusal only
 * stops the sandbox, and JavaScript never asks for a token on a plain run.
 */
import { DEFAULT_FEATURE_FLAGS } from '@/lib/siteConfig';

let codeRunnerEnabled = DEFAULT_FEATURE_FLAGS.code_runner;

export const CODE_RUNNER_PAUSED_MESSAGE =
  'Code execution is paused for maintenance. Your code is safe; try again shortly.';

export function setCodeRunnerEnabled(enabled: boolean): void {
  codeRunnerEnabled = enabled;
}

export function isCodeRunnerEnabled(): boolean {
  return codeRunnerEnabled;
}
