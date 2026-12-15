import { describe, expect, it } from 'vitest';
import {
  ARRAY_CITY_CAST,
  ARRAY_CITY_PALETTES,
  ARRAY_STORY_FORGE_MASTER_PROMPT,
  STORY_FORGE_NESTED_CANVASES,
  buildArrayStoryForgePrompt,
  storyForgePromptStats,
} from './arrayStoryForgePrompt';
import { ARRAY_MEMORY_FAMILIES, ARRAY_MEMORY_PROBLEMS } from '@/content/memorizeArrayData';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';

describe('arrayStoryForgePrompt', () => {
  it('keeps one nested-canvas contract and one cast member per district', () => {
    expect(STORY_FORGE_NESTED_CANVASES.map(({ id }) => id)).toEqual([
      'city',
      'district',
      'landmark',
      'mechanism',
    ]);
    expect(ARRAY_CITY_CAST.map(({ family }) => family)).toEqual(
      ARRAY_MEMORY_FAMILIES.map(({ id }) => id),
    );
    expect(Object.keys(ARRAY_CITY_PALETTES)).toEqual(ARRAY_MEMORY_FAMILIES.map(({ id }) => id));
    expect(ARRAY_STORY_FORGE_MASTER_PROMPT).toContain('Method of loci');
    expect(ARRAY_STORY_FORGE_MASTER_PROMPT).toContain('Ticket Raven');
    expect(ARRAY_STORY_FORGE_MASTER_PROMPT).toContain('Palette:');
  });

  it('builds a problem-scoped prompt with the active landmark brief', () => {
    const problem = ARRAY_MEMORY_PROBLEMS[0]!;
    const prompt = buildArrayStoryForgePrompt({
      mode: 'problem',
      problemId: problem.id,
      creativeBrief: 'Make the gate smell like rain.',
    });

    expect(prompt).toContain(`Mode: problem`);
    expect(prompt).toContain(problem.title);
    expect(prompt).toContain(problem.invariant);
    expect(prompt).toContain(MEMORY_SCENE_VISUALS[problem.id].memoryHook);
    expect(prompt).toContain(MEMORY_SCENE_VISUALS[problem.id].description);
    expect(prompt).toContain('Make the gate smell like rain.');
    expect(prompt).toContain('active-recall quiz');
  });

  it('builds district and city prompts without dropping family coverage', () => {
    const district = buildArrayStoryForgePrompt({
      mode: 'district',
      familyId: 'windows-train',
    });
    const city = buildArrayStoryForgePrompt({ mode: 'city' });

    expect(district).toContain('Windows Train');
    expect(district).toContain('Seed, Slide, Shrink');
    expect(city).toContain('Lookup Gate');
    expect(city).toContain('Sorting Observatory');
    expect(storyForgePromptStats(city).problems).toBe(ARRAY_MEMORY_PROBLEMS.length);
    expect(storyForgePromptStats(city).words).toBeGreaterThan(500);
  });
});
