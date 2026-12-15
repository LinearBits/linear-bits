import { describe, expect, it } from 'vitest';
import type { TechSkillDef } from '@/content/techSkills.data';
import { matchRange, scoreSkill, searchSkills } from './techSearch';

const skill = (over: Partial<TechSkillDef> & Pick<TechSkillDef, 'id' | 'name'>): TechSkillDef => ({
  kind: 'tool',
  categoryIds: [],
  summary: '',
  ...over,
});

const KUBERNETES = skill({
  id: 'kubernetes',
  name: 'Kubernetes',
  aliases: ['k8s'],
  summary: 'Container orchestration.',
});
const REDIS = skill({
  id: 'redis',
  name: 'Redis',
  summary: 'In-memory store often used as a Kubernetes sidecar cache.',
});
const KOTLIN = skill({ id: 'kotlin', name: 'Kotlin', kind: 'language', summary: 'JVM language.' });

describe('scoreSkill', () => {
  it('ranks exact and alias hits above prefix, and prefix above prose', () => {
    expect(scoreSkill(KUBERNETES, 'kubernetes')).toBeGreaterThan(scoreSkill(KUBERNETES, 'kube'));
    expect(scoreSkill(KUBERNETES, 'k8s')).toBeGreaterThan(scoreSkill(KOTLIN, 'k'));
    expect(scoreSkill(KOTLIN, 'kot')).toBeGreaterThan(scoreSkill(REDIS, 'kubernetes'));
  });

  it('returns a negative score when nothing matches', () => {
    expect(scoreSkill(KOTLIN, 'zzz')).toBeLessThan(0);
  });
});

describe('searchSkills', () => {
  it('puts the name match ahead of a summary-only match', () => {
    const results = searchSkills([REDIS, KUBERNETES], 'kubernetes', 'all');
    expect(results.map((s) => s.id)).toEqual(['kubernetes', 'redis']);
  });

  it('finds entries by alias', () => {
    expect(searchSkills([REDIS, KUBERNETES], 'k8s', 'all').map((s) => s.id)).toEqual([
      'kubernetes',
    ]);
  });

  it('applies the kind filter and keeps catalog order when idle', () => {
    expect(searchSkills([REDIS, KUBERNETES, KOTLIN], '', 'all').map((s) => s.id)).toEqual([
      'redis',
      'kubernetes',
      'kotlin',
    ]);
    expect(searchSkills([REDIS, KUBERNETES, KOTLIN], '', 'language').map((s) => s.id)).toEqual([
      'kotlin',
    ]);
  });
});

describe('matchRange', () => {
  it('reports the first case-insensitive hit', () => {
    expect(matchRange('Kubernetes', 'BERN')).toEqual([2, 6]);
    expect(matchRange('Kubernetes', 'zzz')).toBeNull();
    expect(matchRange('Kubernetes', '  ')).toBeNull();
  });
});
