/** Pattern Quest — pattern-recognition MCQ banks keyed by DSA topic. */

export const PATTERN_ICON_KEYS = [
  'bfs',
  'dfs',
  'binary-search',
  'two-pointers',
  'sliding-window',
  'sorting',
  'dp',
  'greedy',
  'backtracking',
  'union-find',
  'heap',
  'stack',
  'queue',
  'hash-map',
  'trie',
  'tree',
  'bitmask',
  'prefix-sum',
  'math',
  'intervals',
  'topo',
  'dijkstra',
  'combo',
  'recursion',
  'linked-list',
  'matrix',
  'stream',
] as const;

export type PatternIconKey = (typeof PATTERN_ICON_KEYS)[number];

export interface PatternQuestChoice {
  /**
   * The server's stable id for this choice. Present on every choice of a quest
   * hydrated from the checkpoint API, and what the learner's pick is sent back
   * as; authored seed banks have none.
   */
  id?: string;
  label: string;
  icon: PatternIconKey;
  /**
   * When true, this is the single correct answer. Authored seed banks carry it;
   * a quest hydrated from the checkpoint API never does — the session fills it
   * in from the server's verdict once the learner has committed an answer.
   */
  correct?: boolean;
}

export interface PatternQuestQuestion {
  id: string;
  /** Short problem-shape summary (plain text; highlights applied in UI). */
  prompt: string;
  /** Cue words to emphasize in the prompt (case-insensitive match). */
  highlights: string[];
  choices: PatternQuestChoice[];
  /** Empty on a quest hydrated from the checkpoint API until the answer is checked. */
  explain: string;
}

export interface PatternQuestDef {
  /** Catalog item id: `{topicId}-pattern-quest`. */
  id: string;
  topicId: string;
  courseId: string;
  title: string;
  summary: string;
  passPct: number;
  drawCount: number;
  contentVersion: string;
  questKind: 'pattern';
  questions: PatternQuestQuestion[];
}

export const PATTERN_QUEST_TOPIC_IDS = [
  'arrays',
  'strings',
  'hash-maps',
  'linked-lists',
  'stacks-queues',
  'trees',
  'tries',
  'heaps',
  'matrices',
  'database',
  'backtracking',
  'graphs',
  'binary-search',
  'dynamic-programming',
  'greedy',
  'sliding-window',
  'sorting',
  'intervals',
  'prefix-sum',
  'math',
  'streams-io',
] as const;

export type PatternQuestTopicId = (typeof PATTERN_QUEST_TOPIC_IDS)[number];

export function patternQuestIdForTopic(topicId: string): string {
  return `${topicId}-pattern-quest`;
}
