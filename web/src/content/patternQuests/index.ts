import type { CheckpointDef } from '../checkpoints/types';
import { arraysPatternQuest } from './arrays';
import { backtrackingPatternQuest } from './backtracking';
import { binary_searchPatternQuest } from './binary-search';
import { databasePatternQuest } from './database';
import { dynamic_programmingPatternQuest } from './dynamic-programming';
import { graphsPatternQuest } from './graphs';
import { greedyPatternQuest } from './greedy';
import { hash_mapsPatternQuest } from './hash-maps';
import { heapsPatternQuest } from './heaps';
import { intervalsPatternQuest } from './intervals';
import { linked_listsPatternQuest } from './linked-lists';
import { mathPatternQuest } from './math';
import { matricesPatternQuest } from './matrices';
import { prefix_sumPatternQuest } from './prefix-sum';
import { sliding_windowPatternQuest } from './sliding-window';
import { sortingPatternQuest } from './sorting';
import { stacks_queuesPatternQuest } from './stacks-queues';
import { streams_ioPatternQuest } from './streams-io';
import { stringsPatternQuest } from './strings';
import { treesPatternQuest } from './trees';
import { triesPatternQuest } from './tries';
import type { PatternQuestDef } from './types';

export type { PatternQuestDef } from './types';
export { patternQuestDecisionCue, patternQuestExample, patternQuestExampleCount } from './examples';

const ALL: PatternQuestDef[] = [
  arraysPatternQuest,
  stringsPatternQuest,
  hash_mapsPatternQuest,
  linked_listsPatternQuest,
  stacks_queuesPatternQuest,
  treesPatternQuest,
  triesPatternQuest,
  heapsPatternQuest,
  matricesPatternQuest,
  databasePatternQuest,
  backtrackingPatternQuest,
  graphsPatternQuest,
  binary_searchPatternQuest,
  dynamic_programmingPatternQuest,
  greedyPatternQuest,
  sliding_windowPatternQuest,
  sortingPatternQuest,
  intervalsPatternQuest,
  prefix_sumPatternQuest,
  mathPatternQuest,
  streams_ioPatternQuest,
];

export function allPatternQuests(): PatternQuestDef[] {
  return ALL;
}

/** Map a pattern quest into a checkpoint-compatible payload (extra fields preserved on questions). */
export function toCheckpointDef(quest: PatternQuestDef): CheckpointDef & { questKind: 'pattern' } {
  return {
    id: quest.id,
    courseId: quest.courseId,
    title: quest.title,
    summary: quest.summary,
    passPct: quest.passPct,
    drawCount: quest.drawCount,
    contentVersion: quest.contentVersion,
    questKind: quest.questKind,
    // Pattern Quest extras (highlights / choice.icon) are carried for SQL export.
    questions: quest.questions.map((question) => ({
      id: question.id,
      prompt: question.prompt,
      explain: question.explain,
      highlights: question.highlights,
      choices: question.choices.map(({ label, correct, icon }) => ({
        label,
        icon,
        ...(correct ? { correct: true } : {}),
      })),
    })) as unknown as CheckpointDef['questions'],
  };
}
