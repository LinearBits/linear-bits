import { resolvePanelKind } from '@/core/panelAliases';
import { panelTitle } from '@/core/panelRegistry';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import type { LockedDrillShape } from '@/surfaces/learning/learn/premium/lockedDrillStage';

/**
 * Canonical panel kinds whose body is a drill, and the word the withheld notice
 * uses for each. Keyed on the ALIAS-RESOLVED kind: `typing`, `practice`,
 * `assemble`, `reassemble` and `recall` all land here through resolvePanelKind,
 * and a raw-kind lookup would let `?panel=typing` past the gate.
 */
const PRACTICE_PANEL_KINDS: ReadonlySet<string> = new Set(['build', 'run']);
const READ_TIER_SAFE_PANEL_KINDS: ReadonlySet<string> = new Set([
  'overview',
  'problem',
  'static-illustration',
  // The Run panel renders the editor and the example tests at the read tier
  // (migration 306: a Pro preview is "touch the editor and tests"); its Run,
  // Submit, debug and reference controls preflight their own Pro prompt.
  'run',
]);

/**
 * Notice headline for a practice panel; `null` for non-drill panels.
 *
 * The name comes from the panel registry, so the notice calls the panel what its
 * own header calls it. A second vocabulary lived here and called `build`
 * "Practice", so a locked **Build** panel announced "Practice is part of Pro".
 */
export function practicePanelDrill(kind: string | undefined | null): string | null {
  const resolved = resolvePanelKind(kind);
  return PRACTICE_PANEL_KINDS.has(resolved) ? panelTitle(resolved) : null;
}

/**
 * The silhouette a locked panel leaves behind. Keyed off the RESOLVED kind, so
 * a saved board carrying `?kind=typing` gets Run's shape rather than the
 * fallback. Non-drill panels get the neutral card.
 */
export function practicePanelShape(kind: string | undefined | null): LockedDrillShape {
  switch (resolvePanelKind(kind)) {
    case 'run':
      return 'editor';
    case 'build':
      return 'assemble';
    default:
      return 'card';
  }
}

export function panelAccessBlocksBody(
  access: CatalogItemAccessState,
  kind: string | undefined | null,
  layoutHostMode = false,
): boolean {
  if (access.state === 'open') return false;
  if (access.state === 'resolving') return true;
  if (access.read !== true) return true;
  const rawKind = kind ?? '';
  const resolvedKind = resolvePanelKind(rawKind) || rawKind;
  return layoutHostMode || !READ_TIER_SAFE_PANEL_KINDS.has(resolvedKind);
}
