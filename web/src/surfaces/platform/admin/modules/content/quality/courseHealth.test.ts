import { describe, expect, it } from 'vitest';
import type { ApiContentCourse } from '@linearbits/shared/api/types';
import { getCheckpoint } from '@/content/checkpoints';
import { getLesson } from '@/content/lessons';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  orderDraftsByPrerequisites,
  validateCatalogHealth,
  validateCourseHealth,
} from './courseHealth';

function releaseCourseMatrix(): ApiContentCourse[] {
  return authoringCatalog.courses.map((entry, courseIndex) => ({
    id: entry.id,
    title: entry.title,
    group: 'release',
    family: 'release',
    sortOrder: courseIndex,
    problemCount: entry.topics
      .flatMap((topic) => topic.items)
      .filter((item) => item.kind === 'problem').length,
    topics: entry.topics.map((topic, topicIndex) => ({
      id: topic.id,
      title: topic.title,
      sortOrder: topicIndex,
      items: topic.items.map((item, itemIndex) => {
        const lesson = item.kind === 'reading' ? getLesson(item.lessonId ?? item.id) : undefined;
        const passPct =
          item.kind === 'quiz' ? (item.passPct ?? getCheckpoint(item.id)?.passPct) : item.passPct;
        return {
          id: item.id,
          courseId: item.courseId,
          topicId: item.topicId,
          kind: item.kind,
          ...(item.pluginId ? { problemId: item.pluginId, pluginId: item.pluginId } : {}),
          title: item.title,
          prereqs: item.prereqs,
          sortOrder: itemIndex,
          ...(item.lessonBody
            ? { lessonBody: item.lessonBody }
            : lesson
              ? { lessonBody: { kind: 'lesson' as const, blocks: lesson.blocks } }
              : {}),
          curriculumRole: item.curriculumRole,
          requiredForCompletion: item.requiredForCompletion,
          skillIds: item.skillIds,
          learningObjectives: item.learningObjectives,
          contentVersion: item.contentVersion,
          ...(passPct ? { passPct } : {}),
          published: true,
          archived: false,
        };
      }),
    })),
  }));
}

function course(items: ApiContentCourse['topics'][number]['items']): ApiContentCourse {
  return {
    id: 'arrays',
    title: 'Arrays',
    group: 'curated',
    family: 'Algorithms',
    problemCount: 1,
    topics: [{ id: 'foundation', title: 'Foundation', items }],
  };
}

describe('validateCourseHealth', () => {
  it('keeps all release courses clear of blockers', () => {
    const courses = releaseCourseMatrix();
    const results = validateCatalogHealth(courses, 'production-parity');
    expect(results.map((result) => result.courseId)).toEqual(courses.map((course) => course.id));
    expect(
      results.flatMap((result) =>
        result.issues
          .filter((issue) => issue.severity === 'error')
          .map((issue) => `${result.courseId}: ${issue.code}`),
      ),
    ).toEqual([]);
  });
  it('accepts a complete teacher-authored course contract', () => {
    const result = validateCourseHealth(
      course([
        {
          id: 'lesson',
          kind: 'reading',
          title: 'Foundation',
          curriculumRole: 'core',
          requiredForCompletion: true,
          learningObjectives: ['Explain the invariant'],
          skillIds: ['arrays'],
        },
        {
          id: 'practice',
          kind: 'problem',
          title: 'Practice',
          curriculumRole: 'practice',
          requiredForCompletion: true,
        },
        {
          id: 'checkpoint',
          kind: 'quiz',
          title: 'Checkpoint',
          curriculumRole: 'assessment',
          requiredForCompletion: true,
          learningObjectives: ['Choose the correct pattern'],
          skillIds: ['arrays'],
          passPct: 100,
        },
      ]),
      '2026-07-23T12:00:00Z',
    );
    expect(result.status).toBe('healthy');
    expect(result.requiredItems).toBe(3);
    expect(result.issues).toEqual([]);
  });

  it('blocks a checkpoint below the published 100% pass mark', () => {
    const result = validateCourseHealth(
      course([{ id: 'checkpoint', kind: 'quiz', title: 'Checkpoint', passPct: 85 }]),
    );

    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: 'invalid_pass_threshold', itemId: 'checkpoint' }),
    );
  });

  it('counts an authored runnable challenge as curated practice', () => {
    const result = validateCourseHealth(
      course([
        {
          id: 'lesson',
          kind: 'reading',
          title: 'Foundation',
          curriculumRole: 'core',
          requiredForCompletion: true,
          learningObjectives: ['Explain the invariant'],
          skillIds: ['arrays'],
          lessonBody: {
            blocks: [
              {
                kind: 'code',
                run: { expectedStdout: 'ok', challenge: 'Change the boundary and rerun.' },
              },
            ],
          },
        },
        {
          id: 'checkpoint',
          kind: 'quiz',
          title: 'Checkpoint',
          curriculumRole: 'assessment',
          requiredForCompletion: true,
          learningObjectives: ['Choose the correct pattern'],
          skillIds: ['arrays'],
          passPct: 100,
        },
      ]),
    );

    expect(result.status).toBe('healthy');
    expect(result.issues).toEqual([]);
  });

  it('reports missing learning stages and broken bindings', () => {
    const result = validateCourseHealth(
      course([
        {
          id: 'checkpoint',
          kind: 'quiz',
          title: 'Checkpoint',
          prereqs: ['missing-lesson'],
        },
      ]),
    );
    expect(result.status).toBe('blocked');
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        'missing_foundation_lesson',
        'missing_core_practice',
        'missing_learning_objectives',
        'missing_skill_binding',
        'broken_prerequisite',
        'invalid_pass_threshold',
      ]),
    );
  });

  it('accepts a published prerequisite in another active course', () => {
    const foundation = {
      ...course([{ id: 'shared-lesson', kind: 'reading', title: 'Shared', published: true }]),
      id: 'basics',
    };
    const dependent = course([
      {
        id: 'dependent',
        kind: 'quiz',
        title: 'Dependent',
        prereqs: ['shared-lesson'],
        published: true,
        passPct: 100,
      },
    ]);
    const results = validateCatalogHealth([foundation, dependent]);
    expect(results[1]!.issues.some((issue) => issue.code === 'broken_prerequisite')).toBe(false);

    foundation.topics[0]!.items[0]!.published = false;
    const blocked = validateCatalogHealth([foundation, dependent]);
    expect(blocked[1]!.issues.some((issue) => issue.code === 'broken_prerequisite')).toBe(true);
  });

  it('orders draft publication after prerequisites and rejects cycles', () => {
    const matrix = course([
      { id: 'dependent', kind: 'quiz', title: 'Dependent', prereqs: ['foundation'] },
      { id: 'foundation', kind: 'reading', title: 'Foundation' },
    ]);
    expect(orderDraftsByPrerequisites(['dependent', 'foundation'], [matrix])).toEqual([
      'foundation',
      'dependent',
    ]);
    matrix.topics[0]!.items[1]!.prereqs = ['dependent'];
    expect(orderDraftsByPrerequisites(['dependent', 'foundation'], [matrix])).toBeNull();
  });

  it('blocks required drafts while optional reference drafts stay out of completion', () => {
    const result = validateCourseHealth(
      course([
        {
          id: 'lesson',
          kind: 'reading',
          title: 'Foundation',
          curriculumRole: 'core',
          requiredForCompletion: true,
          published: false,
          learningObjectives: ['Explain the invariant'],
          skillIds: ['arrays'],
        },
        {
          id: 'practice',
          kind: 'problem',
          title: 'Practice',
          curriculumRole: 'practice',
          requiredForCompletion: true,
          published: true,
        },
        {
          id: 'checkpoint',
          kind: 'quiz',
          title: 'Checkpoint',
          curriculumRole: 'assessment',
          requiredForCompletion: true,
          published: true,
          learningObjectives: ['Choose the correct pattern'],
          skillIds: ['arrays'],
          passPct: 100,
        },
        {
          id: 'reference',
          kind: 'problem',
          title: 'Reference bank',
          curriculumRole: 'reference',
          requiredForCompletion: false,
          published: false,
        },
      ]),
    );
    expect(result.status).toBe('blocked');
    expect(
      result.issues.filter((issue) => issue.code === 'unpublished_required_item'),
    ).toHaveLength(1);
    expect(result.requiredItems).toBe(3);
  });
});
