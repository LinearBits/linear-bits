import { animations } from '../manifest.json';

export type PublicAnimationMeta = {
  id: string;
  title: string;
  difficulty: string;
  tags: string[];
  summary: string;
  tier: 'curated' | 'imported' | 'prep';
  group: 'curated' | 'imported' | 'prep';
  category?: string;
  number?: string;
  problemId?: string;
  variant?: string;
};

export const PUBLIC_ANIMATION_META = animations as PublicAnimationMeta[];
type PublicProblemMeta = PublicAnimationMeta & { animations: string[]; defaultAnimation: string };

export const PUBLIC_PROBLEM_META: PublicProblemMeta[] = (() => {
  const problemsById = new Map<string, PublicProblemMeta>();
  for (const animation of PUBLIC_ANIMATION_META) {
    const id = animation.problemId ?? animation.id;
    const existing = problemsById.get(id);
    if (existing) {
      existing.animations.push(animation.id);
      continue;
    }
    const { problemId: _problemId, variant: _variant, ...problem } = animation;
    problemsById.set(id, {
      ...problem,
      id,
      animations: [animation.id],
      defaultAnimation: animation.id,
    });
  }
  return [...problemsById.values()];
})();
