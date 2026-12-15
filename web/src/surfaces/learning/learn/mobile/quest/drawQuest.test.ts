import { describe, expect, it } from 'vitest';
import { graphsPatternQuest } from '@/content/patternQuests/graphs';
import type { PatternQuestDef } from '@/content/patternQuests/types';
import { drawQuestQuestions, scoreQuest } from './drawQuest';

describe('drawQuestQuestions', () => {
  it('always returns every question in authored order', () => {
    const a = drawQuestQuestions(graphsPatternQuest, 42).map((q) => q.id);
    const b = drawQuestQuestions(graphsPatternQuest, 99).map((q) => q.id);
    expect(a).toEqual(b);
    expect(a).toEqual(graphsPatternQuest.questions.map((question) => question.id));
    expect(a).toHaveLength(graphsPatternQuest.questions.length);
  });

  it('shuffles choices per question while preserving the correct answer', () => {
    const drawn = drawQuestQuestions(graphsPatternQuest, 42);
    const again = drawQuestQuestions(graphsPatternQuest, 42);

    const correctHist = [0, 0, 0, 0];
    for (const question of drawn) {
      const index = question.choices.findIndex((choice) => choice.correct);
      expect(index).toBeGreaterThanOrEqual(0);
      correctHist[index]! += 1;
    }
    // Correct answers must land in more than one slot (not all first or all last).
    expect(correctHist.filter((count) => count > 0).length).toBeGreaterThan(1);
    expect(correctHist[0]).toBeLessThan(drawn.length);
    expect(correctHist[3]).toBeLessThan(drawn.length);

    for (let i = 0; i < drawn.length; i++) {
      const authored = graphsPatternQuest.questions[i]!;
      const question = drawn[i]!;
      expect(question.choices).toHaveLength(authored.choices.length);
      expect(question.choices.filter((choice) => choice.correct)).toHaveLength(1);
      expect(new Set(question.choices.map((choice) => choice.label))).toEqual(
        new Set(authored.choices.map((choice) => choice.label)),
      );
      expect(again[i]!.choices.map((choice) => choice.label)).toEqual(
        question.choices.map((choice) => choice.label),
      );
    }
  });
});

describe('drawQuestQuestions on a quest hydrated from the checkpoint API', () => {
  // No answer key in the payload: the draw must not need one, and must keep the
  // server's question order and the ids an answer is sent back under.
  const served: PatternQuestDef = {
    ...graphsPatternQuest,
    questions: ['q-b', 'q-a', 'q-c'].map((id) => ({
      id,
      prompt: `Prompt ${id}`,
      highlights: [],
      explain: '',
      choices: ['w', 'x', 'y', 'z'].map((key) => ({
        id: `${id}-${key}`,
        label: `Choice ${key}`,
        icon: 'combo' as const,
      })),
    })),
  };

  it('keeps the server order and every choice id through the shuffle', () => {
    const drawn = drawQuestQuestions(served, 7);
    expect(drawn.map((question) => question.id)).toEqual(['q-b', 'q-a', 'q-c']);
    for (const [index, question] of drawn.entries()) {
      const source = served.questions[index]!;
      expect(new Set(question.choices.map((choice) => choice.id))).toEqual(
        new Set(source.choices.map((choice) => choice.id)),
      );
      for (const choice of question.choices) {
        expect(choice.label).toBe(source.choices.find((entry) => entry.id === choice.id)!.label);
        expect(choice).not.toHaveProperty('correct');
      }
    }
  });
});

describe('scoreQuest', () => {
  it('rounds percentage', () => {
    expect(scoreQuest(7, 10)).toBe(70);
    expect(scoreQuest(0, 10)).toBe(0);
    expect(scoreQuest(1, 0)).toBe(0);
  });
});
