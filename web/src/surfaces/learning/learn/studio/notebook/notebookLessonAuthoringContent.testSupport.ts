import algorithmLessonGames from '@linearbits/course-algorithms/lesson-games';
import algorithmLessonStudy from '@linearbits/course-algorithms/lesson-study';
import algorithmNotebooks from '@linearbits/course-algorithms/notebooks';
import algorithmReview from '@linearbits/course-algorithms/review';
import dataStructureLessonGames from '@linearbits/course-data-structures/lesson-games';
import dataStructureLessonStudy from '@linearbits/course-data-structures/lesson-study';
import dataStructureNotebooks from '@linearbits/course-data-structures/notebooks';
import dataStructureReview from '@linearbits/course-data-structures/review';
import designLessonGames from '@linearbits/course-design/lesson-games';
import designLessonStudy from '@linearbits/course-design/lesson-study';
import designNotebooks from '@linearbits/course-design/notebooks';
import designReview from '@linearbits/course-design/review';
import { packLessons } from '@/plugins/authoringCatalog.testSupport';
import { lessonBookExtrasFromBody, type LessonBookExtras } from './lessonBookExtras';
import type { NotebookLessonContent } from './notebookLessonContent';

const packNotebooks: Record<string, NotebookLessonContent> = Object.fromEntries(
  packLessons.flatMap((lesson) => {
    const book = lesson.book;
    if (!book?.anatomy) return [];
    const entry: NotebookLessonContent = {
      ...(book.definition
        ? {
            definition: {
              keyword: book.definition.keyword,
              examples: [...book.definition.examples],
            },
          }
        : {}),
      anatomy: {
        title: book.anatomy.title,
        lines: book.anatomy.lines.map((line) => ({ ...line })),
        caption: book.anatomy.caption,
      },
      ...(book.nestedCircles
        ? {
            nestedCircles: {
              title: book.nestedCircles.title,
              outer: book.nestedCircles.outer,
              chain: [...book.nestedCircles.chain],
              aside: book.nestedCircles.aside,
              caption: book.nestedCircles.caption,
            },
          }
        : {}),
      ...(book.verbFlow
        ? {
            verbFlow: {
              title: book.verbFlow.title,
              format: book.verbFlow.format,
              verbs: book.verbFlow.verbs.map((verb) => ({ ...verb })),
              output: book.verbFlow.output,
              caption: book.verbFlow.caption,
            },
          }
        : {}),
      ...(book.comic
        ? {
            comic: {
              title: book.comic.title,
              panels: book.comic.panels.map((panel) => ({ ...panel })),
            },
          }
        : {}),
      ...(book.quiz
        ? {
            quiz: {
              questions: book.quiz.map((question) => ({
                ...question,
                choices: [...question.choices],
              })),
            },
          }
        : {}),
    };
    return [[lesson.id, entry] as const];
  }),
);

export const NOTEBOOK_LESSON_AUTHORING_CONTENT: Record<string, NotebookLessonContent> = {
  ...packNotebooks,
  ...(algorithmNotebooks as Record<string, NotebookLessonContent>),
  ...(dataStructureNotebooks as Record<string, NotebookLessonContent>),
  ...(designNotebooks as Record<string, NotebookLessonContent>),
};

type RawReview = { lessons: readonly { id: string; similarIds: readonly string[] }[] };
type RawStudy = Record<string, { animation?: unknown; doodles?: unknown }>;

function assembleBuiltInLessonBooks(
  games: Record<string, string>,
  study: RawStudy,
  review: RawReview,
): Record<string, LessonBookExtras> {
  const similarById = new Map(review.lessons.map((row) => [row.id, [...row.similarIds]]));
  const ids = new Set([...Object.keys(games), ...Object.keys(study), ...similarById.keys()]);
  const out: Record<string, LessonBookExtras> = {};
  for (const id of ids) {
    const entry = lessonBookExtrasFromBody({
      lessonBook: {
        animation: study[id]?.animation,
        doodles: study[id]?.doodles,
        game: games[id],
        similar: similarById.get(id),
      },
    });
    if (Object.keys(entry).length > 0) {
      out[id] = entry;
    }
  }
  return out;
}

export const NOTEBOOK_LESSON_AUTHORING_BOOK: Record<string, LessonBookExtras> = {
  ...assembleBuiltInLessonBooks(
    algorithmLessonGames as Record<string, string>,
    algorithmLessonStudy as RawStudy,
    algorithmReview as RawReview,
  ),
  ...assembleBuiltInLessonBooks(
    dataStructureLessonGames as Record<string, string>,
    dataStructureLessonStudy as RawStudy,
    dataStructureReview as RawReview,
  ),
  ...assembleBuiltInLessonBooks(
    designLessonGames as Record<string, string>,
    designLessonStudy as RawStudy,
    designReview as RawReview,
  ),
};
