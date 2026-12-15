/** Practice hero node id used by the Learn Studio mosaic. */
export const STUDIO_WORKSPACE_PANEL_ID = 'workspace';

/**
 * Whether an outside pointer event should restore a TypeAlong-maximized mosaic
 * panel. Clicks inside the panel node or in portaled overlays stay maximized.
 */
export function shouldRestoreMaximizedOnOutside(
  target: EventTarget | null,
  panelId: string = STUDIO_WORKSPACE_PANEL_ID,
  root?: ParentNode,
): boolean {
  if (!(target instanceof Element)) return true;

  // Portaled menus / dialogs opened from the panel (Radix, role-based fallbacks).
  if (
    target.closest('[data-radix-popper-content-wrapper]') ||
    target.closest('[data-radix-portal]') ||
    target.closest('[role="menu"]') ||
    target.closest('[role="listbox"]') ||
    target.closest('[role="dialog"]')
  ) {
    return false;
  }

  const scope = root ?? document;
  const node = scope.querySelector(`.react-flow__node[data-id="${CSS.escape(panelId)}"]`);
  if (node?.contains(target)) return false;
  return true;
}
