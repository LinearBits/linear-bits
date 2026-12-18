import { pagePath } from '@/lib/navigation/appRoute';
import { COMMENT_ENTITY_TYPES, type CommunityEntityType } from './communityApi';

export const ENTITY_LABEL: Record<CommunityEntityType, string> = {
  item: 'Problem',
  memory_room: 'Memory room',
  plan_template: 'Plan template',
  topic: 'Topic',
  course: 'Course',
  scene: 'Scene',
  article: 'Article',
  animation: 'Animation',
  game: 'Game',
};

export function entityLabel(entityType: string): string {
  return (ENTITY_LABEL as Record<string, string>)[entityType] ?? entityType;
}

/**
 * Where a learner would read the entity, or null when the mapping is not
 * certain. A problem (`/learn/problems/<itemId>`) and an article
 * (`/learn/articles/<slug>`) have paths keyed by the same id the comment
 * carries; rooms, plans, scenes, topics and courses are addressed by hashes and
 * ids this module cannot vouch for, so they show as plain text rather than a
 * link that lands somewhere else.
 */
export function entityLearnerHref(entityType: string, entityId: string): string | null {
  const id = entityId.trim();
  if (!id) return null;
  if (entityType === 'item') {
    return `${pagePath('workspace')}?item=${encodeURIComponent(id)}&focus=problem`;
  }
  if (entityType === 'article') return `${pagePath('articles')}/${encodeURIComponent(id)}`;
  return null;
}

/** The comment list filtered to one entity — what the comment count links to. */
export function entityCommentsHref(entityType: string, entityId: string): string {
  return `/admin/community?tab=comments&entity=${encodeURIComponent(entityType)}&q=${encodeURIComponent(entityId)}`;
}

/**
 * The reaction list narrowed to one entity. Orbit shells hold the comment
 * entity kinds; scenes, animations and games are content reactions.
 */
export function entityReactionsHref(entityType: string, entityId: string): string {
  const orbit = (COMMENT_ENTITY_TYPES as readonly string[]).includes(entityType);
  return `/admin/community?tab=reactions${orbit ? '' : '&view=content'}&entity=${encodeURIComponent(entityType)}&q=${encodeURIComponent(entityId)}`;
}
