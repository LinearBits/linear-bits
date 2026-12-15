import type { ComponentType, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/** Stable id for a problem-aside explanation widget. */
export type AsideWidgetId = string;

/**
 * A pluggable aside-deck widget. Built per-problem in the panel so bodies can
 * close over item/input/recipe data without a global context.
 */
export interface AsideWidget {
  id: AsideWidgetId;
  title: string;
  icon: LucideIcon;
  /** Ascending default sort key when the id is new to prefs. */
  order: number;
  /** Short blurb shown in the manage popover preview. */
  description: string;
  /**
   * Docked above the transport bar and always visible. Pinned widgets are
   * excluded from paging and cannot be hidden.
   */
  pinned?: boolean;
  /**
   * A rendered element, not a component. Builders close over item/input data, so
   * a `ComponentType` got a fresh identity every time the active example changed
   * — React treated that as a different component type and remounted the widget,
   * throwing away gallery position and other local state on each switch. An
   * element keeps its stable `type` and just re-renders with new props.
   */
  body: ReactNode;
  /** Compact preview rendered in the manage popover. */
  Preview: ComponentType;
}

/**
 * Persisted deck preferences. Lives here rather than in `asideWidgetPrefs` so
 * `resolveAsideWidgets` can type against it without importing the store module
 * (which imports `DEFAULT_ASIDE_WIDGET_ORDER` back out of it — a cycle).
 */
export interface AsideWidgetPrefs {
  /** Preferred widget id order (global). */
  order: string[];
  /** Widget ids hidden from the deck (global). */
  hidden: string[];
}
