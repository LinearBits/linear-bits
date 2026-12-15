import {
  PATTERN_QUEST_TOPIC_IDS,
  patternQuestIdForTopic,
  type PatternQuestTopicId,
} from './patternQuests/types';
import type { CourseDef } from './types';

interface PublicPatternQuestMetadata {
  id: string;
  topicId: string;
  courseId: string;
  title: string;
  summary: string;
  passPct: number;
  contentVersion: string;
}

function topicTitle(topicId: string): string {
  const special: Record<string, string> = {
    'hash-maps': 'Hash Maps',
    'linked-lists': 'Linked Lists',
    'stacks-queues': 'Stacks & Queues',
    'binary-search': 'Binary Search',
    'dynamic-programming': 'Dynamic Programming',
    'sliding-window': 'Sliding Window',
    'prefix-sum': 'Prefix Sum',
    'streams-io': 'Streams & I/O',
  };
  return (
    special[topicId] ??
    topicId.replaceAll('-', ' ').replace(/\b\w/g, (character) => character.toUpperCase())
  );
}

/**
 * Each Pattern Quest bank's `contentVersion` in the course packs' quests.json.
 * The public catalog cannot import the banks (they carry prompts and answers),
 * so the versions are copied here and attachPatternQuests.versions.test.ts holds
 * them equal. A quest graded under an older version stops counting as passed.
 */
export const PATTERN_QUEST_CONTENT_VERSIONS: Readonly<Record<PatternQuestTopicId, string>> = {
  arrays: '3',
  strings: '3',
  'hash-maps': '3',
  'linked-lists': '3',
  'stacks-queues': '3',
  trees: '3',
  tries: '3',
  heaps: '3',
  matrices: '3',
  database: '3',
  backtracking: '3',
  graphs: '3',
  'binary-search': '3',
  'dynamic-programming': '3',
  greedy: '3',
  'sliding-window': '3',
  sorting: '3',
  intervals: '3',
  'prefix-sum': '3',
  math: '3',
  'streams-io': '3',
};

/** Public quest metadata intentionally carries no prompts, choices, or explanations. */
const PUBLIC_PATTERN_QUESTS: readonly PublicPatternQuestMetadata[] = PATTERN_QUEST_TOPIC_IDS.map(
  (topicId) => {
    const title = topicTitle(topicId);
    return {
      id: patternQuestIdForTopic(topicId),
      topicId,
      courseId: topicId,
      title: `${title} Pattern Quest`,
      summary: `Practice recognizing ${title.toLowerCase()} problem shapes.`,
      passPct: 100,
      contentVersion: PATTERN_QUEST_CONTENT_VERSIONS[topicId],
    };
  },
);

function patternQuestObjectives(quest: PublicPatternQuestMetadata): string[] {
  const topic = quest.topicId.replace(/[-_]+/g, ' ');

  return [
    `Recognize ${topic} problem cues and map them to an appropriate algorithmic pattern.`,
    `Distinguish the relevant ${topic} pattern from plausible alternatives.`,
    'Justify each pattern choice from the input constraints, required output, and target complexity.',
  ];
}

function terminalRequiredItemId(course: CourseDef, questId: string): string | undefined {
  return course.topics
    .flatMap((topic) => topic.items)
    .findLast(
      (item) =>
        item.id !== questId &&
        item.requiredForCompletion !== false &&
        item.curriculumRole !== 'reference',
    )?.id;
}

/** Append a Pattern Quest assessment topic to each matching course. */
export function attachPatternQuests(courses: CourseDef[]): CourseDef[] {
  const byCourse = new Map(PUBLIC_PATTERN_QUESTS.map((quest) => [quest.courseId, quest]));
  return courses.map((course) => {
    const quest = byCourse.get(course.id);
    if (!quest) return course;
    const topicId = `${course.id}-pattern-quest-topic`;
    const learningObjectives = patternQuestObjectives(quest);
    const prerequisiteId = terminalRequiredItemId(course, quest.id);
    let hasQuest = false;
    const topics = course.topics.map((topic) => ({
      ...topic,
      items: topic.items.map((item) => {
        if (item.id !== quest.id) return item;
        hasQuest = true;
        return {
          ...item,
          title: item.title ?? quest.title,
          learningObjectives,
          ...(!item.prereqs?.length && prerequisiteId ? { prereqs: [prerequisiteId] } : {}),
        };
      }),
    }));
    if (hasQuest) {
      return { ...course, topics };
    }
    const questItem = {
      id: quest.id,
      title: quest.title,
      kind: 'quiz' as const,
      estimatedMinutes: 12,
      learningObjectives,
      contentVersion: quest.contentVersion,
      passPct: quest.passPct,
      curriculumRole: 'assessment' as const,
      requiredForCompletion: false,
      ...(prerequisiteId ? { prereqs: [prerequisiteId] } : {}),
    };
    const existingTopic = topics.find((topic) => topic.id === topicId);
    if (existingTopic) {
      return {
        ...course,
        topics: topics.map((topic) =>
          topic.id === topicId ? { ...topic, items: [...topic.items, questItem] } : topic,
        ),
      };
    }

    return {
      ...course,
      topics: [
        ...topics,
        {
          id: topicId,
          title: 'Pattern Quest',
          summary: quest.summary,
          items: [questItem],
        },
      ],
    };
  });
}
