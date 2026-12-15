import { describe, expect, it } from 'vitest';
import {
  buildCatalogWithMath,
  catalogItemAliasEntries,
} from '@/plugins/authoringCatalog.testSupport';
import { canonicalProblemDifficulty } from './difficultyMeta';
import { staticCatalog } from './staticCatalog';

const authoringCatalog = buildCatalogWithMath({ keepAliasedItems: true });
const learnerCatalog = buildCatalogWithMath();

function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicate = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicate.add(value);
    seen.add(value);
  }
  return [...duplicate];
}

describe('authoring catalog parity', () => {
  it('publishes one canonical route and problem binding per item', () => {
    expect(duplicates(authoringCatalog.topics.map((topic) => topic.id))).toEqual([]);
    expect(duplicates(authoringCatalog.items.map((item) => item.id))).toEqual([]);

    const problemBindings = authoringCatalog.items
      .filter((item) => item.kind === 'problem')
      .map((item) => item.pluginId ?? item.id);
    expect(duplicates(problemBindings)).toEqual([]);

    // The authoring corpus keeps retired twins for their art; a learner catalog
    // never lists an alias and opens the item it names.
    for (const [legacyId, canonicalId] of catalogItemAliasEntries) {
      expect(
        learnerCatalog.items.some((item) => item.id === legacyId),
        legacyId,
      ).toBe(false);
      expect(learnerCatalog.getItem(legacyId)?.id, legacyId).toBe(canonicalId);
    }
  });

  it('keeps public deploy-critical metadata complete and authored', () => {
    for (const course of staticCatalog.courses) {
      expect(course.summary?.trim(), course.id).not.toBe('');
      for (const topic of course.topics) {
        expect(topic.summary?.trim(), topic.id).not.toBe('');
      }
    }

    for (const item of staticCatalog.items) {
      expect(item.estimatedMinutes, item.id).toBeGreaterThan(0);
      expect(item.skillIds.length, item.id).toBeGreaterThan(0);
      expect(item.learningObjectives.length, item.id).toBeGreaterThan(0);
      for (const objective of item.learningObjectives) {
        expect(objective, item.id).toMatch(/^[A-Z0-9]/);
        expect(objective, item.id).not.toMatch(
          /^(Explain the core ideas|Demonstrate proficiency|Solve .* independently)/,
        );
      }
      expect(item.contentVersion, item.id).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it('keeps checkpoint and Pattern Quest sequencing explicit', () => {
    for (const item of authoringCatalog.items.filter((candidate) => candidate.kind === 'quiz')) {
      expect(item.prereqs.length, item.id).toBeGreaterThan(0);
      for (const prerequisiteId of item.prereqs) {
        expect(
          authoringCatalog.getItem(prerequisiteId),
          `${item.id} -> ${prerequisiteId}`,
        ).toBeDefined();
      }
      if (item.id.endsWith('-pattern-quest')) {
        expect(item.requiredForCompletion, item.id).toBe(false);
        expect(item.learningObjectives, item.id).toHaveLength(3);
        expect(item.learningObjectives[0]).toMatch(/^Recognize /);
        expect(item.learningObjectives[1]).toMatch(/^Distinguish /);
        expect(item.learningObjectives[2]).toMatch(/^Justify /);
      }
    }
  });

  it('uses the calibrated difficulty everywhere for bundled problems', () => {
    for (const item of authoringCatalog.items.filter((candidate) => candidate.kind === 'problem')) {
      expect(item.difficulty, item.id).toBe(canonicalProblemDifficulty(item, item.difficulty));
    }
  });

  it('keeps Go lesson versions on the authored 1.2 line', () => {
    const goLessons = authoringCatalog.items.filter(
      (item) => item.courseId === 'golang-tiny' && item.kind === 'reading',
    );
    expect(goLessons).toHaveLength(48);
    expect(goLessons.filter((item) => item.contentVersion === '1.2.0')).toHaveLength(10);
    expect(goLessons.filter((item) => item.contentVersion === '1.2.1')).toHaveLength(26);
    expect(goLessons.filter((item) => item.contentVersion === '1.2.2')).toHaveLength(4);
    expect(goLessons.filter((item) => item.contentVersion === '1.0.0')).toHaveLength(8);
  });
});
