import { resolvePanelKind } from '@/core/panelAliases';
import { readShareFromUrl, writeShareToUrl } from '@/store/navigation';
import { getStudioSpineApi } from './studioSpineStore';

/**
 * Session carry for the studio spine stage across a problem change.
 *
 * The problem canvas subtree remounts when the item id changes, so React state
 * cannot survive next/prev by itself. Sequential navigation arms a stage here;
 * the freshly mounted canvas seeds from it. {@link clearCarryUnlessArmed} drops
 * leftovers on non-sequential opens (browse/search/map).
 */
let carriedStage: string | null = null;
let carryArmed = false;

export function setCarriedStage(stage: string | null): void {
  carriedStage = stage;
  if (stage == null) carryArmed = false;
}

export function getCarriedStage(): string | null {
  return carriedStage;
}

/** Arm the next problem open to seed from this stage. */
export function armStageCarry(stage: string | null): void {
  carriedStage = stage;
  carryArmed = true;
}

/**
 * Drop leftover carry unless this open was preceded by {@link armStageCarry}
 * in the same navigation turn. Keeps an armed stage for the canvas to seed.
 */
/** Stash the stage the canvas is currently showing, for the next problem to seed. */
export function carryCurrentStage(): void {
  armStageCarry(getStudioSpineApi()?.activeNodeId ?? null);
}

/** Collapse Structure/Recall/Practice alias tabs onto their canonical stage. */
export function canonicalStudioStage(stage: string): string {
  return resolvePanelKind(stage) || stage;
}

/**
 * Active spine stage implied by the current share query. A `drill` without a
 * `tab` means Run: `writeProblemWorkspaceUrl` carries the drill across a
 * problem change without naming the stage.
 */
export function studioStageFromShare(): string {
  const share = readShareFromUrl();
  return canonicalStudioStage(share?.tab ?? (share?.drill ? 'run' : undefined) ?? 'overview');
}

/**
 * Keep `?tab=` (and Run `?drill=`) aligned with the active studio spine stage.
 * Defaults to push so Understand -> Run stacks in history for Back.
 */
export function writeStudioStageShare(stage: string, opts?: { replace?: boolean }): void {
  const share = readShareFromUrl();
  if (!share) return;
  const nextTab = canonicalStudioStage(stage);
  const urlTab = studioStageFromShare();
  const clearingDrill = nextTab !== 'run' && !!share.drill;
  if (urlTab === nextTab && !clearingDrill) return;

  const next = { ...share, tab: nextTab };
  if (nextTab !== 'run') delete next.drill;
  writeShareToUrl(next, opts ?? { replace: false });
}

/** Test hook */
export function clearCarryUnlessArmed(): void {
  if (carryArmed) {
    carryArmed = false;
    return;
  }
  carriedStage = null;
}
