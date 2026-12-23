import { useEffect } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { orbitOffersReactions, type OrbitEntityType } from '@/lib/orbit/reactions';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { loadOrbit, useOrbitEntry, type OrbitEntry } from './orbitStore';

export interface OrbitTriggerState {
  /** The trigger renders. Hosts that draw their own label beside it ask this. */
  readonly visible: boolean;
  /** A real account, not a guest profile. */
  readonly signedIn: boolean;
  /** This entity takes recall votes at all (`orbitOffersReactions`). */
  readonly reactions: boolean;
  readonly entry: OrbitEntry;
  readonly commentCount: number;
  readonly reactionCount: number;
}

/**
 * Whether a discussion trigger is worth drawing, and what its badge says.
 *
 * A signed-in learner always gets the trigger: they can start the thread. A
 * guest gets it only once there is a comment to read — an empty thread they
 * cannot post to, beside votes they cannot cast, is a button to nowhere. The
 * read runs for guests too, because that is how a comment becomes visible.
 */
export function useOrbitTrigger(entityType: OrbitEntityType, entityId: string): OrbitTriggerState {
  const runtime = useAppRuntime();
  const enabled = useFeatureFlag('orbit');
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  const signedIn = Boolean(auth?.userId) && auth?.isAnonymous === false;
  const audience = auth?.identityEpoch ?? 0;
  const entry = useOrbitEntry(entityType, entityId);

  useEffect(() => {
    if (!enabled || !entityId || !authReady) return;
    void loadOrbit(runtime, entityType, entityId, { audience });
  }, [runtime, authReady, enabled, entityType, entityId, audience]);

  const reactions = orbitOffersReactions(entityType);
  const commentCount = entry.snapshot?.commentCount ?? 0;
  const reactionCount = reactions
    ? (entry.snapshot?.levels.reduce((sum, level) => sum + level.count, 0) ?? 0)
    : 0;
  const visible = enabled && Boolean(entityId) && authReady && (signedIn || commentCount > 0);
  return { visible, signedIn, reactions, entry, commentCount, reactionCount };
}
