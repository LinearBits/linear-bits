import type { AsideWidget, AsideWidgetId, AsideWidgetPrefs } from './types';
import { PROBLEM_MEMORY_WIDGET_IDS, SAMPLE_CODE_WIDGET_ID } from './widgetIds';

/** Default id order for newly seen widgets (matches builtin `order` fields). */
export const DEFAULT_ASIDE_WIDGET_ORDER: readonly AsideWidgetId[] = [
  ...PROBLEM_MEMORY_WIDGET_IDS,
  SAMPLE_CODE_WIDGET_ID,
  'lowest-bit',
];

/**
 * Merge saved order with currently available ids: keep known saved order, drop
 * unknown ids, and seed newly available widgets at their authored `order`.
 */
export function mergeAsideWidgetOrder(
  savedOrder: readonly string[],
  available: readonly AsideWidget[],
): AsideWidgetId[] {
  const availableIds = new Set(available.map((widget) => widget.id));
  const availableById = new Map(available.map((widget) => [widget.id, widget]));
  const merged: AsideWidgetId[] = [];

  for (const id of savedOrder) {
    if (!availableIds.has(id) || merged.includes(id)) continue;
    merged.push(id);
  }

  const missing = available
    .filter((widget) => !merged.includes(widget.id))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));

  if (merged.length === 0) return missing.map((widget) => widget.id);

  const savedOrderFloor = Math.min(
    ...merged.map((id) => availableById.get(id)?.order ?? Number.POSITIVE_INFINITY),
  );
  const leading = missing.filter((widget) => widget.order < savedOrderFloor);
  const trailing = missing.filter((widget) => widget.order >= savedOrderFloor);

  return [...leading.map((widget) => widget.id), ...merged, ...trailing.map((widget) => widget.id)];
}

/** Hidden set clamped to currently available ids (pinned widgets can never hide). */
export function clampAsideWidgetHidden(
  hidden: readonly string[],
  availableIds: readonly string[],
  pinnedIds: readonly string[] = [],
): AsideWidgetId[] {
  const allowed = new Set(availableIds);
  const pinned = new Set(pinnedIds);
  const out: AsideWidgetId[] = [];
  for (const id of hidden) {
    if (!allowed.has(id) || pinned.has(id) || out.includes(id)) continue;
    out.push(id);
  }
  return out;
}

/** Pinned widgets keep relative order from the resolved deck order. */
function pinnedAsideWidgets(ordered: readonly AsideWidget[]): AsideWidget[] {
  return ordered.filter((widget) => widget.pinned);
}

function orderAsideWidgets(
  available: readonly AsideWidget[],
  order: readonly string[],
): AsideWidget[] {
  const byId = new Map(available.map((widget) => [widget.id, widget]));
  const ordered: AsideWidget[] = [];
  for (const id of order) {
    const widget = byId.get(id);
    if (widget) ordered.push(widget);
  }
  for (const widget of available) {
    if (!ordered.some((entry) => entry.id === widget.id)) ordered.push(widget);
  }
  return ordered;
}

export function visibleAsideWidgets(
  ordered: readonly AsideWidget[],
  hidden: readonly string[],
): AsideWidget[] {
  const hiddenSet = new Set(hidden);
  return ordered.filter((widget) => !widget.pinned && !hiddenSet.has(widget.id));
}

/** Apply prefs to available widgets → ordered list + pageable/pinned deck. */
export function resolveAsideWidgets(
  available: readonly AsideWidget[],
  prefs: AsideWidgetPrefs,
): {
  ordered: AsideWidget[];
  visible: AsideWidget[];
  pinned: AsideWidget[];
  order: AsideWidgetId[];
  hidden: AsideWidgetId[];
} {
  const order = mergeAsideWidgetOrder(prefs.order, available);
  const ordered = orderAsideWidgets(available, order);
  const pinnedIds = ordered.filter((widget) => widget.pinned).map((widget) => widget.id);
  const hidden = clampAsideWidgetHidden(
    prefs.hidden,
    available.map((widget) => widget.id),
    pinnedIds,
  );
  const visible = visibleAsideWidgets(ordered, hidden);
  const pinned = pinnedAsideWidgets(ordered);
  return { ordered, visible, pinned, order, hidden };
}
