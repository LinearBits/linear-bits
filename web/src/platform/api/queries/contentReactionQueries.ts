/** Community reaction totals and the viewer's own vote, per scene, animation or game. */
import {
  fetchContentReaction,
  setContentReaction,
  type ContentReactionEntityType,
  type ContentReactionId,
  type ContentReactionSnapshot,
} from '../learningApi';
import type { PlatformResult } from '../platformClient';
import {
  accountQuery,
  cancelAccountQuery,
  platformData,
  setAccountQueryData,
  type AccountQuery,
} from '../query/accountQuery';

export function contentReactionQuery(
  entityType: ContentReactionEntityType,
  entityId: string,
): AccountQuery<ContentReactionSnapshot | null> {
  return accountQuery(['learning', 'content-reaction', entityType, entityId], (signal) =>
    platformData(fetchContentReaction(entityType, entityId, signal)),
  );
}

/**
 * Casts (or, for the viewer's current reaction, withdraws) a vote. A read still
 * in flight is cancelled first so it cannot paint pre-vote counts over the
 * answer, and the answer is cached only for the identity that voted.
 */
export async function publishContentReaction(
  identity: string,
  entityType: ContentReactionEntityType,
  entityId: string,
  reaction: ContentReactionId,
): Promise<PlatformResult<ContentReactionSnapshot>> {
  const query = contentReactionQuery(entityType, entityId);
  await cancelAccountQuery(identity, query);
  const result = await setContentReaction(entityType, entityId, reaction);
  if (result.ok && result.data) setAccountQueryData(identity, query, result.data);
  return result;
}
