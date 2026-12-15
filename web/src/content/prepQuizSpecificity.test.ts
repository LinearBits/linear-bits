import { expect, it } from 'vitest';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';
import { loadPrepSimulator } from '@linear-anim/animations/src/imported/prepSimulators/runtime';

it('keeps every prep simulator quiz specific to its algorithm', async () => {
  const sims = await Promise.all(PREP_DATA.map((problem) => loadPrepSimulator(problem)));
  const issues: string[] = [];
  for (let i = 0; i < PREP_DATA.length; i++) {
    const quiz = sims[i]?.practice?.quiz ?? [];
    const id = PREP_DATA[i]!.id;
    if (quiz.length < 2) issues.push(`${id}: missing conceptual quiz`);
    const generic = quiz.filter(
      (q) =>
        /^(Which approach fits|What is .+ primarily asking you to do|What should you lock in|Which pitfall most often breaks)/.test(
          q.prompt,
        ) ||
        /^See .+ pattern$/.test(q.explain) ||
        q.choices.some((c) =>
          /— (fits this problem|different approach|matches the problem goal|core recall line|common failure mode)$/.test(
            c.label,
          ),
        ),
    );
    if (generic.length) issues.push(`${id}: ${generic.length} generic questions`);
    if (new Set(quiz.map((question) => question.explain.trim())).size < Math.min(3, quiz.length)) {
      issues.push(`${id}: explanations repeat across questions`);
    }
  }
  expect(issues).toEqual([]);
}, 30_000);
