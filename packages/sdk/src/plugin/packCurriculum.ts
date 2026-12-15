import type { PackLessonBook } from './lessonBook.js';

/** Inline text supports **bold**, _em_, `code`, ==highlight==, and [label](https://…). */
export type PackLessonBlock =
  | { kind: 'heading'; level: 2 | 3; text: string }
  | { kind: 'prose'; text: string }
  | { kind: 'callout'; tone: 'note' | 'remember' | 'warn'; title?: string; text: string }
  | {
      kind: 'code';
      id?: string;
      lang: string;
      code: string;
      caption?: string;
      run?: { stdin?: string; expectedStdout?: string; challenge?: string };
    }
  | { kind: 'list'; ordered?: boolean; items: readonly string[] }
  | { kind: 'steps'; steps: readonly { title?: string; caption: string }[] }
  | { kind: 'keyPoints'; points: readonly string[] }
  | { kind: 'divider' }
  | {
      kind: 'image';
      src: string;
      alt?: string;
      caption?: string;
      width?: number;
      height?: number;
    }
  | { kind: 'table'; withHeadings?: boolean; rows: readonly (readonly string[])[] };

export interface PackLesson {
  id: string;
  title: string;
  summary?: string;
  estimatedMinutes?: number;
  contentVersion: string;
  learningObjectives?: readonly string[];
  /** IDs of items in this pack a learner finishes first. */
  prereqs?: readonly string[];
  blocks: readonly PackLessonBlock[];
  /**
   * Study extras for the lesson's two-page book. Every lesson needs a `prose`
   * block (the text page) and a `code` block (the code page); the book adds
   * the problem-style study row on top.
   */
  book?: PackLessonBook;
}

export interface PackCurriculum {
  packId: string;
  version: string;
  migrations?: readonly PackCourseMigration[];
  courses: readonly {
    id: string;
    title: string;
    summary?: string;
    topics: readonly {
      id: string;
      title: string;
      summary?: string;
      /** Readings shown before the topic's problems and checkpoints, in this order. */
      lessons?: readonly PackLesson[];
      problems: readonly {
        id: string;
        narrative?: string;
        prereqs?: readonly string[];
        solutions?: readonly { language: 'go' | 'java' | 'python'; file: string; code: string }[];
        requiredForCompletion?: boolean;
        /** A reference explainer served under the same access rules as its solution. */
        doodles?: NonNullable<PackLessonBook['doodles']> & { itemId: string };
      }[];
      checkpoints?: readonly {
        id: string;
        title: string;
        contentVersion: string;
        prereqs?: readonly string[];
        questions: readonly {
          id: string;
          prompt: string;
          explain?: string;
          choices: readonly { id: string; label: string; correct: boolean }[];
        }[];
      }[];
    }[];
  }[];
}

export type PackProblem = PackCurriculum['courses'][number]['topics'][number]['problems'][number];

export type PackCourseMigration =
  | { id: string; kind: 'adopt-course'; courseId: string }
  | {
      id: string;
      kind: 'move-course-progress';
      sourceCourseId: string;
      courseId: string;
      items: readonly { from: string; to: string }[];
      topics?: readonly { from: string; to: string }[];
      drafts?: readonly { from: string; to: string }[];
    }
  | {
      id: string;
      /**
       * Renames lessons and checkpoints this pack released: each `from` has
       * left the pack, and learner progress on it moves to `to`, a lesson or
       * checkpoint of `courseId`. Problem and course IDs cannot be renamed.
       */
      kind: 'rename-items';
      courseId: string;
      items: readonly { from: string; to: string }[];
      drafts?: readonly { from: string; to: string }[];
    };
