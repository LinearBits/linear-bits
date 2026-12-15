import type { PanelFlowNode, PanelNodeData, PanelNodeStyle } from '@/lib/canvas/panelFlowTypes';
import type { SavedNode } from '@/store/canvas-layout';
import { layoutFixedWidth } from '../layout/layout';

// Pure helpers for serializing/restoring a panel node's persisted position + width.
// Extracted from CanvasStage to keep the persistence math testable and side-effect free.

function finiteNumber(value: number | undefined): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : undefined;
}

function safePosition(position: { x: number; y: number }): { x: number; y: number } {
  return {
    x: finiteNumber(position.x) ?? 0,
    y: finiteNumber(position.y) ?? 0,
  };
}

function snapNodeWidth(n: PanelFlowNode): number | undefined {
  return finiteNumber(n.width);
}

/** Persist position, size, and chrome state for session restore (#76). */
export function snapNodeLayout(n: PanelFlowNode): {
  position: { x: number; y: number };
  width?: number;
  height?: number;
  parentId?: string;
  layoutSlots?: (string | null)[];
  slotIndex?: number;
  collapsed?: boolean;
  locked?: boolean;
  snapFill?: boolean;
  freeform?: boolean;
  accent?: string;
  title?: string;
  style?: PanelNodeStyle;
  kind?: string;
} {
  const data = n.data as PanelNodeData;
  const kind = data?.kind ?? n.id;
  const entry: {
    position: { x: number; y: number };
    width?: number;
    height?: number;
    parentId?: string;
    layoutSlots?: (string | null)[];
    slotIndex?: number;
    collapsed?: boolean;
    locked?: boolean;
    snapFill?: boolean;
    freeform?: boolean;
    accent?: string;
    title?: string;
    style?: PanelNodeStyle;
    kind?: string;
  } = { position: safePosition(n.position) };
  if (data?.kind && data.kind !== n.id) entry.kind = data.kind;
  if (kind !== 'workbench') {
    const w = snapNodeWidth(n);
    if (w != null) entry.width = w;
  }
  const height = finiteNumber(n.height);
  if (height != null) entry.height = height;
  if (n.parentId?.trim()) entry.parentId = n.parentId.trim();
  if (data.layoutSlots?.some(Boolean)) entry.layoutSlots = [...data.layoutSlots];
  if (Number.isInteger(data.slotIndex)) entry.slotIndex = data.slotIndex as number;
  if (data.collapsed) entry.collapsed = true;
  if (data.locked) entry.locked = true;
  if (data.snapFill) entry.snapFill = true;
  if (data.freeform) entry.freeform = true;
  if (data.accent) entry.accent = data.accent;
  const title = customTitleOf(data);
  if (title) entry.title = title;
  if (data.style && Object.keys(data.style).length > 0) entry.style = { ...data.style };
  return entry;
}

function customTitleOf(data: PanelNodeData): string | undefined {
  return data.customTitle && data.title?.trim() ? data.title.trim() : undefined;
}

function matchesSavedStyle(style: PanelNodeStyle | undefined, saved: PanelNodeStyle | undefined) {
  if (!style) return saved === undefined;
  const keys = Object.keys(style);
  if (keys.length === 0) return saved === undefined;
  if (!saved || keys.length !== Object.keys(saved).length) return false;
  return keys.every((key) =>
    Object.is((style as Record<string, unknown>)[key], (saved as Record<string, unknown>)[key]),
  );
}

/** Compare only the fields snapNodeLayout persists, without allocating a snapshot. */
export function matchesSavedNodeLayout(n: PanelFlowNode, saved: SavedNode | undefined): boolean {
  if (!saved) return false;
  const data = n.data as PanelNodeData;
  const kind = data?.kind ?? n.id;
  const slots = data.layoutSlots?.some(Boolean) ? data.layoutSlots : undefined;
  const savedSlots = saved.layoutSlots;
  return (
    saved.position.x === (finiteNumber(n.position.x) ?? 0) &&
    saved.position.y === (finiteNumber(n.position.y) ?? 0) &&
    saved.width === (kind === 'workbench' ? undefined : snapNodeWidth(n)) &&
    saved.height === finiteNumber(n.height) &&
    saved.parentId === (n.parentId?.trim() || undefined) &&
    (slots
      ? !!savedSlots &&
        slots.length === savedSlots.length &&
        slots.every((slot, i) => slot === savedSlots[i])
      : savedSlots === undefined) &&
    saved.slotIndex === (Number.isInteger(data.slotIndex) ? data.slotIndex : undefined) &&
    (saved.collapsed === true) === !!data.collapsed &&
    (saved.locked === true) === !!data.locked &&
    (saved.snapFill === true) === !!data.snapFill &&
    (saved.freeform === true) === !!data.freeform &&
    saved.accent === (data.accent || undefined) &&
    saved.title === customTitleOf(data) &&
    saved.kind === (data?.kind && data.kind !== n.id ? data.kind : undefined) &&
    matchesSavedStyle(data.style, saved.style)
  );
}

export function restoreNodeWidth(
  kind: string,
  savedWidth: number | undefined,
  layoutWidth: number | undefined,
): number | undefined {
  const raw = finiteNumber(savedWidth) ?? finiteNumber(layoutWidth);
  const maxW = layoutFixedWidth(kind);
  if (raw == null) return raw;
  return maxW != null ? Math.min(raw, maxW) : raw;
}
