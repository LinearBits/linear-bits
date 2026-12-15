/** Published content as the viewer may see it: solutions are painted per plan. */
import {
  invalidateContentProblem,
  pullContentProblemResult,
  type ApiContentProblem,
} from '../contentApi';
import {
  accountQuery,
  invalidateAccountQueries,
  platformData,
  type AccountQuery,
} from '../query/accountQuery';

/**
 * A problem's full payload (statement, solutions, quiz). The body depends on
 * what the viewer's plan and practice access unlock, so `access` (any string
 * that changes with them) is part of the key, and `attempt` lets a retry start
 * a fresh read instead of repainting the failed one. `contentApi` keeps its own
 * shared flight per problem, so this read does not forward a signal into it.
 */
export function contentProblemQuery(
  problemId: string,
  catalogItemId: string,
  access: string,
  attempt = 0,
): AccountQuery<ApiContentProblem | null> {
  return accountQuery(
    ['learning', 'content-problem', problemId, catalogItemId, access, attempt],
    () => platformData(pullContentProblemResult(problemId, catalogItemId || undefined)),
  );
}

/** Read a problem's payload again everywhere it is shown (it changed on the server). */
export function refreshContentProblem(problemId: string): Promise<void> {
  invalidateContentProblem(problemId);
  return invalidateAccountQueries(['learning', 'content-problem', problemId]);
}
