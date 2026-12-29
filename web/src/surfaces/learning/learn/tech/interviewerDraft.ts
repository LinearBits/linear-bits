import { safeLocal } from '@/lib/persistence/safeStorage';
import { isRecord } from '@/lib/utils/isRecord';
import type { FlattenedInterviewQuestion } from './techInterviewQuestions';
import type { ViewerCopyStore } from './useViewerCopy';

export const SET_LIMIT = 20;
export interface InterviewItem {
  skillId: string;
  questionId: string;
  note: string;
}

export function itemFor(question: FlattenedInterviewQuestion): InterviewItem {
  return { skillId: question.skill.id, questionId: question.id, note: '' };
}

export function itemKey(item: Pick<InterviewItem, 'skillId' | 'questionId'>) {
  return JSON.stringify([item.skillId, item.questionId]);
}

function key(viewerKey: string) {
  return `linear-pad:interviewer:v1:${viewerKey}`;
}

export const draftStore: ViewerCopyStore<InterviewItem[]> = {
  key,
  read(viewerKey) {
    try {
      const raw: unknown = JSON.parse(safeLocal.getItem(key(viewerKey)) ?? '[]');
      if (!Array.isArray(raw)) return [];
      const items = new Map<string, InterviewItem>();
      for (const row of raw) {
        if (
          !isRecord(row) ||
          typeof row.skillId !== 'string' ||
          typeof row.questionId !== 'string' ||
          typeof row.note !== 'string'
        )
          continue;
        const item = {
          skillId: row.skillId,
          questionId: row.questionId,
          note: row.note.slice(0, 4000),
        };
        if (!item.skillId || !item.questionId || items.has(item.questionId)) continue;
        items.set(item.questionId, item);
        if (items.size === SET_LIMIT) break;
      }
      return [...items.values()];
    } catch {
      return [];
    }
  },
  write(viewerKey, items) {
    const value = JSON.stringify(items);
    safeLocal.setItem(key(viewerKey), value);
    return safeLocal.getItem(key(viewerKey)) === value;
  },
};

export function suggestQuestions(
  questions: readonly FlattenedInterviewQuestion[],
  skills: readonly string[],
  draft: readonly InterviewItem[],
): InterviewItem[] {
  const seen = new Set(draft.map((item) => item.questionId));
  const groups = new Map(skills.map((skill) => [skill, [] as FlattenedInterviewQuestion[]]));
  for (const question of questions) {
    if (seen.has(question.id)) continue;
    groups.get(question.skill.id)?.push(question);
    seen.add(question.id);
  }
  const selected: InterviewItem[] = [];
  const limit = Math.min(5, SET_LIMIT - draft.length);
  const longest = Math.max(0, ...[...groups.values()].map((group) => group.length));
  for (let index = 0; index < longest && selected.length < limit; index++) {
    for (const group of groups.values()) {
      const question = group[index];
      if (!question) continue;
      selected.push(itemFor(question));
      if (selected.length === limit) break;
    }
  }
  return selected;
}

export function numberedPrompts(prompts: readonly string[]): string {
  return prompts.map((prompt, index) => `${index + 1}. ${prompt}`).join('\n\n');
}
