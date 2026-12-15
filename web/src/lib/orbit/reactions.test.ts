import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MAX_ORBIT_COMMENT_CHARS,
  ORBIT_REACTIONS,
  ORBIT_REACTION_KEYS,
  isOrbitEntityType,
  isOrbitReaction,
  orbitCommentLength,
  orbitEntityKey,
  orbitOffersReactions,
  orbitReactionMeta,
  type OrbitEntityType,
} from './reactions';

const goModels = new URL(
  '../../../../backend/internal/domains/learning/orbit/models.go',
  import.meta.url,
);

const GO_ENTITY_CONSTANTS: Readonly<Record<string, OrbitEntityType>> = {
  EntityItem: 'item',
  EntityMemoryRoom: 'memory_room',
  EntityPlanTemplate: 'plan_template',
  EntityTopic: 'topic',
  EntityCourse: 'course',
  EntityScene: 'scene',
  EntityArticle: 'article',
};

describe('orbit reactions', () => {
  it('orders the three recall votes from ground state outward', () => {
    expect(ORBIT_REACTIONS.map((meta) => meta.key)).toEqual([
      'locks-in',
      'over-the-top',
      'hard-to-picture',
    ]);
    expect(ORBIT_REACTIONS.map((meta) => meta.label)).toEqual(['Clicks', 'Over the Top', 'Fuzzy']);
    ORBIT_REACTIONS.forEach((meta, index) => expect(meta.shell).toBe(index));
    expect(ORBIT_REACTION_KEYS).toEqual(ORBIT_REACTIONS.map((meta) => meta.key));
  });

  it('narrows wire strings', () => {
    expect(isOrbitReaction('over-the-top')).toBe(true);
    expect(isOrbitReaction('Over the Top')).toBe(false);
    expect(isOrbitReaction('easy')).toBe(false);
    expect(isOrbitReaction(3)).toBe(false);
    expect(isOrbitEntityType('item')).toBe(true);
    expect(isOrbitEntityType('planet')).toBe(false);
    expect(orbitReactionMeta('hard-to-picture').tone).toBe('bad');
  });

  it('counts comment length by code point, as the server does', () => {
    const emoji = '🧠'.repeat(MAX_ORBIT_COMMENT_CHARS + 5);
    expect(orbitCommentLength(emoji)).toBe(MAX_ORBIT_COMMENT_CHARS + 5);
    expect(emoji.length).toBeGreaterThan(MAX_ORBIT_COMMENT_CHARS + 5);
  });

  it('keys an entity for the cache', () => {
    expect(orbitEntityKey('item', 'two-sum')).toBe('item:two-sum');
  });
});

describe('orbit comments-only entities', () => {
  it('keeps votes to entities with a mental picture to grade', () => {
    expect(orbitOffersReactions('item')).toBe(true);
    expect(orbitOffersReactions('memory_room')).toBe(true);
    expect(orbitOffersReactions('scene')).toBe(true);
    expect(orbitOffersReactions('plan_template')).toBe(false);
    expect(orbitOffersReactions('article')).toBe(false);
    expect(orbitOffersReactions('course')).toBe(false);
    expect(orbitOffersReactions('topic')).toBe(false);
  });

  it.skipIf(!existsSync(goModels))('matches the server list in internal/orbit/models.go', () => {
    const source = readFileSync(goModels, 'utf8');
    const block = /var commentsOnly = map\[string\]bool\{([\s\S]*?)\n\}/.exec(source)?.[1];
    expect(block).toBeDefined();
    const server = [...block!.matchAll(/(Entity[A-Za-z]+):\s*true/g)].map(
      (match) => GO_ENTITY_CONSTANTS[match[1]!],
    );
    const client = Object.values(GO_ENTITY_CONSTANTS).filter((kind) => !orbitOffersReactions(kind));
    expect(server.sort()).toEqual(client.sort());
  });
});
