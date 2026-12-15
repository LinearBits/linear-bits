/**
 * An alternate solution's replay is addressed as `<problemId>--<approachId>`
 * (`prep-arrays-two-sum--brute-force-pairs`). No approach id holds a double
 * hyphen, but a problem id can end in one (`imp-79-…-minimize-sum-`, giving
 * `…-sum---two-pointer-…`), so the split is at the LAST double hyphen.
 */
export const ALTERNATIVE_ANIMATION_SEPARATOR = '--';

export function alternativeAnimationId(problemId: string, approachId: string): string {
  return `${problemId}${ALTERNATIVE_ANIMATION_SEPARATOR}${approachId}`;
}

export function splitAlternativeAnimationId(
  id: string,
): { problemId: string; approachId: string } | null {
  const at = id.lastIndexOf(ALTERNATIVE_ANIMATION_SEPARATOR);
  if (at <= 0) return null;
  const problemId = id.slice(0, at);
  const approachId = id.slice(at + ALTERNATIVE_ANIMATION_SEPARATOR.length);
  return approachId ? { problemId, approachId } : null;
}
