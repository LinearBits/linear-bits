import { useState } from 'react';
import { useLiveCatalog } from '@/content/catalogStore';
import { useLastItemId } from '@/store/workspace/lastItemId';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  catalogLockPresentation,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';

/** The problem to jump back to, or null when there is none or it is already open. */
export function useContinueItem() {
  const catalog = useLiveCatalog();
  const lockVerdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const { problemFocused, activeItemId, openProblem } = useWorkspaceNavigation();
  const storedItemId = useLastItemId();
  // Focus can leave before the provider's persistence effect stores the item,
  // so hold the focused item against the stored id it was focused over; any
  // later write (this tab or another) supersedes the hold.
  const [held, setHeld] = useState<{ itemId: string; over: string } | null>(null);
  if (
    problemFocused &&
    activeItemId &&
    (held?.itemId !== activeItemId || held.over !== storedItemId)
  ) {
    setHeld({ itemId: activeItemId, over: storedItemId });
  }
  const lastItemId =
    activeItemId &&
    (problemFocused || (held?.itemId === activeItemId && held.over === storedItemId))
      ? activeItemId
      : storedItemId;
  const item = lastItemId ? catalog.getItem(lastItemId) : undefined;
  if (!item || (problemFocused && activeItemId === item.id)) return null;
  return {
    item,
    lock: catalogLockPresentation(item, lockVerdictFor(item.id), lockHold),
    open: () => openProblem(item.id),
  };
}
