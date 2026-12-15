import { describe, expect, it } from 'vitest';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { CHECKPOINT_LIST } from './checkpoints';
import { auditCurriculumContract } from './curriculumContract';
import { promotedReferencePluginIds } from './foundationCourses';

describe('curriculum contract', () => {
  it('closes teach-practice-assess coverage for all 22 categories', () => {
    const results = auditCurriculumContract(authoringCatalog);
    expect(results).toHaveLength(22);
    expect(results.every((result) => result.status === 'ready')).toBe(true);
    expect(results.every((result) => result.foundationLessonCount > 0)).toBe(true);
    expect(results.every((result) => result.corePracticeCount > 0)).toBe(true);
    expect(results.every((result) => result.checkpointCount > 0)).toBe(true);
    expect(results.some((result) => result.categoryId.startsWith('go-'))).toBe(false);
  });

  it('promotes each selected plugin once and keeps every remaining bank item optional', () => {
    for (const pluginId of promotedReferencePluginIds) {
      const occurrences = authoringCatalog.items.filter((item) => item.pluginId === pluginId);
      expect(occurrences).toHaveLength(1);
      expect(occurrences[0]).toMatchObject({
        curriculumRole: 'practice',
        requiredForCompletion: true,
      });
    }
    for (const item of authoringCatalog.items.filter(
      (candidate) => candidate.curriculumRole === 'reference',
    )) {
      expect(item.requiredForCompletion).toBe(false);
    }
  });

  it('keeps every checkpoint substantive, explained, and thresholded', () => {
    for (const checkpoint of CHECKPOINT_LIST) {
      expect(checkpoint.passPct).toBeGreaterThanOrEqual(70);
      expect(checkpoint.questions.length).toBeGreaterThanOrEqual(3);
      for (const question of checkpoint.questions) {
        expect(question.explain?.trim()).not.toBe('');
        expect(question.choices.length).toBeGreaterThanOrEqual(3);
        expect(question.choices.filter((choice) => choice.correct)).toHaveLength(1);
      }
    }
  });
});
