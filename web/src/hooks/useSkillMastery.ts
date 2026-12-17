import { useEffect, useState, useRef } from 'react';
import { peekSkillMasteryCache, pullSkillMastery } from '@/platform/api/learningApi';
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

type AudienceState = {
  audienceKey: string;
  ownerKey: string | null;
  value: SkillMasteryState;
};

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
  const initialValue = (previous?: AudienceState): SkillMasteryState => {
    const warm = ownerKey ? peekSkillMasteryCache(ownerKey) : undefined;
    if (authUnavailable) {
      const retained =
        previous?.ownerKey === ownerKey && !previous.value.loading
          ? previous.value.mastery
          : undefined;
      return {
        mastery: retained ?? (warm ? masteryMap(warm) : {}),
        loading: false,
        failed: true,
      };
    }
    if (!ownerKey) return loading ? EMPTY : SIGNED_OUT;
    if (warm) return { mastery: masteryMap(warm), loading: false, failed: false };
    return EMPTY;
  };
  const [state, setState] = useState<AudienceState>(() => ({
    audienceKey,
    ownerKey,
    value: initialValue(),
  }));
  useEffect(() => {
    let cancelled = false;
    // Server mastery is account-scoped; guests/signed-out have nothing to pull
    // and a bare fetch only paints 401 noise in the console.
    if (authUnavailable) {
      const cached = ownerKey ? peekSkillMasteryCache(ownerKey) : undefined;
      setState((current) => ({
        audienceKey,
        ownerKey,
        value: {
          mastery:
            current.ownerKey === ownerKey && !current.value.loading
              ? current.value.mastery
              : cached
                ? masteryMap(cached)
                : {},
          loading: false,
          failed: true,
        },
      }));
      return;
    }
    if (!ownerKey) {
      setState({ audienceKey, ownerKey, value: loading ? EMPTY : SIGNED_OUT });
      return;
    }
    const cached = peekSkillMasteryCache(ownerKey);
    setState({
      audienceKey,
      ownerKey,
      value: cached ? { mastery: masteryMap(cached), loading: false, failed: false } : EMPTY,
    });
    const promise = pullSkillMastery(ownerKey).then((result) => {
      if (cancelled) return;
      if (!result.ok) {
        setState((current) =>
          current.audienceKey === audienceKey
            ? {
                ...current,
                value: { mastery: current.value.mastery, loading: false, failed: true },
              }
            : current,
        );
        return;
      }
      setState({
        audienceKey,
        ownerKey,
        value: { mastery: masteryMap(result.data ?? []), loading: false, failed: false },
      });
    });
    // `pullSkillMastery` reports transport failures in `result.ok`, but a thrown
    // error (abort on unmount, JSON parse) would otherwise strand `loading: true`
    // forever and surface as an unhandled rejection.
    promise.catch(() => {
      if (!cancelled) {
        setState((current) =>
          current.audienceKey === audienceKey
            ? {
                ...current,
                value: { mastery: current.value.mastery, loading: false, failed: true },
              }
            : current,
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [audienceKey, authUnavailable, loading, ownerKey]);
  // While the effect has not yet committed the new audience, hand out ONE
  // fallback object per audience key: a fresh `initialValue(state)` on every
  // render gave useSkillMasteryMap callers a new identity each time and busted
  // every memo keyed on it.
  const fallbackRef = useRef<{ audienceKey: string; value: SkillMasteryState } | null>(null);
  if (state.audienceKey === audienceKey) return state.value;
  if (fallbackRef.current?.audienceKey !== audienceKey) {
    fallbackRef.current = { audienceKey, value: initialValue(state) };
  }
  return fallbackRef.current.value;
}

/** Back-compat map for callers that only need `{ skillId: pct } | undefined`. */
export function useSkillMasteryMap(): Record<string, number> | undefined {
  const { mastery, loading } = useSkillMastery();
  return loading ? undefined : mastery;
}
