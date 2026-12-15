import { createContext, useContext } from 'react';
import type { CatalogLockReason } from '@/content/catalogLock';

/**
 * Access state for one catalog item, and the context that carries it to
 * descendants.
 *
 * A leaf module on purpose. `CatalogItemGate` renders the locked affordances,
 * the affordances need the CTA hook, and the CTA hook needs this state — which
 * is a cycle if the state lives in the gate. Existing importers still reach
 * these through `CatalogItemGate`, which re-exports them.
 */
export type CatalogItemAccessState =
  | { state: 'open' }
  | { state: 'resolving' }
  | {
      state: 'locked';
      reason: CatalogLockReason;
      /**
       * The READ TIER: the server served the statement, narrative, pattern
       * name and illustration, so the surface renders its content with the
       * paid parts marked locked instead of being replaced by a wall.
       *
       * Carried as a field on `locked` rather than as a fourth state so that
       * every consumer which only asks "is practice blocked" keeps its
       * existing answer. Opening a new state would have made each of those
       * checks fail open until it was individually taught about reading.
       */
      read?: boolean;
      /**
       * True when this problem belongs to the Pro library (Medium, Hard, or
       * explicitly gated) rather than an Easy/guest sign-in wall.
       */
      proOnly?: boolean;
      /**
       * The problem a `problem_unlock` token would buy here, when this item
       * places one. Carried on the state so the locked affordances — which are
       * deliberately anonymous — can offer the spend without being told which
       * problem they are sitting on.
       */
      tokenTargetId?: string;
    };

function accessRestriction(access: CatalogItemAccessState): number {
  if (access.state === 'open') return 0;
  if (access.state === 'locked' && access.read === true) return 1;
  if (access.state === 'resolving') return 2;
  return 3;
}

export function mergeCatalogItemAccess(
  inherited: CatalogItemAccessState,
  keyed: CatalogItemAccessState,
): CatalogItemAccessState {
  return accessRestriction(inherited) >= accessRestriction(keyed) ? inherited : keyed;
}

/**
 * Access for the item the surrounding surface is showing, so descendants can
 * gate themselves without a prop drill through the studio's provider stack.
 * Defaults to open for surfaces mounted outside a gate (saved boards, tests).
 * Consumers that have an item id must read the item gate, not this default.
 */
export const PracticeAccessContext = createContext<CatalogItemAccessState>({
  state: 'open',
});

export function usePracticeAccess(): CatalogItemAccessState {
  return useContext(PracticeAccessContext);
}

/** True when the surrounding surface may run drills. */
export function usePracticeAllowed(): boolean {
  return usePracticeAccess().state === 'open';
}
