import { createCourse, createItem, createTopic } from '@linearbits/shared/api/contentApi';
import { defaultItemInput } from './contentSelection';

type ContentNodeInput =
  | { type: 'course'; id: string; title: string; sortOrder: number; summary?: string }
  | {
      type: 'topic';
      id: string;
      title: string;
      courseId: string;
      sortOrder: number;
      summary?: string;
    }
  | {
      type: 'item';
      id: string;
      title: string;
      courseId: string;
      topicId: string;
      kind: 'problem' | 'reading' | 'quiz';
      sortOrder: number;
      lessonBody?: unknown;
      /** A new problem's tier. Server defaults from difficulty unless overridden. */
      access?: 'pro' | 'free';
    };

export async function createContentNode(
  input: ContentNodeInput,
): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  const result =
    input.type === 'course'
      ? await createCourse({
          id: input.id,
          title: input.title,
          group: 'curated',
          family: 'Other',
          icon: 'BookOpen',
          sortOrder: input.sortOrder,
          ...(input.summary ? { summary: input.summary } : {}),
        })
      : input.type === 'topic'
        ? await createTopic({
            id: input.id,
            courseId: input.courseId,
            title: input.title,
            sortOrder: input.sortOrder,
            ...(input.summary ? { summary: input.summary } : {}),
          })
        : await createItem({
            id: input.id,
            courseId: input.courseId,
            topicId: input.topicId,
            title: input.title,
            problemId: input.kind === 'problem' ? input.id : null,
            createProblem: input.kind === 'problem',
            ...(input.kind === 'problem' ? { access: input.access ?? 'pro' } : {}),
            ...defaultItemInput(input.kind),
            ...(input.lessonBody !== undefined ? { lessonBody: input.lessonBody } : {}),
            sortOrder: input.sortOrder,
          });
  return result.ok ? { ok: true, data: result.data } : { ok: false, error: result.error };
}
