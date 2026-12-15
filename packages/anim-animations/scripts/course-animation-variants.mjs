import algorithmsVariants from '@linearbits/course-algorithms/animation-variants' with { type: 'json' };
import dataStructuresVariants from '@linearbits/course-data-structures/animation-variants' with { type: 'json' };

export function courseAnimationVariants() {
  const variants = Object.create(null);
  for (const entries of [algorithmsVariants, dataStructuresVariants]) {
    for (const [problemId, entry] of Object.entries(entries)) {
      if (Object.hasOwn(variants, problemId)) {
        throw new Error(`Replay variants have more than one course owner: ${problemId}`);
      }
      variants[problemId] = entry;
    }
  }
  return variants;
}
