import type { Item } from '@/content/types';

export interface NextUpInputs {
  isComplete: (itemId: string) => boolean;
  unlocked: (itemId: string) => boolean;
  /** Restrict to items that can open in the studio (pluginId-bound problems). */
  requirePlugin?: boolean;
  /**
   * Whether the viewer's plan walls this item off (web: `planWalledBy` over the
   * shared paywall verdict). Injected so the selector imports no catalog code
   * and mobile can run it. Omitted, no card is skipped for the plan.
   */
  planWalled?: (item: Item) => boolean;
}

/**
 * The single "Up next" recommendation: first unmastered, unlocked item in
 * catalog order. One selector for every surface (map beacon, action rail,
 * dashboard) so the product always points at the same next step.
 *
 * A Pro-library problem the viewer's plan does not open is skipped: no token
 * buys it, so the beacon would sit on a card that can never be completed.
 * Token-priced cards stay eligible.
 */
export function selectNextUp(items: readonly Item[], inputs: NextUpInputs): Item | null {
  return (
    items.find(
      (it) =>
        (!inputs.requirePlugin || !!it.pluginId) &&
        it.requiredForCompletion &&
        it.curriculumRole !== 'reference' &&
        !inputs.isComplete(it.id) &&
        inputs.unlocked(it.id) &&
        !inputs.planWalled?.(it),
    ) ?? null
  );
}
