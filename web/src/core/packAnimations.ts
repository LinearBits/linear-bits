import { installedPluginPacks } from '@/lib/extensions/installedPackContent';

export const packAnimations = new Map(
  installedPluginPacks.flatMap((pack) =>
    (pack.problems ?? []).map((problem) => [problem.meta.id, problem] as const),
  ),
);

export const packVariants = new Map(
  installedPluginPacks.flatMap((pack) =>
    (pack.variants ?? []).map((variant) => [variant.problemId, variant] as const),
  ),
);

export function getPackAnimationMeta(id: string) {
  const meta = packAnimations.get(id)?.meta;
  return meta && { ...meta, tags: [...meta.tags], group: 'curated' as const };
}

export function getPackProblemStudy(id: string) {
  return packAnimations.get(id)?.study;
}

export function loadPackAnimation(id: string) {
  const animation = packAnimations.get(id);
  if (!animation) return Promise.reject(new Error(`Pack animation ${id} is not installed`));
  return animation.load();
}
