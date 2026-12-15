import { getProblemAnimations } from '@/core/registry';
import { problemContentIdForItem } from '@/content/catalog';
import type { Item } from '@/content/types';

/**
 * Resolve the plugin/animation id the workspace should load for a focused item.
 *
 * Lives in its own module so `/learn` boot does not statically import
 * `@/core/registry` (the animation package + loader). The hook dynamic-imports
 * this only when a non-default share-URL variant needs validating.
 */
export function resolveWorkspaceRuntimePluginId(
  item: Pick<Item, 'id' | 'pluginId'>,
  activeItemId: string,
  animationId?: string,
): string | undefined {
  if (item.id !== activeItemId) return undefined;
  const defaultPluginId = item.pluginId?.trim();
  if (!defaultPluginId || !animationId) return defaultPluginId;
  const requestedAnimationId = animationId.trim().toLowerCase();
  const registeredAnimation = getProblemAnimations(problemContentIdForItem(item)).find(
    (animation) => animation.id.trim().toLowerCase() === requestedAnimationId,
  );
  return registeredAnimation?.id ?? defaultPluginId;
}
