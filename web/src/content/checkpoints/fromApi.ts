import type { ApiContentCheckpoint } from '@linearbits/shared';
import type { CheckpointDef } from './types';

function bySortOrder<T extends { sortOrder?: number }>(left: T, right: T): number {
  return (left.sortOrder ?? 0) - (right.sortOrder ?? 0);
}

export function checkpointFromApi(checkpoint: ApiContentCheckpoint): CheckpointDef {
  return {
    id: checkpoint.id,
    courseId: checkpoint.courseId,
    title: checkpoint.title,
    ...(checkpoint.summary ? { summary: checkpoint.summary } : {}),
    passPct: checkpoint.passPct ?? 100,
    ...(checkpoint.drawCount != null ? { drawCount: checkpoint.drawCount } : {}),
    contentVersion: checkpoint.contentVersion ?? '',
    ...(checkpoint.questKind === 'pattern' ? { questKind: 'pattern' as const } : {}),
    questions: checkpoint.questions
      .filter((question) => !question.archived)
      .toSorted(bySortOrder)
      .map((question) => ({
        id: question.id,
        prompt: question.prompt,
        explain: question.explain ?? '',
        choices: question.choices.toSorted(bySortOrder).map((choice) => ({
          ...(choice.id ? { id: choice.id } : {}),
          label: choice.label,
          ...(choice.isCorrect ? { correct: true } : {}),
          ...(choice.icon ? { icon: choice.icon } : {}),
        })),
        ...(question.highlights?.length ? { highlights: question.highlights } : {}),
      })) as CheckpointDef['questions'],
  };
}
