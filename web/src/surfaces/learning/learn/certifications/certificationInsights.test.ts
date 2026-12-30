import { describe, expect, it, vi } from 'vitest';
import type { Credential } from '@linearbits/shared/api/credentialsApi';
import { CERTIFICATION_RULES, certificationStatuses } from '@/store/persistence/certifications';
import {
  filterCounts,
  generateVerificationHash,
  matchesFilter,
  nextStep,
  remainingLabel,
  requirementKinds,
  requirementTargetFor,
  shareLinks,
  trackState,
} from './certificationInsights';

vi.mock('@linearbits/shared/api/appLinks', () => ({
  absoluteVerifyUrl: (slug: string) => `https://example.test/verify/${slug}`,
}));

const signals = {
  solvedIds: Array.from({ length: 22 }, (_, i) => `p${i}`),
  reviewReps: { a: 3, b: 4 },
  bestDayStreak: 2,
  completedDailyDates: [],
  completedCourseIds: [],
};

const statuses = certificationStatuses(signals, CERTIFICATION_RULES);
const [foundations, practitioner, master] = statuses as [
  (typeof statuses)[number],
  (typeof statuses)[number],
  (typeof statuses)[number],
];

const cred: Credential = {
  id: 'c',
  profileId: 'p',
  subjectKind: 'certification',
  subjectId: 'dsa-foundations',
  contentVersion: '2026.08',
  status: 'issued',
  publicSlug: 'slug-1',
  verifyPath: '/verify/slug-1',
  signingKeyId: 'k',
  issuedAt: '2026-08-09T10:00:00Z',
};

describe('certificationInsights', () => {
  it('picks the cheapest unmet requirement as the next step', () => {
    const step = nextStep(foundations);
    expect(step?.requirement.requirement.kind).toBe('courses_completed');
    expect(step?.label).toBe('1 more course');
    expect(remainingLabel(foundations.statuses[0]!)).toBe('3 problems to go');
  });

  it('returns null when every requirement is met', () => {
    const done = certificationStatuses(
      {
        ...signals,
        solvedIds: Array.from({ length: 25 }, (_, i) => `p${i}`),
        completedCourseIds: ['c1'],
      },
      CERTIFICATION_RULES,
    )[0]!;
    expect(nextStep(done)).toBeNull();
  });

  it('derives track state and filter buckets', () => {
    expect(trackState(foundations, {})).toBe('in_progress');
    expect(trackState(foundations, { 'dsa-foundations': cred })).toBe('claimed');
    expect(matchesFilter('locked', 'in_progress')).toBe(false);
    expect(matchesFilter('locked', 'not_started')).toBe(true);
    expect(matchesFilter('claimed', 'ready')).toBe(false);
    const counts = filterCounts(statuses, { 'dsa-foundations': cred });
    expect(counts).toEqual({
      all: 3,
      in_progress: 2,
      not_started: 0,
      ready: 0,
      claimed: 1,
      revoked: 0,
    });
  });

  it('lists requirement kinds in catalog order with per-track targets', () => {
    expect(requirementKinds(statuses)).toEqual([
      'problems_solved',
      'courses_completed',
      'day_streak',
      'daily_challenges',
      'review_reps',
    ]);
    expect(requirementTargetFor(practitioner, 'day_streak')).toBe(7);
    expect(requirementTargetFor(foundations, 'review_reps')).toBeNull();
    expect(requirementTargetFor(master, 'review_reps')).toBe(100);
  });

  it('builds share links around the public verify URL only', () => {
    const links = shareLinks(foundations, cred);
    expect(links.verifyUrl).toBe('https://example.test/verify/slug-1');
    const linkedIn = new URL(links.linkedInAddToProfile);
    expect(linkedIn.hostname).toBe('www.linkedin.com');
    expect(linkedIn.searchParams.get('certUrl')).toBe(links.verifyUrl);
    expect(linkedIn.searchParams.get('issueYear')).toBe('2026');
    expect(linkedIn.searchParams.get('issueMonth')).toBe('8');
    expect(linkedIn.searchParams.get('name')).toContain('DSA Foundations');
    expect(links.linkedInFeedShare).toContain('linkedin.com/sharing/share-offsite');
    expect(new URL(links.xPost).searchParams.get('url')).toBe(links.verifyUrl);
    expect(links.mailto.startsWith('mailto:?')).toBe(true);
    expect(links.mailto).not.toContain('+');
  });

  it('generates a deterministic hex verification hash', () => {
    const hash1 = generateVerificationHash('test-slug-1', '2026-08-15T00:00:00.000Z');
    const hash2 = generateVerificationHash('test-slug-1', '2026-08-15T00:00:00.000Z');
    const hash3 = generateVerificationHash('test-slug-2', '2026-08-15T00:00:00.000Z');

    expect(hash1).toBe(hash2);
    expect(hash1).not.toBe(hash3);
    expect(hash1.startsWith('0x')).toBe(true);
    expect(hash1.length).toBe(10);
  });
});
