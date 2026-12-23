import { useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { peekSkillMasteryCache, pullSkillMastery } from '@/platform/api/learningApi';
import { queryClient } from '@/platform/api/query/queryClient';
import { useAuth } from '@/platform/session/authContext';
import { canSpeculateSignedInSession, SIGNED_IN_HINT_AUDIENCE } from '@/store/auth/signedInHint';

export type SkillMasteryState = {
  /** Per-skill mastery pct; empty when server returned none or fetch failed. */
  mastery: Record<string, number>;
  /** True until the first fetch for this user settles. */
  loading: boolean;
  /** Transport/auth failure — callers should fall back to local heuristics. */
  failed: boolean;
};

const EMPTY: SkillMasteryState = { mastery: {}, loading: true, failed: false };
const SIGNED_OUT: SkillMasteryState = { mastery: {}, loading: false, failed: false };

function masteryMap(skills: { skillId: string; masteryPct: number }[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const skill of skills) {
    map[skill.skillId] = skill.masteryPct;
  }
  return map;
}

function masteryOwnerKey(auth: {
  userId: string | null;
  isAnonymous: boolean;
  identityEpoch: number;
  loading: boolean;
  authUnavailable: boolean;
}): string | null {
  if (!auth.loading && auth.userId && !auth.isAnonymous) {
    return JSON.stringify([auth.userId, auth.identityEpoch]);
  }
  if (canSpeculateSignedInSession(auth)) return SIGNED_IN_HINT_AUDIENCE;
  return null;
}

/**
 * Fetches server-computed per-skill mastery once per signed-in user.
 * On failure, `failed` is true and any same-session warm mastery stays visible.
 *
 * A returning account starts the cookie-backed GET while `/api/auth/me` is
 * still in flight (signed-in hint). Guests / first visits do not, so we never
 * paint 401 noise. Lives in hooks/ (not store/) because it depends on shell auth.
 */
export function useSkillMastery(): SkillMasteryState {
  const runtime = useAppRuntime();
  const { userId, isAnonymous, identityEpoch, loading, authUnavailable } = useAuth();
  const ownerKey = masteryOwnerKey({
    userId,
    isAnonymous,
    identityEpoch,
    loading,
    authUnavailable,
  });
  // Equality key only (never parsed), so a delimiter join beats JSON.stringify here.
  const audienceKey = [userId, isAnonymous, identityEpoch, loading, authUnavailable, ownerKey].join(
    '\u0001',
  );
  const lastSettledRef = useRef<{ ownerKey: string; mastery: Record<string, number> } | null>(null);

  const query = useQuery<Record<string, number>>(
    {
      queryKey: ['skill-mastery', ownerKey, audienceKey],
      queryFn: () =>
        pullSkillMastery(ownerKey!, runtime).then((result) => {
          if (!result.ok) throw new Error('skill-mastery-failed');
          return masteryMap(result.data ?? []);
        }),
      // Server mastery is account-scoped; guests/signed-out have nothing to pull
      // and a bare fetch only paints 401 noise in the console.
      enabled: !authUnavailable && ownerKey !== null,
      staleTime: 0,
      gcTime: 0,
    },
    queryClient,
  );

  // Hand out ONE value object per (audienceKey, status) so callers memoizing on
  // `useSkillMasteryMap()` keep referential stability across unrelated renders.
  const warm = ownerKey ? peekSkillMasteryCache(ownerKey, runtime) : undefined;
  const retained =
    ownerKey && lastSettledRef.current?.ownerKey === ownerKey
      ? lastSettledRef.current.mastery
      : undefined;

  let next: SkillMasteryState;
  if (authUnavailable) {
    next = {
      mastery: retained ?? (warm ? masteryMap(warm) : {}),
      loading: false,
      failed: true,
    };
  } else if (!ownerKey) {
    next = loading ? EMPTY : SIGNED_OUT;
  } else if (query.isSuccess && query.data) {
    lastSettledRef.current = { ownerKey, mastery: query.data };
    next = { mastery: query.data, loading: false, failed: false };
  } else if (query.isError) {
    next = {
      mastery: retained ?? (warm ? masteryMap(warm) : {}),
      loading: false,
      failed: true,
    };
  } else {
    next = warm ? { mastery: masteryMap(warm), loading: false, failed: false } : EMPTY;
  }

  const cachedRef = useRef<{
    audienceKey: string;
    loading: boolean;
    failed: boolean;
    masteryRef: Record<string, number> | undefined;
    value: SkillMasteryState;
  } | null>(null);
  const signatureMastery = query.isSuccess ? query.data : undefined;
  if (
    cachedRef.current &&
    cachedRef.current.audienceKey === audienceKey &&
    cachedRef.current.loading === next.loading &&
    cachedRef.current.failed === next.failed &&
    cachedRef.current.masteryRef === signatureMastery &&
    cachedRef.current.value.mastery === next.mastery
  ) {
    return cachedRef.current.value;
  }
  if (
    cachedRef.current &&
    cachedRef.current.audienceKey === audienceKey &&
    cachedRef.current.loading === next.loading &&
    cachedRef.current.failed === next.failed &&
    next.loading &&
    !warm
  ) {
    return cachedRef.current.value;
  }
  cachedRef.current = {
    audienceKey,
    loading: next.loading,
    failed: next.failed,
    masteryRef: signatureMastery,
    value: next,
  };
  return next;
}

/** Back-compat map for callers that only need `{ skillId: pct } | undefined`. */
export function useSkillMasteryMap(): Record<string, number> | undefined {
  const { mastery, loading } = useSkillMastery();
  return loading ? undefined : mastery;
}
