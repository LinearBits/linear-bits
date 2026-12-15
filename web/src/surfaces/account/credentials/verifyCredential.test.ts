import { describe, expect, it } from 'vitest';
import type { PublicCredential } from '@linearbits/shared/api/credentialsApi';
import {
  anchorStatusCopy,
  credentialSubjectTitle,
  evidenceRows,
  holderLabel,
  parseVerifySlugFromPathname,
} from './verifyCredential';

describe('parseVerifySlugFromPathname', () => {
  it('reads the slug from /verify/{slug}', () => {
    expect(parseVerifySlugFromPathname('/verify/abc-123')).toBe('abc-123');
    expect(parseVerifySlugFromPathname('/verify/abc-123/')).toBe('abc-123');
    expect(parseVerifySlugFromPathname('/verify/')).toBeNull();
    expect(parseVerifySlugFromPathname('/verify//abc-123')).toBeUndefined();
    expect(parseVerifySlugFromPathname('/verify/abc-123/extra')).toBeUndefined();
    expect(parseVerifySlugFromPathname('/verify/%20')).toBeUndefined();
    expect(parseVerifySlugFromPathname('/learn/certifications')).toBeNull();
  });
});

describe('credentialSubjectTitle', () => {
  it('uses the certification catalog title when known', () => {
    const credential = {
      subjectKind: 'certification',
      subjectId: 'dsa-foundations',
    } as PublicCredential;
    expect(credentialSubjectTitle(credential)).toBe('DSA Foundations');
  });
});

describe('evidenceRows', () => {
  it('surfaces certification evidence counters', () => {
    const rows = evidenceRows({
      rulesVersion: '2026.08',
      problemsSolved: 25,
      coursesCompleted: 1,
      bestDayStreak: 0,
      dailyChallenges: 0,
      reviewReps: 0,
    });
    expect(rows.find((r) => r.label === 'Problems solved')?.value).toBe('25');
    expect(rows.find((r) => r.label === 'Rules version')?.value).toBe('2026.08');
  });

  it('shows run provenance and assisted course items, never client counters', () => {
    const rows = evidenceRows({
      problemId: 'two-sum',
      runPassedAt: '2026-12-14T00:00:00Z',
      sourceSha256: 'ab'.repeat(32),
      judgeBundleSha256: 'cd'.repeat(32),
      bestStreak: 99,
      attempts: 99,
    });
    expect(rows.find((r) => r.label === 'Source SHA-256')?.value).toBe('ab'.repeat(32));
    expect(rows.find((r) => r.label === 'Judge bundle SHA-256')?.value).toBe('cd'.repeat(32));
    expect(rows.some((r) => r.value === '99')).toBe(false);
    const track = evidenceRows({ itemCount: 3, assistedItems: ['two-sum', 'three-sum'] });
    expect(track.find((r) => r.label === 'Solved after viewing the solution')?.value).toBe(
      'two-sum, three-sum',
    );
  });
});

describe('holderLabel', () => {
  it('prefers display name, then username', () => {
    expect(holderLabel({ displayName: 'Sam', username: 'sam' })).toBe('Sam');
    expect(holderLabel({ username: 'sam' })).toBe('@sam');
    expect(holderLabel({})).toBe('LinearBits learner');
  });
});

describe('anchorStatusCopy', () => {
  it('explains pending vs confirmed honestly', () => {
    expect(
      anchorStatusCopy({
        status: 'pending',
        chainId: 8453,
        merkleRootHex: '0x',
        leafIndex: 0,
        leafHex: '0x',
        proofHex: [],
      }),
    ).toMatch(/not yet published/i);
    expect(
      anchorStatusCopy({
        status: 'confirmed',
        chainId: 8453,
        merkleRootHex: '0x',
        txHashHex: '0xabc',
        leafIndex: 0,
        leafHex: '0x',
        proofHex: [],
      }),
    ).toMatch(/confirmed/i);
    expect(anchorStatusCopy(undefined)).toBeNull();
  });
});
