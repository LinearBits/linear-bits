/** A learner's recorded view of a problem's reference solutions. */
import { pullProblemSolutions, type ProblemSolutionsView } from '../contentApi';
import { accountQuery, platformData, type AccountQuery } from '../query/accountQuery';

/** Kept for the session: once recorded, reopening the reference asks nothing again. */
export function solutionViewQuery(
  problemId: string,
  itemId: string,
): AccountQuery<ProblemSolutionsView | null> {
  return accountQuery(
    ['learning', 'solution-view', problemId, itemId],
    (signal) => platformData(pullProblemSolutions(problemId, itemId, signal)),
    { staleTime: Infinity },
  );
}
