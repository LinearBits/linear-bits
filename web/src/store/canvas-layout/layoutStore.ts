import { readStorageJson } from '@/store/persistence/storage';
import { createSyncStore } from '@/store/createSyncStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import type { PanelNodeStyle } from '@/lib/canvas/panelFlowTypes';
import { finiteNumber } from '@/lib/utils/clamp';
import { isRecord } from '@/lib/utils/isRecord';
import { trimToNull } from '@/lib/utils/trimToNull';

/**
 * Persisted canvas layouts (#73, #76). Per `${pluginId}:${mode}` key we store dragged
 * positions/resizes, panel chrome state, viewport, and which panels were trash-removed.
 */
export interface SavedNode {
  position: { x: number; y: number };
  width?: number;
  height?: number;
  parentId?: string;
  layoutSlots?: (string | null)[];
  slotIndex?: number;
  collapsed?: boolean;
  locked?: boolean;
  /** Panel was snapped/tiled to fill a viewport region — keep its explicit height on restore. */
  snapFill?: boolean;
  /** Problem board piece the user moved — restore it instead of re-docking the board. */
  freeform?: boolean;
  accent?: string;
  /** Set only when someone renamed the panel — built titles stay live. */
  title?: string;
  style?: PanelNodeStyle;
  /** Panel kind when spawned with a unique instance id (`whiteboard-1-...`). */
  kind?: string;
}

interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface LayoutEntry {
  nodes: Record<string, SavedNode>;
  removed: string[];
  /** Shell edge ids the user deleted (e.g. optional problem→viz). */
  removedEdges?: string[];
  /** Last camera position for this plugin+mode canvas. */
  viewport?: CanvasViewport;
}

const KEY = STORAGE_KEYS.LAYOUTS;
export const PANEL_TITLE_MAX = 80;

function normalizeId(value: unknown): string | null {
  return trimToNull(value);
}

function positiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

function nonNegativeInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : undefined;
}

function compactIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const rawId of value) {
    const id = normalizeId(rawId);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function normalizeLayoutSlots(value: unknown): (string | null)[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.map((slot) => normalizeId(slot));
}

function normalizeViewport(value: unknown): CanvasViewport | undefined {
  if (!isRecord(value)) return undefined;
  const zoom = positiveNumber(value.zoom);
  if (zoom === undefined) return undefined;
  return {
    x: finiteNumber(value.x, 0),
    y: finiteNumber(value.y, 0),
    zoom,
  };
}

export function normalizeSavedNode(value: unknown): SavedNode | null {
  if (!isRecord(value) || !isRecord(value.position)) return null;
  const width = positiveNumber(value.width);
  const height = positiveNumber(value.height);
  const parentId = normalizeId(value.parentId);
  const layoutSlots = normalizeLayoutSlots(value.layoutSlots);
  const slotIndex = nonNegativeInt(value.slotIndex);
  const accent = normalizeId(value.accent);
  const title = trimToNull(value.title)?.slice(0, PANEL_TITLE_MAX);
  const kind = normalizeId(value.kind);
  return {
    position: {
      x: finiteNumber(value.position.x, 0),
      y: finiteNumber(value.position.y, 0),
    },
    ...(width ? { width } : {}),
    ...(height ? { height } : {}),
    ...(parentId ? { parentId } : {}),
    ...(layoutSlots ? { layoutSlots } : {}),
    ...(slotIndex !== undefined ? { slotIndex } : {}),
    ...(value.collapsed === true ? { collapsed: true } : {}),
    ...(value.locked === true ? { locked: true } : {}),
    ...(value.snapFill === true ? { snapFill: true } : {}),
    ...(value.freeform === true ? { freeform: true } : {}),
    ...(accent ? { accent } : {}),
    ...(title ? { title } : {}),
    ...(value.style ? { style: value.style as PanelNodeStyle } : {}),
    ...(kind ? { kind } : {}),
  };
}

function normalizeNodes(value: unknown): Record<string, SavedNode> {
  if (!isRecord(value)) return {};
  const nodes: Record<string, SavedNode> = {};
  for (const [rawId, rawNode] of Object.entries(value)) {
    const id = normalizeId(rawId);
    const node = normalizeSavedNode(rawNode);
    if (id && node) nodes[id] = node;
  }
  return nodes;
}

function normalizeLayoutEntry(value: unknown): LayoutEntry | null {
  if (!isRecord(value)) return null;
  const nodes = normalizeNodes(value.nodes);
  const removedEdges = compactIds(value.removedEdges);
  const viewport = normalizeViewport(value.viewport);
  return {
    nodes,
    removed: compactIds(value.removed),
    ...(removedEdges.length ? { removedEdges } : {}),
    ...(viewport ? { viewport } : {}),
  };
}

function normalizeLayouts(value: unknown): Record<string, LayoutEntry> {
  if (!isRecord(value)) return {};
  const layouts: Record<string, LayoutEntry> = {};
  for (const [rawKey, rawEntry] of Object.entries(value)) {
    const key = normalizeId(rawKey);
    const entry = normalizeLayoutEntry(rawEntry);
    if (key && entry) layouts[key] = entry;
  }
  return layouts;
}

function load(): Record<string, LayoutEntry> {
  return normalizeLayouts(readStorageJson(KEY, {}));
}

const store = createSyncStore<Record<string, LayoutEntry>>(KEY, load);

function sameIds(stored: readonly string[] | undefined, value: unknown): boolean {
  const ids = stored ?? [];
  if (value === undefined) return ids.length === 0;
  return (
    Array.isArray(value) && value.length === ids.length && value.every((id, i) => id === ids[i])
  );
}

function sameJson(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((item, i) => sameJson(item, b[i]));
  }
  if (!isRecord(a) || !isRecord(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && sameJson(a[key], b[key]))
  );
}

function sameSavedNode(stored: SavedNode, value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.position)) return false;
  const slots = stored.layoutSlots;
  return (
    value.position.x === stored.position.x &&
    value.position.y === stored.position.y &&
    value.width === stored.width &&
    value.height === stored.height &&
    value.parentId === stored.parentId &&
    (slots ? sameJson(slots, value.layoutSlots) : value.layoutSlots === undefined) &&
    value.slotIndex === stored.slotIndex &&
    (value.collapsed === true) === (stored.collapsed === true) &&
    (value.locked === true) === (stored.locked === true) &&
    (value.snapFill === true) === (stored.snapFill === true) &&
    (value.freeform === true) === (stored.freeform === true) &&
    value.accent === stored.accent &&
    value.title === stored.title &&
    value.kind === stored.kind &&
    (stored.style ? sameJson(stored.style, value.style) : !value.style)
  );
}

/**
 * True when `value` normalizes to exactly `stored`, an already-normalized entry.
 * Every field must already be in normal form, so a match can reuse `stored`
 * without normalizing; anything in another form (untrimmed ids, a zero width)
 * answers false and takes the normalizing path instead.
 */
function sameLayoutEntry(stored: LayoutEntry, value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.nodes)) return false;
  if (
    !sameIds(stored.removed, value.removed) ||
    !sameIds(stored.removedEdges, value.removedEdges)
  ) {
    return false;
  }
  const viewport = stored.viewport;
  if (
    viewport
      ? !isRecord(value.viewport) ||
        value.viewport.x !== viewport.x ||
        value.viewport.y !== viewport.y ||
        value.viewport.zoom !== viewport.zoom
      : value.viewport !== undefined
  ) {
    return false;
  }
  const nodes = value.nodes;
  const ids = Object.keys(nodes);
  return (
    ids.length === Object.keys(stored.nodes).length &&
    ids.every(
      (id) => Object.hasOwn(stored.nodes, id) && sameSavedNode(stored.nodes[id]!, nodes[id]),
    )
  );
}

export function loadLayouts(): Record<string, LayoutEntry> {
  return store.get();
}

/**
 * Persist every canvas layout. Callers hand back the whole map on each viewport
 * change and node-drag settle, so an entry that still matches the stored one keeps
 * its reference without being normalized again, and a map with nothing changed
 * neither re-serializes the blob nor notifies subscribers.
 */
export function saveLayouts(data: Record<string, LayoutEntry>): void {
  const current = store.get();
  const next: Record<string, LayoutEntry> = {};
  for (const [rawKey, rawEntry] of Object.entries(data)) {
    const key = normalizeId(rawKey);
    if (!key) continue;
    const stored = Object.hasOwn(current, key) ? current[key] : undefined;
    if (stored && sameLayoutEntry(stored, rawEntry)) {
      next[key] = stored;
      continue;
    }
    const entry = normalizeLayoutEntry(rawEntry);
    if (entry) next[key] = stored && sameLayoutEntry(stored, entry) ? stored : entry;
  }
  const keys = Object.keys(next);
  if (
    keys.length === Object.keys(current).length &&
    keys.every((key) => Object.hasOwn(current, key) && current[key] === next[key])
  ) {
    return;
  }
  store.set(next);
}
