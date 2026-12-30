import { useEffect, useRef, useState } from 'react';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/platform/session/authContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import {
  setSceneReaction,
  useSceneReaction,
  type SceneReactionId,
} from '@/store/persistence/scenePreferences';
import type { ContentReactionCounts, ContentReactionEntityType } from '@/platform/api/learningApi';
import {
  contentReactionQuery,
  publishContentReaction,
} from '@/platform/api/queries/contentReactionQueries';
import { invalidateAccountQueries, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { parseSceneContentReactionEntityId } from './contentReactionTarget';
import { ReactionChips } from './ReactionChips';

function withSeed(seed: Partial<ContentReactionCounts> | undefined): ContentReactionCounts {
  return {
    'locks-in': seed?.['locks-in'] ?? 0,
    'over-the-top': seed?.['over-the-top'] ?? 0,
    'hard-to-picture': seed?.['hard-to-picture'] ?? 0,
  };
}

function adjustCounts(
  counts: ContentReactionCounts,
  from: SceneReactionId | null,
  to: SceneReactionId | null,
): ContentReactionCounts {
  const next = { ...counts };
  if (from) next[from] = Math.max(0, next[from] - 1);
  if (to) next[to] += 1;
  return next;
}

/**
 * Community totals for one scene, animation, or game (a memory room votes on
 * its orbit: OrbitReactionBar). A signed-out viewer has no vote to save, so the
 * bar renders nothing for them, not even the counts. A signed-in click toggles
 * that learner's single vote and the aggregate moves with it.
 */
export function ContentReactionBar({
  entityType,
  entityId,
  seedCounts,
  variant = 'compact',
  label = 'React to this',
  className,
}: {
  readonly entityType: ContentReactionEntityType;
  readonly entityId: string;
  readonly seedCounts?: Partial<ContentReactionCounts> | undefined;
  readonly variant?: 'scene' | 'compact';
  readonly label?: string;
  readonly className?: string;
}) {
  const reactionsOn = useFeatureFlag('content_reactions');
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  // Switched off, the bar is treated like a guest's: nothing read, nothing shown.
  const signedIn = reactionsOn && Boolean(auth?.userId) && auth?.isAnonymous === false;
  const identity = useAccountIdentity();
  // A guest is shown nothing, so a guest read would be a request for nothing.
  const readable = Boolean(entityId) && authReady && signedIn;
  const { data: snapshot = null } = useAccountQuery(
    readable ? contentReactionQuery(entityType, entityId) : null,
  );
  const sceneTarget = entityType === 'scene' ? parseSceneContentReactionEntityId(entityId) : null;
  const localReaction = useSceneReaction(sceneTarget?.problemId ?? '', sceneTarget?.sceneId ?? '');
  const requestId = useRef(0);
  const [failed, setFailed] = useState<{ target: string; reaction: SceneReactionId } | null>(null);
  const [optimistic, setPending] = useState<{
    id: number;
    target: string;
    counts: ContentReactionCounts;
    mine: SceneReactionId | null;
  } | null>(null);

  // Guest votes are copied when the preference sync runs after sign-in. That
  // push is debounced, so the first read can land before the vote exists.
  useEffect(() => {
    if (!signedIn || entityType !== 'scene' || !entityId) return;
    const timer = window.setTimeout(() => {
      void invalidateAccountQueries(contentReactionQuery(entityType, entityId).key);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [identity, entityId, entityType, signedIn]);

  // Nothing until `/api/auth/me` answers, and nothing for a guest: there is no
  // vote to cast, so there is nothing to show.
  if (!entityId || !authReady || !signedIn) return null;

  // One bar is reused as its host pages between entities: a toggle still in
  // flight belongs to the entity (and session) it was made on.
  const target = `${entityType}\u0000${entityId}\u0000${identity}`;
  const pending = optimistic?.target === target ? optimistic : null;
  const baseCounts = snapshot?.counts ?? withSeed(seedCounts);
  const counts = pending?.counts ?? baseCounts;
  const mine = pending ? pending.mine : snapshot ? snapshot.mine : (localReaction ?? null);

  const onSelect = (reaction: SceneReactionId) => {
    if (pending) return;
    const id = requestId.current + 1;
    requestId.current = id;
    setFailed(null);
    const previous = localReaction;
    const nextMine = mine === reaction ? null : reaction;
    setPending({ id, target, counts: adjustCounts(counts, mine, nextMine), mine: nextMine });
    if (sceneTarget) setSceneReaction(sceneTarget.problemId, sceneTarget.sceneId, nextMine ?? '');
    void publishContentReaction(identity, entityType, entityId, reaction).then((result) => {
      if (requestId.current !== id) return;
      setPending(null);
      if (result.ok) return;
      if (sceneTarget) {
        setSceneReaction(sceneTarget.problemId, sceneTarget.sceneId, previous ?? '');
      }
      if (result.status === 401) {
        openAuthDialog({ tab: 'signup', source: 'content-reaction' });
      } else {
        setFailed({ target, reaction });
      }
    });
  };

  return (
    <ReactionChips
      counts={counts}
      mine={mine}
      onSelect={onSelect}
      variant={variant}
      label={label}
      busy={pending !== null}
      retry={failed?.target === target ? () => onSelect(failed.reaction) : undefined}
      className={className}
    />
  );
}
