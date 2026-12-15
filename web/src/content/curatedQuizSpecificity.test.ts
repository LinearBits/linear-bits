import { expect, it } from 'vitest';
import type { QuizQuestion } from '@linear-anim/runtime';

const practices = import.meta.glob('../../../packages/anim-animations/src/*/practice.ts', {
  eager: true,
}) as Record<string, { quiz?: QuizQuestion[] }>;

it('keeps every curated practice quiz specific to its algorithm', () => {
  expect(Object.keys(practices).length).toBeGreaterThanOrEqual(19);

  for (const [path, { quiz }] of Object.entries(practices)) {
    const id = path.split('/').at(-2);
    expect(quiz?.length, id).toBeGreaterThanOrEqual(4);

    const explanations = new Set<string>();
    for (const question of quiz ?? []) {
      expect(question.prompt, id).not.toMatch(
        /^(Which approach fits|What is .+ primarily asking you to do|What should you lock in|Which pitfall most often breaks)/,
      );
      const explain = question.explain?.trim() ?? '';
      expect(explain, id).toBeTruthy();
      explanations.add(explain);
      for (const choice of question.choices) {
        expect(choice.label, id).not.toMatch(
          /— (fits this problem|different approach|matches the problem goal|core recall line|common failure mode|less relevant here)$/,
        );
      }
    }
    expect(explanations.size, id).toBeGreaterThanOrEqual(3);
  }
});
