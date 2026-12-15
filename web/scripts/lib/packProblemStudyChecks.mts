import type { PackProblem, ProblemAnimationExtensionSpec } from '@linearbits/sdk/plugin';
import type { SpecStep } from '@/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpec';
import {
  maxLen,
  stepProblems,
} from '@/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpecRules';

export function checkPackProblemStudy(
  problem: PackProblem,
  animation: ProblemAnimationExtensionSpec,
  problemIds: ReadonlySet<string>,
): void {
  const errors: string[] = [];
  const { doodles } = problem;
  if (Boolean(doodles) !== Boolean(animation.study?.doodles)) {
    errors.push('public Doodles availability must match the private explainer');
  }
  const similar = animation.study?.similar;
  if (
    similar &&
    (similar.length > 6 ||
      new Set(similar).size !== similar.length ||
      similar.some((id) => id === problem.id || !problemIds.has(id)))
  ) {
    errors.push('Similar must contain up to six distinct other problems in the pack');
  }
  if (doodles) {
    const solution = problem.solutions?.[0];
    const { title, kicker, steps } = doodles;
    if (doodles.itemId !== problem.id || !title.trim() || !kicker.trim() || !solution) {
      errors.push('Doodles needs the problem ID, title, description and a primary solution');
    }
    maxLen(errors, 'Doodles title', title, 40);
    maxLen(errors, 'Doodles description', kicker, 80);
    if (
      steps.length < 5 ||
      steps.length > 12 ||
      new Set(steps.map(({ id }) => id)).size !== steps.length
    ) {
      errors.push('Doodles needs five to twelve uniquely named steps');
    }
    if (
      steps.at(-1)?.scene.kind !== 'code' ||
      steps.filter(({ scene }) => scene.kind === 'code').length !== 1
    ) {
      errors.push('the only code step must be last');
    }
    steps.forEach((step, index) =>
      stepProblems(errors, step as SpecStep, index, {
        text: solution?.code ?? '',
        source: 'the primary reference solution',
      }),
    );
  }
  if (errors.length) throw new Error(`${problem.id}: ${errors.join('; ')}`);
}
