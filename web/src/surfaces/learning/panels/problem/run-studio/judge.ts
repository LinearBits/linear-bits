/**
 * Where a graded run's pass/fail decision is made.
 *
 * Today the only implementation compares bundled expectations in the browser, so
 * the decision is exactly as trustworthy as the bundle it reads — which is to say
 * a determined learner can forge it. The seam exists so that a server-side judge
 * can take the decision over without any caller changing: the controller asks a
 * `Judge` whether a case passed, it never compares outputs itself.
 */
import { runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import type { RunnerCase } from '@/core/types';

interface JudgeRequest {
  caseId: string;
  runnerCase: RunnerCase;
  stdout: string;
}

export interface Judge {
  /**
   * Who decided. `client-bundle` means the expectation was read from the shipped
   * bundle, so the verdict is advisory rather than attestable.
   */
  readonly authority: 'client-bundle' | 'server';
  grade(request: JudgeRequest): boolean;
}

export const bundledJudge: Judge = {
  authority: 'client-bundle',
  grade: ({ runnerCase, stdout }) => runnerCaseOutputMatches(stdout, runnerCase),
};
