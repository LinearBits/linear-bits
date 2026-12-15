import { useCallback, useMemo } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useLiveCatalog } from '@/content/catalogStore';
import { TOKEN_TARGET_PROBLEM } from './tokenActions';

export interface ProblemTokenAccess {
  /** True when a content grant covers the problem this catalog item places. */
  unlockedFor: (itemId: string) => boolean;
  /** The token target id for an item, or null when it places no problem. */
  targetIdFor: (itemId: string) => string | null;
}

/**
 * Problem unlocks, keyed the way catalog surfaces ask.
 *
 * The verdict is read from the entitlements content map, not from the token
 * endpoint. That map ships with /api/billing/me, which every gate already waits
 * on, so a locked problem costs no extra request and no extra resolving frame —
 * and it is the same map the SERVER's paywall consults, so client and server
 * cannot disagree about who unlocked what. It also covers unlocks that were
 * never token-funded at all: an individual purchase, an admin grant.
 *
 * Unlocks are recorded against the PROBLEM, and one token opens that problem
 * WHOLE: statement, every solution and alternative approach, its scenes, its
 * memory room. Nothing underneath it may ask for a second token. One unlock
 * therefore covers every topic that places the problem, while gates are keyed
 * by catalog item. `Item.pluginId` is the
 * resolved `/api/content/problems/{id}` key (see problemContentIdForItem), so it
 * is both the lookup and the id sent when spending.
 */
export function useProblemTokenAccess(): ProblemTokenAccess {
  const catalog = useLiveCatalog();
  const hasContent = useOptionalEntitlements()?.hasContent;

  const targetIdFor = useCallback(
    (itemId: string): string | null => {
      const item = catalog.getItem(itemId);
      if (!item || item.kind !== 'problem') return null;
      return item.pluginId?.trim() || null;
    },
    [catalog],
  );

  const unlockedFor = useCallback(
    (itemId: string): boolean => {
      if (!hasContent) return false;
      const targetId = targetIdFor(itemId);
      if (!targetId) return false;
      return hasContent(TOKEN_TARGET_PROBLEM, targetId);
    },
    [hasContent, targetIdFor],
  );

  return useMemo(() => ({ unlockedFor, targetIdFor }), [targetIdFor, unlockedFor]);
}
