import type { RunChallengeReleaseResponse } from '@/platform/api/trustedRunModels';

export const CONTENT_VERSION_STALE_COPY =
  'This problem was updated since you opened it, so it has been reloaded. Check the statement and tests, then submit again. Nothing was charged.';

export function verifiedSolveMessage(replayed: boolean, assisted: boolean): string {
  const saved = replayed
    ? 'Solve verified. This result was already accepted by My Learning.'
    : 'Solve verified and added to My Learning.';
  return assisted
    ? `${saved} It is marked assisted because you viewed the reference solution first: the problem counts as complete, but this pass does not count toward certifications.`
    : saved;
}

/**
 * What a learner reads after the judge refused a submit without judging it.
 * `release` is the server's answer to handing the challenge back, or null when
 * that call failed and the charge is unknown.
 */
export function judgeRefusalMessage(
  code: string,
  release: RunChallengeReleaseResponse | null,
  retryAfterSeconds?: number,
): string {
  const wait = release?.retryAfterSeconds ?? retryAfterSeconds;
  const refusal =
    code === 'judge-busy'
      ? `Secure verification is busy right now. Submit again ${wait ? `in about ${wait} seconds` : 'in a moment'} to record the pass in My Learning.`
      : code === 'content-version-uncertified'
        ? 'Secure verification has not certified this version of the problem yet, so My Learning was not updated.'
        : 'Secure verification is unavailable right now. This pass stays local-only and My Learning was not updated.';
  if (release?.released) return `${refusal} This submit was not charged.`;
  if (release?.reason === 'daily-limit') {
    return `${refusal} This submit still counts against your allowance: today's refunds for verification outages are used up.`;
  }
  return refusal;
}
