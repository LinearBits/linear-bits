/**
 * Derived, display-only insights over certification standing: which track is
 * up next, the cheapest remaining step toward it, filter buckets for the hub,
 * and share links for a claimed award. Pure functions so the page stays thin.
 */
import type { Credential } from '@linearbits/shared/api/credentialsApi';
import { absoluteVerifyUrl } from '@linearbits/shared/api/appLinks';
import { SITE_NAME } from '@/lib/seo/site';
import { countLabel } from '@/lib/utils/plural';
import type {
  CertificationRequirement,
  CertificationStatus,
  RequirementStatus,
} from '@/store/persistence/certifications';

export type TrackState = 'claimed' | 'ready' | 'in_progress' | 'locked' | 'revoked';

export type TrackFilter = 'all' | 'in_progress' | 'not_started' | 'ready' | 'claimed' | 'revoked';

export const TRACK_FILTERS: readonly { id: TrackFilter; label: string }[] = [
  { id: 'all', label: 'All tracks' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'not_started', label: 'Not started' },
  { id: 'ready', label: 'Ready to claim' },
  { id: 'claimed', label: 'Claimed' },
  { id: 'revoked', label: 'Revoked' },
];

export function trackState(
  status: CertificationStatus,
  claimedById: Record<string, Credential>,
): TrackState {
  if (claimedById[status.id]) return 'claimed';
  if (status.revoked) return 'revoked';
  if (status.eligible) return 'ready';
  if (status.completion > 0) return 'in_progress';
  return 'locked';
}

export function matchesFilter(state: TrackState, filter: TrackFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'in_progress':
      return state === 'in_progress';
    case 'not_started':
      return state === 'locked';
    case 'ready':
      return state === 'ready';
    case 'claimed':
      return state === 'claimed';
    case 'revoked':
      return state === 'revoked';
  }
}

export function filterCounts(
  statuses: readonly CertificationStatus[],
  claimedById: Record<string, Credential>,
): Record<TrackFilter, number> {
  const counts: Record<TrackFilter, number> = {
    all: 0,
    in_progress: 0,
    not_started: 0,
    ready: 0,
    claimed: 0,
    revoked: 0,
  };
  for (const status of statuses) {
    const state = trackState(status, claimedById);
    for (const filter of TRACK_FILTERS) {
      if (matchesFilter(state, filter.id)) counts[filter.id] += 1;
    }
  }
  return counts;
}

/** Short noun for the unit a requirement counts, for "3 more problems" copy. */
function requirementUnit(kind: CertificationRequirement['kind']): [string, string] {
  switch (kind) {
    case 'problems_solved':
      return ['problem', 'problems'];
    case 'courses_completed':
      return ['course', 'courses'];
    case 'day_streak':
      return ['streak day', 'streak days'];
    case 'daily_challenges':
      return ['daily challenge', 'daily challenges'];
    case 'review_reps':
      return ['spaced review', 'spaced reviews'];
  }
}

/** Where the evidence for a requirement comes from, for the "what counts" hint. */
export function requirementEvidence(kind: CertificationRequirement['kind']): string {
  switch (kind) {
    case 'problems_solved':
      return 'A problem counts when its verified run passes every canonical test.';
    case 'courses_completed':
      return 'A course counts when every required item in it is finished.';
    case 'day_streak':
      return 'Your longest streak of recorded study days counts.';
    case 'daily_challenges':
      return 'Each finished daily challenge counts once, on the day you finish it.';
    case 'review_reps':
      return 'Graded spaced reviews count across all problems.';
  }
}

export interface NextStep {
  requirement: RequirementStatus;
  remaining: number;
  /** e.g. "3 more problems" */
  label: string;
}

/** The unmet requirement with the smallest absolute gap, or null when all met. */
export function nextStep(status: CertificationStatus): NextStep | null {
  let best: NextStep | null = null;
  for (const requirement of status.statuses) {
    if (requirement.met) continue;
    const remaining = Math.max(0, requirement.target - requirement.progress);
    if (best && remaining >= best.remaining) continue;
    const [one, many] = requirementUnit(requirement.requirement.kind);
    best = { requirement, remaining, label: `${remaining} more ${remaining === 1 ? one : many}` };
  }
  return best;
}

export function remainingLabel(requirement: RequirementStatus): string {
  const remaining = Math.max(0, requirement.target - requirement.progress);
  const [one, many] = requirementUnit(requirement.requirement.kind);
  return `${countLabel(remaining, one, many)} to go`;
}

/** Every requirement kind that appears in the catalog, in first-seen order. */
export function requirementKinds(
  statuses: readonly CertificationStatus[],
): CertificationRequirement['kind'][] {
  const kinds: CertificationRequirement['kind'][] = [];
  for (const status of statuses) {
    for (const requirement of status.requirements) {
      if (!kinds.includes(requirement.kind)) kinds.push(requirement.kind);
    }
  }
  return kinds;
}

export function requirementKindTitle(kind: CertificationRequirement['kind']): string {
  switch (kind) {
    case 'problems_solved':
      return 'Problems solved';
    case 'courses_completed':
      return 'Courses completed';
    case 'day_streak':
      return 'Best day streak';
    case 'daily_challenges':
      return 'Daily challenges';
    case 'review_reps':
      return 'Spaced reviews';
  }
}

/** Target for a kind within a track, or null when the track has no such rule. */
export function requirementTargetFor(
  status: CertificationStatus,
  kind: CertificationRequirement['kind'],
): number | null {
  const found = status.statuses.find((s) => s.requirement.kind === kind);
  return found ? found.target : null;
}

export interface ShareLinks {
  verifyUrl: string;
  linkedInAddToProfile: string;
  linkedInFeedShare: string;
  xPost: string;
  mailto: string;
}

/** Share targets for a claimed award. The verify URL is the only identity we expose. */
export function shareLinks(status: CertificationStatus, credential: Credential): ShareLinks {
  const verifyUrl = absoluteVerifyUrl(credential.publicSlug);
  const issued = new Date(credential.issuedAt);
  const linkedIn = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: `${status.title} — ${SITE_NAME}`,
    organizationName: SITE_NAME,
    certUrl: verifyUrl,
    certId: credential.publicSlug,
  });
  if (!Number.isNaN(issued.getTime())) {
    linkedIn.set('issueYear', String(issued.getUTCFullYear()));
    linkedIn.set('issueMonth', String(issued.getUTCMonth() + 1));
  }
  const text = `I earned the ${status.title} award on ${SITE_NAME}. Verify it here:`;
  return {
    verifyUrl,
    linkedInAddToProfile: `https://www.linkedin.com/profile/add?${linkedIn.toString()}`,
    linkedInFeedShare: `https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: verifyUrl }).toString()}`,
    xPost: `https://x.com/intent/post?${new URLSearchParams({ text, url: verifyUrl }).toString()}`,
    mailto: `mailto:?${new URLSearchParams({
      subject: `${status.title} — verified award`,
      body: `${text} ${verifyUrl}`,
    })
      .toString()
      .replace(/\+/g, '%20')}`,
  };
}

export function formatIssuedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

/** Deterministic verification fingerprint for certificate preview and linking. */
export function generateVerificationHash(slug: string, issuedAt: string): string {
  let hash = 0x811c9dc5;
  const input = `${slug}:${issuedAt}:linearbits-cert`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const hex = hash.toString(16).padStart(8, '0').toUpperCase();
  return `0x${hex}`;
}
