import type { ContentWriteResult } from '@linearbits/shared/api/types';
import { normalizeLessonBodyPayload } from './lesson-editor/lessonAdapter';
import { validateCheckpointBody } from './contentSelection';

/** The item-editor draft fields a copy carries over. */
export type DuplicableItemDraft = {
  title: string;
  summary: string;
  kind: string;
  problemId: string;
  svg: string;
  icon: string;
  prereqs: string;
  curriculumRole: string;
  requiredForCompletion: boolean;
  skillIds: string;
  learningObjectives: string;
  contentVersion: string;
  estimatedMinutes: number;
  lessonBody: string;
};

const DUPLICATE_ID_ATTEMPTS = 20;

/** `<id>-copy`, then `<id>-copy-2`, `-copy-3`… skipping ids the catalog already holds. */
export function duplicateIdCandidates(
  id: string,
  taken: ReadonlySet<string>,
  limit = DUPLICATE_ID_ATTEMPTS,
): string[] {
  const base = `${id.replace(/-copy(?:-\d+)?$/, '')}-copy`;
  const out: string[] = [];
  for (let n = 1; out.length < limit && n < limit * 5; n += 1) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!taken.has(candidate)) out.push(candidate);
  }
  return out;
}

/**
 * The create body for a copy of a reading or quiz item. A problem item is not
 * duplicable here: its content (solutions, animations, quiz, runner cases) lives
 * on the linked problem, which the item-create API cannot copy.
 */
export function duplicateItemBody(
  draft: DuplicableItemDraft,
  target: { id: string; courseId: string; topicId: string; sortOrder: number },
): { ok: true; body: Record<string, unknown> } | { ok: false; error: string } {
  if (draft.kind !== 'reading' && draft.kind !== 'quiz') {
    return { ok: false, error: 'Only reading and quiz items can be duplicated.' };
  }
  let lessonBody: unknown = undefined;
  if (draft.lessonBody.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(draft.lessonBody) as unknown;
    } catch {
      return { ok: false, error: 'The stored body is not valid JSON, so it cannot be copied.' };
    }
    if (draft.kind === 'quiz') {
      const issue = validateCheckpointBody(parsed);
      if (issue) return { ok: false, error: issue };
      lessonBody = parsed;
    } else {
      lessonBody = normalizeLessonBodyPayload(parsed);
      if (!lessonBody) return { ok: false, error: 'The lesson body has no valid blocks to copy.' };
    }
  }
  const list = (value: string, sep: string | RegExp) =>
    value
      .split(sep)
      .map((entry) => entry.trim())
      .filter(Boolean);
  const problemId = draft.problemId.trim();
  return {
    ok: true,
    body: {
      id: target.id,
      courseId: target.courseId,
      topicId: target.topicId,
      title: `${draft.title.trim() || target.id} (copy)`,
      summary: draft.summary,
      kind: draft.kind,
      difficulty: null,
      problemId: problemId || null,
      estimatedMinutes: draft.estimatedMinutes,
      sortOrder: target.sortOrder,
      svg: draft.svg,
      icon: draft.icon,
      prereqs: list(draft.prereqs, ','),
      curriculumRole: draft.curriculumRole,
      requiredForCompletion: draft.requiredForCompletion,
      skillIds: list(draft.skillIds, ','),
      learningObjectives: list(draft.learningObjectives, '\n'),
      contentVersion: draft.contentVersion.trim() || '1',
      ...(draft.kind === 'quiz' ? { passPct: 100 } : {}),
      ...(lessonBody !== undefined ? { lessonBody } : {}),
    },
  };
}

/** A create refused because the id is taken (409, or the handler's message). */
export function isIdConflict(res: ContentWriteResult<unknown>): boolean {
  if (res.ok) return false;
  const status = (res as { status?: number }).status;
  return status === 409 || /already exists/i.test(res.error);
}
