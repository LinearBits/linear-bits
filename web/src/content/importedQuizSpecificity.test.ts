import { expect, it } from 'vitest';
import { listAnimationMeta, loadAnimation } from '@linear-anim/animations/authoring';

it('keeps every imported practice quiz specific to its algorithm', async () => {
  const importedMetas = listAnimationMeta().filter((meta) => meta.group === 'imported');
  const primaryIds = importedMetas
    .filter((meta) => !meta.problemId || meta.problemId === meta.id)
    .map((meta) => meta.id);
  const ids = importedMetas.map((meta) => meta.id);
  const plugins = await Promise.all(ids.map((id) => loadAnimation(id)));
  const issues: string[] = [];
  let quizzed = 0;
  for (let i = 0; i < ids.length; i++) {
    const quiz = plugins[i]?.quiz ?? [];
    if (quiz.length) quizzed++;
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
    if (generic.length) issues.push(`${ids[i]}: ${generic.length} generic questions`);
    if (new Set(quiz.map((question) => question.explain.trim())).size < Math.min(3, quiz.length)) {
      issues.push(`${ids[i]}: explanations repeat across questions`);
    }
  }
  expect(primaryIds).toHaveLength(91);
  expect(ids).toHaveLength(152);
  expect(quizzed).toBe(primaryIds.length);
  expect(issues).toEqual([]);
});
