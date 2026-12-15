import type { PublicCredential } from '@linearbits/shared/api/credentialsApi';
import { CERTIFICATION_RULES } from '@/store/persistence/certifications';
import { decodeRoutePart, pathnameRest } from '@/lib/navigation/appRoute';

/** Parse `/verify/{slug}` from the current pathname. */
export function parseVerifySlugFromPathname(pathname: string): string | null | undefined {
  const parts = pathnameRest(pathname).split('/');
  if (parts[0] !== 'verify' || parts.length === 1) return null;
  if (parts.length !== 2 || !parts[1]) return undefined;
  return decodeRoutePart(parts[1]) || undefined;
}

/** Human title for a credential subject (certification catalog, else subject id). */
export function credentialSubjectTitle(credential: PublicCredential): string {
  if (credential.subjectKind === 'certification') {
    const rule = CERTIFICATION_RULES.find((r) => r.id === credential.subjectId);
    if (rule) return rule.title;
  }
  if (credential.subjectKind === 'track') return `Course · ${credential.subjectId}`;
  if (credential.subjectKind === 'problem') return `Problem · ${credential.subjectId}`;
  if (credential.subjectKind === 'interview') return 'Interview attestation';
  return credential.subjectId;
}

export type EvidenceRow = { label: string; value: string };

/** Flatten known evidence fields for the verify card. */
export function evidenceRows(evidence: Record<string, unknown>): EvidenceRow[] {
  const rows: EvidenceRow[] = [];
  const push = (label: string, key: string) => {
    const raw = evidence[key];
    if (raw === undefined || raw === null || raw === '') return;
    rows.push({ label, value: String(raw) });
  };
  push('Rules version', 'rulesVersion');
  push('Problems solved', 'problemsSolved');
  push('Courses completed', 'coursesCompleted');
  push('Best day streak', 'bestDayStreak');
  push('Daily challenges', 'dailyChallenges');
  push('Spaced reviews', 'reviewReps');
  push('Content version', 'contentVersion');
  push('Certification', 'certificationId');
  push('Verified run at', 'runPassedAt');
  push('Source SHA-256', 'sourceSha256');
  push('Judge bundle SHA-256', 'judgeBundleSha256');
  push('Course items', 'itemCount');
  const assisted = evidence.assistedItems;
  if (Array.isArray(assisted) && assisted.length > 0) {
    rows.push({
      label: 'Solved after viewing the solution',
      value: assisted.map(String).join(', '),
    });
  }
  return rows;
}

export function holderLabel(holder: PublicCredential['holder']): string {
  const name = holder.displayName?.trim();
  if (name) return name;
  const username = holder.username?.trim();
  if (username) return `@${username}`;
  return 'LinearBits learner';
}

export function formatIssuedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/** Honest one-line copy for optional Merkle / chain anchoring. */
export function anchorStatusCopy(anchor: PublicCredential['anchor']): string | null {
  if (!anchor) return null;
  if (anchor.status === 'confirmed' && anchor.txHashHex) {
    return `Merkle-anchored on chain ${anchor.chainId} (confirmed).`;
  }
  if (anchor.status === 'submitted') {
    return 'Merkle root submitted; awaiting on-chain confirmation.';
  }
  if (anchor.status === 'pending') {
    return 'Merkle root computed locally; not yet published on-chain.';
  }
  if (anchor.status === 'failed') {
    return 'On-chain anchoring failed; the signed credential remains valid.';
  }
  return null;
}
