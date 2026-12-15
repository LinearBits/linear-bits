import type { ReferralMilestone, ReferralStatus } from '@/platform/api/referralsApi';
import { plural } from '@/lib/utils/plural';

/** What an older API (no `program` block) has always paid on both sides. */
const DEFAULT_REWARD_LABEL = 'a free week';

const DEFAULT_SHARE_MESSAGE = "I'm learning algorithms on LinearBits — here's a free week of Pro.";

export type ShareChannel = 'x' | 'linkedin' | 'whatsapp' | 'email';

function capitalize(text: string): string {
  return text ? `${text[0]!.toUpperCase()}${text.slice(1)}` : text;
}

export function refereeReward(status: ReferralStatus): string {
  return status.program?.referee_reward_label?.trim() || DEFAULT_REWARD_LABEL;
}

export function referrerReward(status: ReferralStatus): string {
  return status.program?.referrer_reward_label?.trim() || DEFAULT_REWARD_LABEL;
}

/** "A free month of LinearBits Pro" — the share subject, from the friend's reward. */
export function shareSubject(status: ReferralStatus): string {
  return `${capitalize(refereeReward(status))} of LinearBits Pro`;
}

/** True only when each referrer reward is exactly one week, so rewards count as weeks. */
export function referrerRewardIsOneWeek(status: ReferralStatus): boolean {
  return referrerReward(status) === DEFAULT_REWARD_LABEL;
}

/** "Give a free week, get a free week" — built from the operator's reward labels. */
export function referralHeadline(status: ReferralStatus): string {
  return `${capitalize(`give ${refereeReward(status)}`)}, get ${referrerReward(status)}`;
}

export function shareMessage(status: ReferralStatus): string {
  return status.program?.share_message?.trim() || DEFAULT_SHARE_MESSAGE;
}

/**
 * Plain intent links for each network: the message and the link travel as
 * query parameters, never pre-joined into the path. Email is a `mailto:` and
 * uses `encodeURIComponent`, since mail clients read `+` literally.
 */
export function shareIntentUrls(
  message: string,
  url: string,
  subject = 'A free week of LinearBits Pro',
): Record<ShareChannel, string> {
  const x = new URL('https://x.com/intent/post');
  x.searchParams.set('text', message);
  x.searchParams.set('url', url);
  const linkedin = new URL('https://www.linkedin.com/sharing/share-offsite/');
  linkedin.searchParams.set('url', url);
  const whatsapp = new URL('https://wa.me/');
  whatsapp.searchParams.set('text', `${message} ${url}`);
  const email = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    `${message}\n\n${url}`,
  )}`;
  return {
    x: x.toString(),
    linkedin: linkedin.toString(),
    whatsapp: whatsapp.toString(),
    email,
  };
}

/** Milestones in ladder order, deduped by their friend count. */
export function sortedMilestones(milestones: readonly ReferralMilestone[] | undefined) {
  const seen = new Set<number>();
  return [...(milestones ?? [])]
    .filter((m) => Number.isFinite(m.referrals) && m.referrals > 0)
    .sort((a, b) => a.referrals - b.referrals)
    .filter((m) => (seen.has(m.referrals) ? false : (seen.add(m.referrals), true)));
}

/**
 * The server's word on a milestone. It counts activated friends whose claims
 * still stand; `rewarded` also counts rewards on claims revoked since, so it
 * can only be a fallback for a server that sends no `reached`.
 */
export function milestoneReached(milestone: ReferralMilestone, rewarded: number): boolean {
  if (milestone.awarded_at != null) return true;
  if (typeof milestone.reached === 'boolean') return milestone.reached;
  return rewarded >= milestone.referrals;
}

/** "2 more friends to unlock two free weeks", or null once every step is reached. */
export function nextMilestoneLine(
  milestones: readonly ReferralMilestone[],
  rewarded: number,
): string | null {
  const next = milestones.find((m) => !milestoneReached(m, rewarded));
  if (!next) return null;
  const left = Math.max(1, next.referrals - rewarded);
  return `${left} more ${plural(left, 'friend')} to unlock ${next.reward_label}`;
}
