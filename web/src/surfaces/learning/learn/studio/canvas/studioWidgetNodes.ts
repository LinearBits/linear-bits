/** Bottom mosaic widgets under the brief/hero columns — none currently. */
export const STUDIO_WIDGET_NODE_IDS = [] as const;

export const STUDIO_WIDGET_ID_SET = new Set<string>(STUDIO_WIDGET_NODE_IDS);

/** Stable key for the visible widget set (order-independent). */
export function studioWidgetSetKey(ids: readonly string[]): string {
  return [...ids].sort().join(',');
}

/**
 * Bottom widget ids for the active spine stage. Learn studio is Brief | Run
 * only — no Notes (or other) band under the brief column.
 */
export function studioWidgetsForStage(
  _activeStage: string,
  _hiddenIds: ReadonlySet<string> = new Set(),
): readonly string[] {
  return [];
}
