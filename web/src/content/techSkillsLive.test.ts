import { describe, expect, it } from 'vitest';
import { mergeById } from './mergeById';
import type { TechSkillDef } from './techSkills.data';
import {
  getLiveTechSkillCategories,
  getLiveTechSkills,
  getTechSkillsGeneration,
  setLiveTechSkills,
} from './techSkillsLive';

const rich: TechSkillDef = {
  id: 'typescript',
  name: 'TypeScript',
  kind: 'language',
  categoryIds: ['language'],
  summary: 'Typed JS',
  description: 'A typed superset of JavaScript used for large frontends and Node services.',
  whenToUse: ['Large apps', 'Shared libraries'],
  whenNot: ['Tiny scripts'],
  pitfalls: [
    { title: 'any', detail: 'Escape hatch' },
    { title: 'Over-typing', detail: 'Keep useful' },
  ],
  interviewAngles: [
    { prompt: 'Structural typing?', notes: 'By shape' },
    { prompt: 'unknown?', notes: 'Narrow first' },
  ],
  cheatSheet: [
    { term: 'generic', meaning: 'Type parameter' },
    { term: 'interface', meaning: 'Shape' },
  ],
  docsUrl: 'https://www.typescriptlang.org/docs/',
  reviewPoints: [{ point: 'Erasure' }, { point: 'Generics' }, { point: 'Narrowing' }],
  usageExamples: [{ title: 'Typed fn', lang: 'ts', code: 'const n: number = 1;' }],
  related: [],
  icon: 'FileCode',
};

describe('mergeById', () => {
  it('keeps fallback order, swaps in live twins and appends live-only entries', () => {
    expect(
      mergeById(
        [
          { id: 'b', v: 2 },
          { id: 'z', v: 9 },
        ],
        [
          { id: 'a', v: 0 },
          { id: 'b', v: 1 },
        ],
      ),
    ).toEqual([
      { id: 'a', v: 0 },
      { id: 'b', v: 2 },
      { id: 'z', v: 9 },
    ]);
  });
});

describe('techSkillsLive', () => {
  it('keeps the API fields authoritative, including intentionally blank fields', () => {
    const thin: TechSkillDef = {
      id: 'typescript',
      name: 'TypeScript',
      kind: 'language',
      categoryIds: ['language'],
      summary: 'Typed JS from API',
      description: '',
      whenToUse: [],
      whenNot: [],
      pitfalls: [],
      interviewAngles: [],
      cheatSheet: [],
      docsUrl: '',
      reviewPoints: [],
      usageExamples: [],
      related: [],
      icon: '',
    };
    const before = getTechSkillsGeneration();
    setLiveTechSkills({ categories: [{ id: 'language', title: 'Languages' }], skills: [thin] });
    expect(getTechSkillsGeneration()).toBe(before + 1);
    expect(getLiveTechSkills()).toEqual([thin]);
    expect(getLiveTechSkillCategories()).toEqual([{ id: 'language', title: 'Languages' }]);
  });

  it('removes deleted skills and accepts an intentionally empty catalog', () => {
    setLiveTechSkills({ categories: [{ id: 'language', title: 'Languages' }], skills: [rich] });
    setLiveTechSkills({ categories: [], skills: [] });
    expect(getLiveTechSkills()).toEqual([]);
    expect(getLiveTechSkillCategories()).toEqual([]);
    setLiveTechSkills(null);
    expect(getLiveTechSkills()).toEqual([]);
  });
});
