import type {
  PackLessonAnatomy,
  PackLessonBook,
  PackLessonComicPanel,
  PackLessonNestedCircles,
  PackLessonQuizQuestion,
  PackLessonVerbFlow,
} from './lessonBook.js';
import type { PackCurriculum, PackLessonBlock } from './packCurriculum.js';

type Mutable<T> = T extends object ? { -readonly [K in keyof T]: Mutable<T[K]> } : T;

export type AuthoredLessonBlock = Mutable<PackLessonBlock>;

export interface AuthoredLesson {
  id: string;
  title: string;
  summary?: string;
  estimatedMinutes?: number;
  tags?: string[];
  blocks: AuthoredLessonBlock[];
}

export interface AuthoredCourseItem {
  id: string;
  kind: 'reading' | 'quiz';
  title?: string;
  summary?: string;
  estimatedMinutes?: number;
  prereqs?: string[];
  curriculumRole?: 'core' | 'assessment' | 'reference';
  requiredForCompletion?: boolean;
  skillIds?: string[];
  learningObjectives?: string[];
  contentVersion?: string;
  passPct?: number;
}

export interface AuthoredCourse {
  id: string;
  title: string;
  summary?: string;
  icon?: string;
  topics: { id: string; title: string; summary?: string; items: AuthoredCourseItem[] }[];
}

export interface AuthoredCheckpointMetadata {
  id: string;
  courseId: string;
  title: string;
  summary?: string;
  passPct: number;
  contentVersion: string;
}

export interface AuthoredCheckpoint extends AuthoredCheckpointMetadata {
  questions: {
    id: string;
    prompt: string;
    explain?: string;
    choices: { label: string; correct?: boolean }[];
  }[];
}

export interface CourseChapterNavigation {
  id: string;
  title: string;
  summary: string;
  description: string;
  icon: string;
}

export interface CoursePackNavigation {
  courseId: string;
  title: string;
  summary: string;
  icon: string;
  accent: { c1: string; c2: string };
  chapters: CourseChapterNavigation[];
}

export interface AuthoredCourseNavigation {
  summary: string;
  accent: CoursePackNavigation['accent'];
  chapters: Readonly<Record<string, Partial<Omit<CourseChapterNavigation, 'id'>>>>;
}

export function appendCourseCheckpoint(
  course: AuthoredCourse,
  checkpoint: AuthoredCheckpointMetadata,
  learningObjectives: string[],
): AuthoredCourse {
  const prerequisiteId = course.topics
    .flatMap((topic) => topic.items)
    .reverse()
    .find(
      (item) => item.requiredForCompletion !== false && item.curriculumRole !== 'reference',
    )?.id;

  return {
    ...course,
    topics: [
      ...course.topics,
      {
        id: `${course.id}-checkpoint-topic`,
        title: 'Course checkpoint',
        ...(checkpoint.summary ? { summary: checkpoint.summary } : {}),
        items: [
          {
            id: checkpoint.id,
            kind: 'quiz',
            title: checkpoint.title,
            ...(checkpoint.summary ? { summary: checkpoint.summary } : {}),
            estimatedMinutes: 8,
            ...(prerequisiteId ? { prereqs: [prerequisiteId] } : {}),
            curriculumRole: 'assessment',
            requiredForCompletion: true,
            skillIds: [course.id, 'course-checkpoint'],
            learningObjectives,
            contentVersion: checkpoint.contentVersion,
            passPct: checkpoint.passPct,
          },
        ],
      },
    ],
  };
}

export function buildCoursePackNavigation(
  course: AuthoredCourse,
  authored: AuthoredCourseNavigation,
): CoursePackNavigation {
  const topics = course.topics.filter((topic) =>
    topic.items.some((item) => item.kind === 'reading'),
  );
  const topicIds = new Set(topics.map((topic) => topic.id));
  for (const chapterId of Object.keys(authored.chapters)) {
    if (!topicIds.has(chapterId)) throw new Error(`Unknown course chapter ${chapterId}`);
  }
  for (const stop of [authored.accent.c1, authored.accent.c2]) {
    if (!/^#[0-9a-f]{6}$/i.test(stop)) throw new Error(`Invalid course accent ${stop}`);
  }
  return {
    courseId: course.id,
    title: course.title,
    summary: authored.summary,
    icon: course.icon ?? 'BookOpen',
    accent: authored.accent,
    chapters: topics.map((topic) => {
      const presentation = authored.chapters[topic.id];
      return {
        id: topic.id,
        title: presentation?.title ?? topic.title,
        summary: presentation?.summary ?? topic.summary ?? '',
        description: presentation?.description ?? '',
        icon: presentation?.icon ?? 'BookOpen',
      };
    }),
  };
}

export function buildCurriculumNavigation(
  course: {
    id: string;
    title: string;
    summary?: string;
    topics: readonly {
      id: string;
      title: string;
      summary?: string;
      lessons?: readonly { id: string }[];
    }[];
  },
  authored: AuthoredCourseNavigation,
  icon = 'BookOpen',
): CoursePackNavigation {
  return buildCoursePackNavigation(
    {
      id: course.id,
      title: course.title,
      ...(course.summary ? { summary: course.summary } : {}),
      icon,
      topics: course.topics.map((topic) => ({
        id: topic.id,
        title: topic.title,
        ...(topic.summary ? { summary: topic.summary } : {}),
        items: (topic.lessons ?? []).map(({ id }) => ({ id, kind: 'reading' as const })),
      })),
    },
    authored,
  );
}

function lessonBookFromNotebook(raw: {
  comic?: unknown;
  [section: string]: unknown;
}): PackLessonBook {
  const book: PackLessonBook = {};
  const def = raw.definition as PackLessonBook['definition'] | undefined;
  if (def && typeof def.keyword === 'string' && Array.isArray(def.examples)) {
    book.definition = { keyword: def.keyword, examples: def.examples };
  }
  const anatomy = raw.anatomy as PackLessonAnatomy | undefined;
  if (anatomy && typeof anatomy.title === 'string' && Array.isArray(anatomy.lines)) {
    book.anatomy = anatomy;
  }
  const nestedCircles = raw.nestedCircles as PackLessonNestedCircles | undefined;
  if (
    nestedCircles &&
    typeof nestedCircles.title === 'string' &&
    Array.isArray(nestedCircles.chain)
  ) {
    book.nestedCircles = nestedCircles;
  }
  const verbFlow = raw.verbFlow as PackLessonVerbFlow | undefined;
  if (verbFlow && typeof verbFlow.title === 'string' && Array.isArray(verbFlow.verbs)) {
    book.verbFlow = verbFlow;
  }
  const comic = raw.comic as
    | { title?: unknown; panels?: readonly PackLessonComicPanel[] }
    | undefined;
  if (
    comic &&
    typeof comic.title === 'string' &&
    Array.isArray(comic.panels) &&
    comic.panels.length === 2
  ) {
    book.comic = {
      title: comic.title,
      panels: [comic.panels[0]!, comic.panels[1]!],
    };
  }
  const quiz = raw.quiz as
    | PackLessonQuizQuestion[]
    | { questions?: readonly PackLessonQuizQuestion[] }
    | undefined;
  const questions = Array.isArray(quiz) ? quiz : quiz?.questions;
  if (Array.isArray(questions) && questions.length > 0) {
    book.quiz = questions;
  }
  return book;
}

export function buildAuthoredCourseCurriculum({
  packId,
  version,
  course,
  lessons,
  checkpoint,
  notebooks,
}: {
  packId: string;
  version: string;
  course: AuthoredCourse;
  lessons: readonly AuthoredLesson[];
  checkpoint: AuthoredCheckpoint;
  notebooks: Readonly<Record<string, { comic?: unknown; [section: string]: unknown }>>;
}) {
  const lessonsById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const seenItems = new Set<string>();
  let checkpointPlaced = false;
  if (lessonsById.size !== lessons.length || checkpoint.courseId !== course.id) {
    throw new Error(`Invalid source identity for course ${course.id}`);
  }
  const topics = course.topics.map((topic) => {
    const readings = [];
    const checkpoints = [];
    for (const item of topic.items) {
      if (seenItems.has(item.id)) throw new Error(`Repeated course item ${item.id}`);
      seenItems.add(item.id);
      const shared = {
        prereqs: item.prereqs ?? [],
        skillIds: [...new Set(item.skillIds)],
        learningObjectives: item.learningObjectives ?? [],
      };
      if (item.kind === 'reading') {
        const lesson = lessonsById.get(item.id);
        const notebook = notebooks[item.id];
        if (!lesson || !item.contentVersion || !notebook) {
          throw new Error(`Incomplete lesson source for ${item.id}`);
        }
        lessonsById.delete(item.id);
        const { comic, ...notebookContent } = notebook;
        const book = lessonBookFromNotebook(notebook);
        readings.push({
          ...lesson,
          book,
          notebookContent,
          ...(comic ? { notebookComic: comic } : {}),
          contentVersion: item.contentVersion,
          ...shared,
        });
      } else {
        if (item.id !== checkpoint.id) throw new Error(`Unexpected checkpoint ${item.id}`);
        checkpointPlaced = true;
        checkpoints.push({
          id: item.id,
          title: checkpoint.title,
          summary: checkpoint.summary ?? '',
          estimatedMinutes: item.estimatedMinutes ?? 8,
          contentVersion: checkpoint.contentVersion,
          ...shared,
          questions: checkpoint.questions.map((question) => ({
            ...question,
            choices: question.choices.map((choice, index) => ({
              id: `${question.id}-${index + 1}`,
              label: choice.label,
              correct: Boolean(choice.correct),
            })),
          })),
        });
      }
    }
    return {
      id: topic.id,
      title: topic.title,
      summary: topic.summary ?? '',
      lessons: readings,
      problems: [],
      checkpoints,
    };
  });
  if (
    !checkpointPlaced ||
    lessonsById.size ||
    Object.keys(notebooks).some((id) => !seenItems.has(id))
  ) {
    throw new Error(`Unplaced course source for ${course.id}`);
  }
  return {
    packId,
    version,
    courses: [{ id: course.id, title: course.title, summary: course.summary ?? '', topics }],
  } satisfies PackCurriculum;
}

export { applyCourseItemOverrides, withChapterCheckpoints } from './coursePackHelpers.js';
export type {
  AuthoredChapterCheckpoint,
  ChapterCheckpointOptions,
  CourseItemOverrides,
} from './coursePackHelpers.js';
