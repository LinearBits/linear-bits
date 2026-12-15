import type { ApiContentCheckpoint, ApiContentPatternQuest } from '@linearbits/shared';
import type {
  PatternIconKey,
  PatternQuestChoice,
  PatternQuestDef,
  PatternQuestQuestion,
} from './types';
import { PATTERN_ICON_KEYS, PATTERN_QUEST_TOPIC_IDS } from './types';

const ICON_KEYS: ReadonlySet<string> = new Set(PATTERN_ICON_KEYS);

function asIcon(raw: string | undefined): PatternIconKey {
  const key = (raw ?? 'combo').trim();
  return (ICON_KEYS.has(key) ? key : 'combo') as PatternIconKey;
}

function topicIdFromQuestId(id: string): string {
  return id.endsWith('-pattern-quest') ? id.slice(0, -'-pattern-quest'.length) : id;
}

function usableId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 200;
}

/**
 * Map a published checkpoint payload into a PatternQuestDef when questKind=pattern.
 *
 * The payload never names the right answer or its explanation: the server
 * withholds both from every viewer and judges each committed pick itself. What
 * is checked here is that the quest can be played and answered — every
 * question and choice has the id an answer is sent back under.
 */
export function patternQuestFromCheckpoint(
  checkpoint: ApiContentCheckpoint,
): PatternQuestDef | null {
  if (checkpoint.questKind && checkpoint.questKind !== 'pattern') return null;
  const topicId = topicIdFromQuestId(checkpoint.id);
  if (!(PATTERN_QUEST_TOPIC_IDS as readonly string[]).includes(topicId)) {
    // Still accept API-only quests that follow the id convention.
    if (!checkpoint.id.endsWith('-pattern-quest')) return null;
  }
  if (!Array.isArray(checkpoint.questions) || checkpoint.questions.length < 2) return null;
  if (!usableId(checkpoint.contentVersion)) return null;

  const questionIds = new Set<string>();
  const questions: PatternQuestQuestion[] = [];
  for (const question of checkpoint.questions) {
    if (!usableId(question.id) || questionIds.has(question.id)) return null;
    if (typeof question.prompt !== 'string' || !question.prompt.trim()) return null;
    if (!Array.isArray(question.choices) || question.choices.length < 2) return null;
    questionIds.add(question.id);
    const choiceIds = new Set<string>();
    const choices: PatternQuestChoice[] = [];
    for (const choice of question.choices) {
      const id = choice.id;
      if (!usableId(id) || choiceIds.has(id)) return null;
      if (typeof choice.label !== 'string' || !choice.label.trim()) return null;
      choiceIds.add(id);
      choices.push({ id, label: choice.label, icon: asIcon(choice.icon) });
    }
    questions.push({
      id: question.id,
      prompt: question.prompt,
      highlights: question.highlights?.length ? question.highlights : [],
      explain: '',
      choices,
    });
  }

  return {
    id: checkpoint.id,
    topicId,
    courseId: checkpoint.courseId || topicId,
    title: checkpoint.title,
    summary: checkpoint.summary ?? '',
    passPct: checkpoint.passPct ?? 100,
    drawCount: checkpoint.drawCount ?? Math.min(10, questions.length),
    contentVersion: checkpoint.contentVersion,
    questKind: 'pattern',
    questions,
  };
}

export interface PatternQuestSummary {
  id: string;
  topicId: string;
  title: string;
  summary: string;
  passPct: number;
  drawCount?: number;
  questionCount: number;
}

export function patternQuestSummaryFromApi(row: ApiContentPatternQuest): PatternQuestSummary {
  const topicId = topicIdFromQuestId(row.id);
  return {
    id: row.id,
    topicId: topicId === row.id ? row.topicId || topicId : topicId,
    title: row.title,
    summary: row.summary ?? '',
    passPct: row.passPct,
    ...(row.drawCount != null ? { drawCount: row.drawCount } : {}),
    questionCount: row.questionCount,
  };
}
