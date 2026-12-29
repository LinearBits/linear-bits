import type { DoodleStep, PackLessonBook } from './lessonBook.js';
import { courseLessonDoodles, type LessonFigure } from './courseLessonDoodles.js';
import type { PackCurriculum, PackProblem } from './packCurriculum.js';
import type { ProblemAnimationExtensionSpec } from './types.js';

export interface PracticeExample {
  stdin: string;
  stdout: string;
}

export interface PracticeFrame {
  label: string;
  explanation: string;
  rows: readonly (readonly [label: string, values: readonly (number | string)[]])[];
}

export interface CoursePractice {
  topicId: string;
  meta: ProblemAnimationExtensionSpec['meta'];
  statement: string;
  sample: PracticeExample;
  trace: readonly PracticeFrame[];
  similar: readonly string[];
  lessonId?: string;
}

export interface PracticeReference {
  code: string;
  cases: readonly PracticeExample[];
}

export function coursePracticeAnimations(
  exercises: readonly CoursePractice[],
): ProblemAnimationExtensionSpec[] {
  return exercises.map((exercise) => ({
    meta: exercise.meta,
    study: {
      doodles: true,
      similar: exercise.similar,
      brief: { statement: exercise.statement, example: exercise.sample },
    },
    load: async () => {
      const { coursePracticeReplay } = await import('./coursePracticeReplay.js');
      const replay = coursePracticeReplay(exercise);
      // The replay API takes a full example. Live inputs also feed Test Cases,
      // Copy and Run, where only stdin belongs. The brief still owns stdout.
      return {
        ...replay,
        inputs: replay.inputs.map((input) => ({ ...input, value: input.value.stdin })),
        record: (stdin: string) => replay.record({ ...exercise.sample, stdin }),
      };
    },
  }));
}

export function withCoursePractice(
  curriculum: PackCurriculum,
  exercises: readonly CoursePractice[],
  references: Readonly<Record<string, PracticeReference>>,
  language: NonNullable<PackProblem['solutions']>[number]['language'],
  notebooks?: Readonly<Record<string, LessonFigure>>,
): PackCurriculum {
  const placed = new Set<string>();
  const file = { go: 'main.go', java: 'Main.java', python: 'main.py' }[language];
  const courses = curriculum.courses.map((course) => ({
    ...course,
    topics: course.topics.map((topic) => {
      const practices = exercises.filter(({ topicId }) => topicId === topic.id);
      const readings = topic.lessons ?? [];
      const problems = practices.map((exercise) => {
        const { id, title, summary, timeComplexity, spaceComplexity } = exercise.meta;
        const reference = references[id];
        const prereq = exercise.lessonId ?? readings[readings.length - 1]?.id;
        if (placed.has(id) || !reference || !readings.some((lesson) => lesson.id === prereq)) {
          throw new Error(`Unresolved practice reference or lesson for ${id}`);
        }
        placed.add(id);
        const steps: DoodleStep[] = exercise.trace.map(({ label, explanation, rows }, index) => ({
          id: `trace-${index + 1}`,
          label,
          title: label,
          tone: 'blue',
          body: [explanation],
          scene: {
            kind: 'array',
            rows: rows.map(([rowLabel, values]) => ({ label: rowLabel, values: [...values] })),
            frames: [{ hint: label }],
          },
        }));
        steps.push({
          id: 'reference',
          label: 'Code',
          title: 'Read the reference solution',
          tone: 'green',
          body: [
            `The reference program reads the sample input and prints ${exercise.sample.stdout.trim()}.`,
          ],
          scene: {
            kind: 'code',
            code: reference.code,
            notes: [],
            cost: { time: timeComplexity ?? '', space: spaceComplexity ?? '' },
          },
        });
        return {
          id,
          requiredForCompletion: false,
          narrative: `${exercise.statement}\n\n### Example\n\nInput\n\n\`\`\`text\n${exercise.sample.stdin.trimEnd()}\n\`\`\`\n\nOutput\n\n\`\`\`text\n${exercise.sample.stdout.trimEnd()}\n\`\`\``,
          solutions: [{ language, file, code: reference.code }],
          doodles: { itemId: id, title, kicker: summary, steps },
        } satisfies PackProblem;
      });
      const lessons = readings.map((lesson) => {
        const matches = practices.filter(
          (exercise) => !exercise.lessonId || exercise.lessonId === lesson.id,
        );
        if (!matches.length && !notebooks) return lesson;
        const similar = [
          ...new Set([...matches.map(({ meta }) => meta.id), ...(lesson.book?.similar ?? [])]),
        ];
        return {
          ...lesson,
          book: {
            ...lesson.book,
            ...(notebooks ? { doodles: courseLessonDoodles(lesson, notebooks[lesson.id]) } : {}),
            ...(similar.length ? { similar: similar.slice(0, 6) } : {}),
          },
        };
      });
      return { ...topic, lessons, problems: [...topic.problems, ...problems] };
    }),
  }));
  if (placed.size !== exercises.length || Object.keys(references).some((id) => !placed.has(id))) {
    throw new Error(`Unplaced practice material in ${curriculum.packId}`);
  }
  return { ...curriculum, courses };
}

/** Per-lesson study-row extras a course authors outside its notebooks: Animate and Games. */
export type CourseLessonStudy = Pick<PackLessonBook, 'animation' | 'game'>;

/** Adds each lesson's Animate scene and Dojo game to its book; every key must name a lesson. */
export function withCourseLessonStudy(
  curriculum: PackCurriculum,
  study: Readonly<Record<string, CourseLessonStudy>>,
): PackCurriculum {
  const used = new Set<string>();
  const courses = curriculum.courses.map((course) => ({
    ...course,
    topics: course.topics.map((topic) =>
      topic.lessons
        ? {
            ...topic,
            lessons: topic.lessons.map((lesson) => {
              const extras = study[lesson.id];
              if (!extras) return lesson;
              used.add(lesson.id);
              return { ...lesson, book: { ...lesson.book, ...extras } };
            }),
          }
        : topic,
    ),
  }));
  const strays = Object.keys(study).filter((id) => !used.has(id));
  if (strays.length) {
    throw new Error(
      `Lesson study for unknown lessons in ${curriculum.packId}: ${strays.join(', ')}`,
    );
  }
  return { ...curriculum, courses };
}
