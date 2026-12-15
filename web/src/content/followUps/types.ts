import type { RunnerCaseComparator, RunnerJsonValue } from '@/core/types';

/**
 * One case a twist is checked against. `input` uses the SAME keys as the
 * problem's own example inputs, so the learner's existing function signature
 * receives it unchanged; only the expected behaviour differs.
 */
export interface FollowUpCase {
  id: string;
  label: string;
  input: Record<string, RunnerJsonValue>;
  comparator: Exclude<RunnerCaseComparator, { kind: 'predicate' } | { kind: 'topological' }>;
}

/** The authored answer. Public by policy (migration 464): authored Learn is free. */
interface FollowUpAnswer {
  /** The key idea in one or two sentences. */
  idea: string;
  /** Short ordered steps of the approach. */
  steps: readonly string[];
  time: string;
  space: string;
}

/**
 * A twist an interviewer asks after the base problem is solved.
 *
 * `check` exists only when the twist keeps the function's name and inputs (the
 * same input keys), so the learner's edited solution can be graded on the
 * hosted runner; what it returns may change. Twists that only change
 * constraints (space, streaming) carry no check: no test can tell an O(1)-space
 * answer from an O(n) one.
 */
export interface ProblemFollowUp {
  id: string;
  question: string;
  nudge: string;
  answer: FollowUpAnswer;
  check?: {
    /** One line telling the learner what their function must now return. */
    contract: string;
    cases: readonly FollowUpCase[];
  };
}

export type FollowUpCatalog = Readonly<Record<string, readonly ProblemFollowUp[]>>;
