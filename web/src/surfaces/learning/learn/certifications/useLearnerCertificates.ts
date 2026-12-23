import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  fetchCertificationStanding,
  type CertificationEvidence,
  type Credential,
} from '@linearbits/shared/api/credentialsApi';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { accountStandingKey } from '@/platform/session/accountStanding';
import { useAuthOptional } from '@/shell/auth';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useProgressionSignals } from '@/hooks/useProgression';
import { useCertificationRules } from '@/surfaces/learning/learn/certifications/certificationCatalog';
import { CERTIFICATE_CLAIMS } from '@/surfaces/learning/learn/certifications/certificationClaimCopy';
import {
  loadClaimedCredentials,
  recordClaimedCredential,
  useClaimedCredentials,
} from '@/surfaces/learning/learn/certifications/claimedCredentialsStore';
import {
  certificationStatuses,
  type CertificationStatus,
} from '@/store/persistence/certifications';

type CertificateClaimedPhase = 'loading' | 'ready' | 'error';

export interface LearnerCertificates {
  signedIn: boolean;
  statuses: CertificationStatus[];
  claimedById: Record<string, Credential>;
  claimedKnown: boolean;
  claimedPhase: CertificateClaimedPhase;
  standingFailed: boolean;
  claimedCount: number;
  eligibleCount: number;
  featured: CertificationStatus | null;
  featuredCredential: Credential | undefined;
  onClaimed: (credential: Credential) => void;
  reload: () => void;
  reloadStanding: () => void;
}

const NO_CLAIMS: Record<string, Credential> = {};

function pickFeatured(
  statuses: readonly CertificationStatus[],
  claimedById: Record<string, Credential>,
): CertificationStatus | null {
  const ready = statuses.find((status) => status.eligible && !claimedById[status.id]);
  if (ready) return ready;
  const latestClaimed = [...statuses].reverse().find((status) => claimedById[status.id]);
  if (latestClaimed) return latestClaimed;
  return statuses.find((status) => !status.revoked) ?? statuses[0] ?? null;
}

/**
 * Shared standing + claimed awards for My Learning and the certification
 * tracks page. Claim still hits the server; this hook only mirrors what is
 * already issued so a diploma never offers a second mint.
 */
export function useLearnerCertificates(options?: {
  enabled?: boolean | undefined;
}): LearnerCertificates {
  const enabled = options?.enabled ?? true;
  const auth = useAuthOptional();
  // `configured !== false` keeps unit fixtures that omit the flag working, and
  // still withholds the credentials fetch from a known not-configured host.
  const signedIn = Boolean(auth && !auth.isAnonymous && auth.configured !== false);
  const rules = useCertificationRules({ enabled: enabled && signedIn });
  const signals = useProgressionSignals();
  const authUserKey = enabled && signedIn && auth?.userId ? auth.userId : null;
  const standingKey = authUserKey
    ? JSON.stringify([authUserKey, auth?.identityEpoch, accountStandingKey(auth?.profile ?? null)])
    : null;
  const standingRequestKey = standingKey ? JSON.stringify([standingKey, signals]) : null;
  const [debouncedStandingKey, setDebouncedStandingKey] = useState<string | null>(null);
  const [standingAttempt, setStandingAttempt] = useState(0);
  const reloadStanding = useCallback(() => setStandingAttempt((attempt) => attempt + 1), []);
  useEffect(() => {
    if (!standingRequestKey) {
      setDebouncedStandingKey(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedStandingKey(standingRequestKey);
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
  }, [standingRequestKey]);
  const standingQuery = useMemo(
    () =>
      standingKey && debouncedStandingKey === standingRequestKey
        ? accountQuery<CertificationEvidence | null>(
            ['learning', 'certification-standing', standingKey, standingAttempt, signals],
            async () => {
              const result = await fetchCertificationStanding();
              return result.ok ? result.data : null;
            },
            { staleTime: 0 },
          )
        : null,
    [debouncedStandingKey, signals, standingAttempt, standingKey, standingRequestKey],
  );
  const standingResult = useAccountQuery(standingQuery);
  const standingFailed = Boolean(
    standingQuery && standingResult.isSuccess && standingResult.data === null,
  );
  const evidence = standingQuery ? (standingResult.data ?? undefined) : undefined;
  const access = usePersonalizationAccess();
  const entitlements = useOptionalEntitlements();
  const claimMeter = entitlements?.meter(CERTIFICATE_CLAIMS);
  const claimTaster = Boolean(claimMeter && (claimMeter.unlimited || claimMeter.limit > 0));
  // A claim on the Free allowance spends the meter server-side; without a
  // re-read the next card still offers Claim and the server answers 402.
  const meteredClaim = claimTaster && !access.canMark && claimMeter?.unlimited !== true;
  const refreshEntitlements = entitlements?.refresh;

  const runtime = useAppRuntime();
  const claimed = useClaimedCredentials(authUserKey);
  const forThisAccount = authUserKey !== null && claimed.userKey === authUserKey;
  const claimedById = forThisAccount ? claimed.byId : NO_CLAIMS;
  const claimedPhase: CertificateClaimedPhase = !signedIn
    ? 'ready'
    : forThisAccount
      ? claimed.phase
      : 'loading';
  const claimedCurrent = forThisAccount && claimed.phase === 'ready';
  const credentials = forThisAccount ? claimed.credentials : null;
  const statuses = useMemo(
    () =>
      certificationStatuses(signals, rules, evidence).map((status) => {
        const revoked =
          !claimedById[status.id] &&
          credentials?.some(
            (credential) =>
              credential.subjectKind === 'certification' &&
              credential.status === 'revoked' &&
              credential.subjectId === status.id &&
              credential.contentVersion === status.version,
          );
        if (revoked) return { ...status, revoked: true, eligible: false };
        return signedIn && !evidence ? { ...status, eligible: false } : status;
      }),
    [signals, rules, signedIn, evidence, claimedById, credentials],
  );

  const onClaimed = useCallback(
    (credential: Credential) => {
      if (meteredClaim) void refreshEntitlements?.();
      if (authUserKey !== null) recordClaimedCredential(runtime, authUserKey, credential);
    },
    [authUserKey, meteredClaim, refreshEntitlements, runtime],
  );
  const reload = useCallback(() => {
    if (authUserKey !== null) void loadClaimedCredentials(runtime, authUserKey, { force: true });
  }, [authUserKey, runtime]);

  const featured = useMemo(() => pickFeatured(statuses, claimedById), [claimedById, statuses]);

  return {
    signedIn,
    statuses,
    claimedById,
    claimedKnown: !signedIn || claimedCurrent,
    claimedPhase,
    standingFailed,
    claimedCount: claimedCurrent ? statuses.filter((status) => claimedById[status.id]).length : 0,
    eligibleCount: statuses.filter((status) => status.eligible && !claimedById[status.id]).length,
    featured,
    featuredCredential: featured && claimedCurrent ? claimedById[featured.id] : undefined,
    onClaimed,
    reload,
    reloadStanding,
  };
}
