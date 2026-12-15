import { describe, expect, it } from 'vitest';
import algorithms from '@linearbits/course-algorithms/quests';
import dataStructures from '@linearbits/course-data-structures/quests';
import design from '@linearbits/course-design/quests';
import { PATTERN_QUEST_CONTENT_VERSIONS, attachPatternQuests } from './attachPatternQuests';
import { PATTERN_QUEST_TOPIC_IDS, patternQuestIdForTopic } from './patternQuests/types';
import type { CourseDef } from './types';

interface QuestBankEntry {
  topicId: string;
  contentVersion: string;
}

const bankEntries = [algorithms, dataStructures, design].flatMap(
  (bank) => (bank as unknown as { entries: QuestBankEntry[] }).entries,
);

describe('Pattern Quest content versions', () => {
  it('match every authored quest bank', () => {
    expect(bankEntries.length).toBeGreaterThan(0);
    for (const entry of bankEntries) {
      expect(
        PATTERN_QUEST_CONTENT_VERSIONS[
          entry.topicId as keyof typeof PATTERN_QUEST_CONTENT_VERSIONS
        ],
        entry.topicId,
      ).toBe(entry.contentVersion);
    }
  });

  it('cover every quest topic', () => {
    expect(Object.keys(PATTERN_QUEST_CONTENT_VERSIONS).sort()).toEqual(
      [...PATTERN_QUEST_TOPIC_IDS].sort(),
    );
  });

  it('stamp the attached quest item with its bank version', () => {
    const course = {
      id: 'graphs',
      title: 'Graphs',
      topics: [{ id: 'graphs-basics', title: 'Basics', items: [] }],
    } as unknown as CourseDef;
    const [attached] = attachPatternQuests([course]);
    const quest = attached?.topics
      .flatMap((topic) => topic.items)
      .find((item) => item.id === patternQuestIdForTopic('graphs'));
    expect(quest?.contentVersion).toBe(PATTERN_QUEST_CONTENT_VERSIONS.graphs);
  });
});
