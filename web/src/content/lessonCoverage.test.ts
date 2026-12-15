import { describe, expect, it } from 'vitest';
import { curatedCourses } from './courses';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { hasLesson, LESSON_LIST } from './lessons';

const CORE_COURSE_IDS = new Set([
  'backtracking',
  'graphs',
  'binary-search',
  'dynamic-programming',
  'arrays',
  'trees',
  'heaps',
  'linked-lists',
  'greedy',
]);
const curatedCoreCourses = curatedCourses.filter((course) => CORE_COURSE_IDS.has(course.id));
/**
 * Courses that teach transfer across problems other courses own: their lesson
 * cards point at problems wherever they live (each problem keeps one home),
 * so they are held to "the card opens a real problem" instead of "the problem
 * sits in the lesson's own topic". twoPointerMemoryFamily.test.ts pins which
 * problems the Two-Pointer Memory Class must link. Only core courses, whose
 * checkpoints gate on topic practice, keep every lesson card inside its topic;
 * a foundation lesson elsewhere links the problem that best fits its technique,
 * usually in its course's problem bank.
 */
const CROSS_COURSE_CLASS_IDS = new Set(['pointer-memory-class']);
const catalogProblemIds = new Set(
  authoringCatalog.items.filter((item) => item.kind === 'problem').map((item) => item.id),
);
const curatedReadings = curatedCourses.flatMap((course) =>
  course.topics.flatMap((topic) =>
    topic.items
      .filter((item) => item.kind === 'reading')
      .map((item) => ({ courseId: course.id, topic, item })),
  ),
);

describe('curated lesson coverage', () => {
  it('gives every problem topic a lesson before practice', () => {
    const missing = curatedCourses.flatMap((course) =>
      course.topics
        .filter((topic) => topic.items.some((item) => item.kind === 'problem'))
        .filter((topic) => {
          const firstProblem = topic.items.findIndex((item) => item.kind === 'problem');
          const firstReading = topic.items.findIndex((item) => item.kind === 'reading');
          return firstReading < 0 || firstReading > firstProblem;
        })
        .map((topic) => `${course.id}/${topic.id}`),
    );

    expect(missing).toEqual([]);
  });

  it('binds every curated reading to authored lesson content', () => {
    const missing = curatedReadings
      .filter(({ item }) => !hasLesson(item.lessonId ?? item.id))
      .map(({ item }) => item.id);

    expect(missing).toEqual([]);
  });

  it('links every required curated core problem from an authored lesson in its own topic', () => {
    const missing = curatedCoreCourses.flatMap((course) =>
      course.topics.flatMap((topic) => {
        const lessons = topic.items
          .filter((item) => item.kind === 'reading')
          .map((item) => LESSON_LIST.find((lesson) => lesson.id === (item.lessonId ?? item.id)));

        return topic.items
          .filter(
            (item) =>
              item.kind === 'problem' &&
              item.requiredForCompletion !== false &&
              item.curriculumRole !== 'reference',
          )
          .filter(
            (problem) =>
              !lessons.some((lesson) =>
                lesson?.blocks.some(
                  (block) => block.kind === 'problemRef' && block.itemId === problem.id,
                ),
              ),
          )
          .map((problem) => `${course.id}/${topic.id}/${problem.id}`);
      }),
    );

    expect(missing).toEqual([]);
  });

  it('authors objectives and prerequisite paths for every required core item', () => {
    const missingObjectives = curatedCoreCourses.flatMap((course) =>
      course.topics.flatMap((topic) =>
        topic.items
          .filter(
            (item) =>
              !item.learningObjectives?.length ||
              item.learningObjectives.some((objective) => !objective.trim()),
          )
          .map((item) => `${course.id}/${topic.id}/${item.id}`),
      ),
    );
    const unsequencedProblems = curatedCoreCourses.flatMap((course) =>
      course.topics.flatMap((topic) =>
        topic.items
          .filter((item) => item.kind === 'problem' && !item.prereqs?.length)
          .map((item) => `${course.id}/${topic.id}/${item.id}`),
      ),
    );

    expect(missingObjectives).toEqual([]);
    expect(unsequencedProblems).toEqual([]);
  });

  it('gates every core checkpoint behind its course final practice', () => {
    const incomplete = curatedCoreCourses.flatMap((course) => {
      const items = course.topics.flatMap((topic) => topic.items);
      const finalPractice = [...items]
        .reverse()
        .find(
          (item) =>
            item.kind === 'problem' &&
            item.requiredForCompletion !== false &&
            item.curriculumRole !== 'reference',
        );
      const checkpoints = items.filter((item) => item.kind === 'quiz');

      return checkpoints
        .filter((checkpoint) => !finalPractice || !checkpoint.prereqs?.includes(finalPractice.id))
        .map(
          (checkpoint) =>
            `${course.id}/${checkpoint.id}->${finalPractice?.id ?? 'missing-practice'}`,
        );
    });

    expect(incomplete).toEqual([]);
  });

  it('keeps authored lesson ids unique and reachable from the curated catalog', () => {
    const lessonIds = LESSON_LIST.map((lesson) => lesson.id);
    const readingLessonIds = new Set(curatedReadings.map(({ item }) => item.lessonId ?? item.id));
    const orphaned = lessonIds.filter((id) => !readingLessonIds.has(id));

    expect(new Set(lessonIds).size).toBe(lessonIds.length);
    expect(orphaned).toEqual([]);
  });

  it('keeps every authored lesson substantive and links practice or a runnable lab', () => {
    const incomplete = curatedReadings.flatMap(({ topic, item }) => {
      const lesson = LESSON_LIST.find((candidate) => candidate.id === (item.lessonId ?? item.id));
      if (!lesson) return [];

      const hasProblemPractice = topic.items.some((candidate) => candidate.kind === 'problem');
      const hasRequiredActivity = hasProblemPractice
        ? lesson.blocks.some((block) => block.kind === 'problemRef')
        : topic.items.some((candidate) => candidate.kind === 'quiz') ||
          lesson.blocks.some(
            (block) =>
              block.kind === 'code' &&
              block.run !== undefined &&
              block.run.expectedStdout !== undefined,
          );
      const isIncomplete =
        !lesson.title.trim() ||
        !lesson.summary?.trim() ||
        !lesson.estimatedMinutes ||
        lesson.estimatedMinutes < 1 ||
        !lesson.tags?.length ||
        !lesson.blocks.some((block) => block.kind === 'keyPoints') ||
        !hasRequiredActivity;

      return isIncomplete ? [lesson.id] : [];
    });

    const brokenRefs = curatedReadings.flatMap(({ courseId, topic, item }) => {
      const lesson = LESSON_LIST.find((candidate) => candidate.id === (item.lessonId ?? item.id));
      const topicProblems = new Set(
        topic.items
          .filter((candidate) => candidate.kind === 'problem')
          .map((candidate) => candidate.id),
      );
      // A cross-course card resolves the way the catalog does (`getItem`
      // canonicalises retired duplicate ids), so it must land on a live problem.
      const crossCourse = CROSS_COURSE_CLASS_IDS.has(courseId) || !CORE_COURSE_IDS.has(courseId);
      const opens = (itemId: string) =>
        crossCourse ? catalogProblemIds.has(canonicalItemId(itemId)) : topicProblems.has(itemId);
      return (lesson?.blocks ?? []).flatMap((block) =>
        block.kind === 'problemRef' && !opens(block.itemId)
          ? [`${courseId}/${topic.id}/${lesson?.id ?? item.id}->${block.itemId}`]
          : [],
      );
    });

    expect(incomplete).toEqual([]);
    expect(brokenRefs).toEqual([]);
  });
});
