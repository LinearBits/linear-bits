import { PACK_PROBLEM_SUMMARY } from '@/lib/_generated/catalogBoot';
import { hasOwn } from '@/lib/runtime/hasOwn';

/** The course practice adapter publishes one text transcript. Other string
 * arguments (including custom JSON cases) still use the normal harness. */
export function coursePracticeStdin(problemId: string, caseId: string, input: unknown) {
  return caseId === 'example' &&
    typeof input === 'string' &&
    hasOwn(PACK_PROBLEM_SUMMARY, problemId)
    ? input
    : undefined;
}
