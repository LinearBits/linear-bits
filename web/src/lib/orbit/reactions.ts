/**
 * Orbit vocabulary — the same three recall votes as the content reaction bar.
 *
 * A reaction on a problem is not a free-form emoji and not a review grade. It
 * is one of Clicks, Over the Top, or Fuzzy (`locks-in`, `over-the-top`,
 * `hard-to-picture`), the votes the scene and animation bars already use.
 * Each vote is one electron shell around the atom: Clicks is the ground state
 * (innermost) and Fuzzy is the outermost shell.
 *
 * Pure and store-free — the `lib` layer may not import React, stores or the
 * design layer. The shell component maps `icon` names to lucide components.
 * The keys mirror migration 296 and `internal/domains/learning/orbit/models.go`; the three
 * must move together. Labels match `SCENE_REACTIONS` in scene preferences.
 */

export const ORBIT_REACTION_KEYS = ['locks-in', 'over-the-top', 'hard-to-picture'] as const;
export type OrbitReaction = (typeof ORBIT_REACTION_KEYS)[number];

type OrbitReactionTone = 'good' | 'warn' | 'bad';
export type OrbitReactionIcon = 'zap' | 'flame' | 'eye-off';

export interface OrbitReactionMeta {
  readonly key: OrbitReaction;
  /** Shell index, 0 = innermost (ground state). */
  readonly shell: number;
  readonly label: string;
  /** One line for hover cards and the picker. */
  readonly hint: string;
  readonly tone: OrbitReactionTone;
  readonly icon: OrbitReactionIcon;
}

/** Innermost shell first. */
export const ORBIT_REACTIONS: readonly OrbitReactionMeta[] = [
  {
    key: 'locks-in',
    shell: 0,
    label: 'Clicks',
    hint: 'Clear, solid mental picture that clicks immediately',
    tone: 'good',
    icon: 'zap',
  },
  {
    key: 'over-the-top',
    shell: 1,
    label: 'Over the Top',
    hint: 'Too busy or theatrical for recall',
    tone: 'warn',
    icon: 'flame',
  },
  {
    key: 'hard-to-picture',
    shell: 2,
    label: 'Fuzzy',
    hint: 'Fuzzy cue that misses the invariant',
    tone: 'bad',
    icon: 'eye-off',
  },
];

export const ORBIT_SHELL_COUNT = ORBIT_REACTIONS.length;

const META_BY_KEY: ReadonlyMap<OrbitReaction, OrbitReactionMeta> = new Map(
  ORBIT_REACTIONS.map((meta) => [meta.key, meta]),
);

export function isOrbitReaction(value: unknown): value is OrbitReaction {
  return typeof value === 'string' && META_BY_KEY.has(value as OrbitReaction);
}

export function orbitReactionMeta(key: OrbitReaction): OrbitReactionMeta {
  const meta = META_BY_KEY.get(key);
  if (!meta) throw new Error(`unknown orbit reaction: ${key}`);
  return meta;
}

/**
 * What an orbit can hang off. `item` is any catalog item (problem, reading,
 * quiz); `memory_room` is keyed by the room's item id; `plan_template` by the
 * shared template a study plan was built from; `article` by the Articles
 * Studio slug. Mirrors migrations 243 and 320.
 */
const ORBIT_ENTITY_TYPES = [
  'item',
  'memory_room',
  'plan_template',
  'topic',
  'course',
  'scene',
  'article',
] as const;
export type OrbitEntityType = (typeof ORBIT_ENTITY_TYPES)[number];

export function isOrbitEntityType(value: unknown): value is OrbitEntityType {
  return typeof value === 'string' && (ORBIT_ENTITY_TYPES as readonly string[]).includes(value);
}

/**
 * Where a recall vote means something. The three votes grade a mental picture,
 * so they belong on a problem, lesson, room or scene; a study plan, an article,
 * a course or a topic is a conversation, and a vote there would be noise beside
 * the thread.
 */
const COMMENTS_ONLY: ReadonlySet<OrbitEntityType> = new Set([
  'plan_template',
  'article',
  'course',
  'topic',
]);

export function orbitOffersReactions(entityType: OrbitEntityType): boolean {
  return !COMMENTS_ONLY.has(entityType);
}

/** Matches the server's cap, so a body the client accepts is never rejected. */
export const MAX_ORBIT_COMMENT_CHARS = 280;

/**
 * Length the way the server counts it: code points, not UTF-16 units, so an
 * emoji-heavy remark is measured the same on both sides of the wire.
 */
export function orbitCommentLength(body: string): number {
  return Array.from(body).length;
}

/** One cache key per entity, shared by the store and the badge. */
export function orbitEntityKey(entityType: OrbitEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}
