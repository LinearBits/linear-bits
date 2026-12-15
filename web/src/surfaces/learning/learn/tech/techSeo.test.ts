import { describe, expect, it } from 'vitest';
import type { TechSkillCategoryDef, TechSkillDef } from '@/content/techSkills.data';
import { seoRoute } from '@/lib/seo';
import { buildTechSeo } from './techSeo';

const ORIGIN = 'https://linearpad.linearbits.com';
const route = seoRoute('learn-tech');

const CATEGORIES: TechSkillCategoryDef[] = [
  { id: 'databases', title: 'Databases' },
  { id: 'languages', title: 'Languages' },
];

const SKILLS: TechSkillDef[] = [
  {
    id: 'redis',
    name: 'Redis',
    kind: 'tool',
    categoryIds: ['databases'],
    summary: 'In-memory key-value store used for caching and queues.',
  },
  {
    id: 'go',
    name: 'Go',
    kind: 'language',
    categoryIds: [],
    summary: 'Statically typed language with first-class concurrency.',
  },
];

function build(selectedId: string) {
  return buildTechSeo({
    origin: ORIGIN,
    route,
    skills: SKILLS,
    categories: CATEGORIES,
    selectedId,
  });
}

describe('buildTechSeo — list', () => {
  const seo = build('');

  it('uses the route title but stays source-dark for launch', () => {
    expect(seo.title).toBe(route.title);
    expect(seo.robots).toBe('noindex,nofollow');
    expect(seo.path).toBeUndefined();
    expect(seo.structuredData).toBeUndefined();
  });
});

describe('buildTechSeo — entry', () => {
  const seo = build('redis');

  it('titles and describes the entry itself', () => {
    expect(seo.title).toBe('Redis · LinearBits');
    expect(seo.description).toBe('In-memory key-value store used for caching and queues.');
    expect(seo.robots).toBe('noindex,nofollow');
    expect(seo.path).toBeUndefined();
  });
});

describe('buildTechSeo — unknown id', () => {
  it('falls back to the list title without publishing a canonical', () => {
    const seo = build('not-a-skill');
    expect(seo.path).toBeUndefined();
    expect(seo.title).toBe(route.title);
  });
});
