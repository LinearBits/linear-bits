import type { Credential } from '@linearbits/shared/api/credentialsApi';
import {
  pullCertificationRules,
  type ApiCertificationRuleCatalog,
} from '@/platform/api/contentApi';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import {
  CERTIFICATION_RULES,
  type CertificationDefinition,
  type CertificationRequirement,
} from '@/store/persistence/certifications';
import { useMemo } from 'react';

const REQUIREMENT_KINDS = new Set<CertificationRequirement['kind']>([
  'problems_solved',
  'courses_completed',
  'day_streak',
  'daily_challenges',
  'review_reps',
]);

/**
 * Wire → rule definitions. The server catalog wins when it parses cleanly;
 * anything malformed (unknown requirement kind, missing threshold) drops the
 * whole catalog rather than one rule, so the page never shows a certification
 * with silently fewer requirements than the server would enforce.
 */
export function normalizeCatalog(
  wire: ApiCertificationRuleCatalog,
): CertificationDefinition[] | null {
  const defs: CertificationDefinition[] = [];
  for (const cert of wire.certifications ?? []) {
    if (!cert.id || !cert.title || !Array.isArray(cert.requirements)) return null;
    const requirements: CertificationRequirement[] = [];
    for (const req of cert.requirements) {
      if (!REQUIREMENT_KINDS.has(req.kind as CertificationRequirement['kind'])) return null;
      if (req.kind === 'day_streak') {
        if (typeof req.days !== 'number' || req.days <= 0) return null;
        requirements.push({ kind: 'day_streak', days: req.days });
      } else {
        if (typeof req.count !== 'number' || req.count <= 0) return null;
        requirements.push({
          kind: req.kind as Exclude<CertificationRequirement['kind'], 'day_streak'>,
          count: req.count,
        });
      }
    }
    if (requirements.length === 0) return null;
    defs.push({
      id: cert.id,
      title: cert.title,
      description: cert.description ?? '',
      version: cert.version || wire.version || '',
      requirements,
    });
  }
  return defs.length > 0 ? defs : null;
}

const certificationRulesQuery = accountQuery<CertificationDefinition[] | null>(
  ['learning', 'certification-rules'],
  async () => {
    const result = await pullCertificationRules();
    if (!result.ok || !result.data) return null;
    return normalizeCatalog(result.data);
  },
  { staleTime: Infinity },
);

/** Server rules when reachable, else the embedded catalog — never a blank page. */
export function useCertificationRules(options?: {
  enabled?: boolean | undefined;
}): CertificationDefinition[] {
  const enabled = options?.enabled ?? true;
  const fallback = useMemo(() => [...CERTIFICATION_RULES], []);
  const { data } = useAccountQuery(certificationRulesQuery, { enabled });
  return enabled && data ? data : fallback;
}

export type CertificationTier = 'foundations' | 'practitioner' | 'master' | 'default';

export function certificationTier(id: string): CertificationTier {
  if (id === 'dsa-foundations') return 'foundations';
  if (id === 'dsa-practitioner') return 'practitioner';
  if (id === 'dsa-master') return 'master';
  return 'default';
}

/** An unreadable date sorts oldest, so it never displaces a dated credential. */
function issuedTime(credential: Credential): number {
  const time = Date.parse(credential.issuedAt);
  return Number.isNaN(time) ? -Infinity : time;
}

/** Keep the latest non-revoked certification credential per subject id. */
export function indexCertificationCredentials(
  credentials: readonly Credential[],
): Record<string, Credential> {
  const next: Record<string, Credential> = {};
  for (const credential of credentials) {
    if (credential.subjectKind !== 'certification') continue;
    if (credential.status === 'revoked') continue;
    // The list arrives newest first, so the order alone cannot pick the latest.
    const held = next[credential.subjectId];
    if (held && issuedTime(held) >= issuedTime(credential)) continue;
    next[credential.subjectId] = credential;
  }
  return next;
}
