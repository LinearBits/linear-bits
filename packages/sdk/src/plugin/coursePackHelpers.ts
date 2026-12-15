import type {
  AuthoredCourse,
  AuthoredCourseItem,
  AuthoredLesson,
} from './courseAuthoring.js';
import type { PackCurriculum } from './packCurriculum.js';

export interface AuthoredChapterCheckpoint {
  readonly topicId: string;
  readonly id: string;
  readonly title: string;
  readonly summary?: string;
  readonly estimatedMinutes?: number;
  readonly contentVersion: string;
  readonly learningObjectives: readonly string[];
  readonly questions: readonly {
    readonly id: string;
    readonly prompt: string;
    readonly explain?: string;
    readonly choices: readonly { readonly label: string; readonly correct?: boolean }[];
  }[];
}

export interface ChapterCheckpointOptions {
  readonly defaultEstimatedMinutes?: number;
  readonly language?: string;
  readonly useQuestionCountAsMinutes?: boolean;
}

/** Appends each chapter checkpoint to its topic after that chapter's last lesson. */
export function withChapterCheckpoints(
  curriculum: PackCurriculum,
  checkpoints: readonly AuthoredChapterCheckpoint[],
  options: ChapterCheckpointOptions = {},
): PackCurriculum {
  const defaultMinutes = options.defaultEstimatedMinutes ?? 5;
  const placed = new Set<string>();
  const courses = curriculum.courses.map((course) => {
    const itemIds = new Set(
      course.topics.flatMap((topic) => [
        ...(topic.lessons ?? []).map(({ id }) => id),
        ...(topic.checkpoints ?? []).map(({ id }) => id),
      ]),
    );
    return {
      ...course,
      topics: course.topics.map((topic) => {
        const matches = checkpoints.filter(({ topicId }) => topicId === topic.id);
        if (!matches.length) return topic;
        const lastLesson = topic.lessons?.[topic.lessons.length - 1];
        if (matches.length > 1 || !lastLesson) {
          throw new Error(`Chapter ${topic.id} needs exactly one checkpoint after its lessons`);
        }
        const [checkpoint] = matches as [AuthoredChapterCheckpoint];
        if (itemIds.has(checkpoint.id)) throw new Error(`Repeated course item ${checkpoint.id}`);
        itemIds.add(checkpoint.id);
        placed.add(checkpoint.id);
        return {
          ...topic,
          checkpoints: [
            ...(topic.checkpoints ?? []),
            {
              id: checkpoint.id,
              title: checkpoint.title,
              summary: checkpoint.summary ?? '',
              estimatedMinutes: options.useQuestionCountAsMinutes
                ? checkpoint.questions.length
                : (checkpoint.estimatedMinutes ?? defaultMinutes),
              contentVersion: checkpoint.contentVersion,
              prereqs: [lastLesson.id],
              skillIds: options.language
                ? [topic.id, course.id, options.language, 'chapter-checkpoint']
                : [topic.id, course.id, 'chapter-checkpoint'],
              learningObjectives: [...checkpoint.learningObjectives],
              questions: checkpoint.questions.map((question) => ({
                id: question.id,
                prompt: question.prompt,
                choices: question.choices.map((choice, index) => ({
                  id: `${question.id}-${index + 1}`,
                  label: choice.label,
                  correct: Boolean(choice.correct),
                })),
                ...(question.explain !== undefined ? { explain: question.explain } : {}),
              })),
            },
          ],
        };
      }),
    };
  });
  const unplaced = checkpoints.filter(({ id }) => !placed.has(id));
  if (unplaced.length) {
    throw new Error(`Unplaced chapter checkpoints: ${unplaced.map(({ id }) => id).join(', ')}`);
  }
  return { ...curriculum, courses };
}

export interface CourseItemOverrides {
  readonly lessonContentVersions?: Readonly<Record<string, string>>;
  readonly formatReadingObjective?: (item: AuthoredCourseItem, lessonTitle: string) => string;
  readonly checkpointEstimatedMinutes?: Readonly<Record<string, number>>;
}

/** Applies per-lesson content versions, custom reading objective leads, and checkpoint durations. */
export function applyCourseItemOverrides(
  course: AuthoredCourse,
  lessons: readonly AuthoredLesson[],
  overrides: CourseItemOverrides,
): AuthoredCourse {
  const titles = new Map(lessons.map((lesson) => [lesson.id, lesson.title]));
  return {
    ...course,
    topics: course.topics.map((topic) => ({
      ...topic,
      items: topic.items.map((item) => {
        if (item.kind === 'quiz') {
          const minutes = overrides.checkpointEstimatedMinutes?.[item.id];
          return minutes !== undefined ? { ...item, estimatedMinutes: minutes } : item;
        }
        const version = overrides.lessonContentVersions?.[item.id] ?? item.contentVersion;
        const objectives = overrides.formatReadingObjective
          ? [
              overrides.formatReadingObjective(item, titles.get(item.id) ?? item.id),
              ...(item.learningObjectives ?? []).slice(1),
            ]
          : item.learningObjectives;
        return {
          ...item,
          ...(version !== undefined ? { contentVersion: version } : {}),
          ...(objectives !== undefined ? { learningObjectives: objectives } : {}),
        };
      }),
    })),
  };
}
