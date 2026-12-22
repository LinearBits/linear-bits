import {
  defaultEdgeOpts,
  normalizeBgVariant,
  normalizeEdgeOpts as normalizeCanvasEdgeOpts,
  type BgVariant,
  type EdgeOpts,
} from '@/lib/canvas/layoutPrefs';
import { readStorageJson } from '@/store/persistence/storage';
import { createSyncStore } from '@/store/createSyncStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { normalizeSavedNode, type SavedNode } from './layoutStore';
import { isRecord } from '@/lib/utils/isRecord';
import { trimToNull } from '@/lib/utils/trimToNull';

/** User-saved layout snapshot (removed panels + node positions). */
export interface CustomLayoutPreset {
  readonly id: string;
  readonly name: string;
  readonly removed: readonly string[];
  readonly nodes: Readonly<Record<string, SavedNode>>;
  readonly removedEdges?: readonly string[];
}

export interface CanvasPrefs {
  readonly edgeOpts: EdgeOpts;
  readonly bg: BgVariant;
  readonly minimap: boolean;
  readonly gridGap: number;
  readonly customPresets: readonly CustomLayoutPreset[];
}

const KEY = STORAGE_KEYS.CANVAS_PREFS;
const MAX_CUSTOM_PRESETS = 24;
export const GRID_GAP_MIN = 12;
export const GRID_GAP_MAX = 48;
const DEFAULT_GRID_GAP = 20;

const DEFAULTS: Readonly<CanvasPrefs> = {
  edgeOpts: defaultEdgeOpts,
  bg: 'dots',
  minimap: true,
  gridGap: DEFAULT_GRID_GAP,
  customPresets: [],
};

interface StoredCanvasPrefs {
  edgeOpts?: Partial<EdgeOpts>;
  bg?: BgVariant;
  minimap?: boolean;
  gridGap?: number;
  customPresets?: unknown;
}

function normalizeGridGap(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_GRID_GAP;
  return Math.round(Math.max(GRID_GAP_MIN, Math.min(GRID_GAP_MAX, value)));
}

function normalizeId(value: unknown): string | null {
  return trimToNull(value);
}

function normalizeCustomPreset(value: unknown): CustomLayoutPreset | null {
  if (!isRecord(value)) return null;
  const id = normalizeId(value.id);
  const name = normalizeId(value.name);
  if (!id || !name) return null;
  const removed = Array.isArray(value.removed)
    ? value.removed
        .filter((r): r is string => typeof r === 'string' && !!r.trim())
        .map((r) => r.trim())
    : [];
  const nodes: Record<string, SavedNode> = {};
  if (isRecord(value.nodes)) {
    for (const [rawId, rawNode] of Object.entries(value.nodes)) {
      const nodeId = normalizeId(rawId);
      const node = normalizeSavedNode(rawNode);
      if (nodeId && node) nodes[nodeId] = node;
    }
  }
  const removedEdges = Array.isArray(value.removedEdges)
    ? value.removedEdges
        .filter((r): r is string => typeof r === 'string' && !!r.trim())
        .map((r) => r.trim())
    : undefined;
  return {
    id,
    name,
    removed,
    nodes,
    ...(removedEdges?.length ? { removedEdges } : {}),
  };
}

function normalizeCustomPresets(value: unknown): CustomLayoutPreset[] {
  if (!Array.isArray(value)) return [];
  const out: CustomLayoutPreset[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    const preset = normalizeCustomPreset(raw);
    if (!preset || seen.has(preset.id)) continue;
    seen.add(preset.id);
    out.push(preset);
    if (out.length >= MAX_CUSTOM_PRESETS) break;
  }
  return out;
}

function defaultPrefs(): CanvasPrefs {
  return {
    edgeOpts: { ...DEFAULTS.edgeOpts },
    bg: DEFAULTS.bg,
    minimap: DEFAULTS.minimap,
    gridGap: DEFAULTS.gridGap,
    customPresets: [],
  };
}

function normalizePrefs(value: StoredCanvasPrefs | CanvasPrefs | null): CanvasPrefs {
  if (!value) return defaultPrefs();
  return {
    edgeOpts: normalizeCanvasEdgeOpts(value.edgeOpts),
    bg: normalizeBgVariant(value.bg, DEFAULTS.bg),
    minimap: typeof value.minimap === 'boolean' ? value.minimap : DEFAULTS.minimap,
    gridGap: normalizeGridGap(value.gridGap),
    customPresets: normalizeCustomPresets(
      (value as StoredCanvasPrefs).customPresets ?? (value as CanvasPrefs).customPresets,
    ),
  };
}

function load(): CanvasPrefs {
  const raw = readStorageJson<StoredCanvasPrefs | CanvasPrefs | null>(
    KEY,
    null,
    (value): value is StoredCanvasPrefs | CanvasPrefs => {
      if (!value || typeof value !== 'object') return false;
      const v = value as StoredCanvasPrefs;
      return (
        typeof v.bg === 'string' ||
        typeof v.minimap === 'boolean' ||
        typeof v.gridGap === 'number' ||
        !!v.edgeOpts ||
        Array.isArray(v.customPresets)
      );
    },
  );
  return normalizePrefs(raw);
}

const store = createSyncStore<CanvasPrefs>(KEY, load);

export function loadCanvasPrefs(): CanvasPrefs {
  return store.get();
}

export function saveCanvasPrefs(
  p: Omit<CanvasPrefs, 'customPresets' | 'minimap' | 'gridGap'> & {
    minimap?: boolean;
    gridGap?: number;
    customPresets?: readonly CustomLayoutPreset[];
  },
): void {
  const current = store.get();
  const customPresets = p.customPresets ?? current.customPresets;
  const minimap = typeof p.minimap === 'boolean' ? p.minimap : current.minimap;
  const gridGap = p.gridGap !== undefined ? normalizeGridGap(p.gridGap) : current.gridGap;
  // Every canvas mount re-saves its prefs; skip the rewrite + subscriber fan-out
  // when nothing changed (presets compare by identity — callers replace them).
  if (customPresets === current.customPresets) {
    const edgeOpts = normalizeCanvasEdgeOpts(p.edgeOpts);
    if (
      normalizeBgVariant(p.bg, DEFAULTS.bg) === current.bg &&
      minimap === current.minimap &&
      gridGap === current.gridGap &&
      edgeOpts.pathType === current.edgeOpts.pathType &&
      edgeOpts.animated === current.edgeOpts.animated &&
      edgeOpts.strokeWidth === current.edgeOpts.strokeWidth &&
      edgeOpts.arrow === current.edgeOpts.arrow
    ) {
      return;
    }
  }
  store.set(normalizePrefs({ edgeOpts: p.edgeOpts, bg: p.bg, minimap, gridGap, customPresets }));
}

export function patchCanvasDisplayPrefs(patch: { minimap?: boolean; gridGap?: number }): void {
  const current = store.get();
  saveCanvasPrefs({
    edgeOpts: current.edgeOpts,
    bg: current.bg,
    customPresets: current.customPresets,
    ...(patch.minimap !== undefined ? { minimap: patch.minimap } : { minimap: current.minimap }),
    ...(patch.gridGap !== undefined ? { gridGap: patch.gridGap } : { gridGap: current.gridGap }),
  });
}

export function useCanvasPrefs(): CanvasPrefs {
  return store.use();
}

/** Persist a named custom layout preset (upsert by id). */
export function upsertCustomLayoutPreset(preset: CustomLayoutPreset): void {
  const normalized = normalizeCustomPreset(preset);
  if (!normalized) return;
  const current = loadCanvasPrefs();
  const rest = current.customPresets.filter((p) => p.id !== normalized.id);
  saveCanvasPrefs({
    ...current,
    customPresets: [normalized, ...rest].slice(0, MAX_CUSTOM_PRESETS),
  });
}

export function deleteCustomLayoutPreset(id: string): void {
  const clean = id.trim();
  if (!clean) return;
  const current = loadCanvasPrefs();
  saveCanvasPrefs({
    ...current,
    customPresets: current.customPresets.filter((p) => p.id !== clean),
  });
}

export function getCustomLayoutPreset(id: string): CustomLayoutPreset | null {
  const clean = id.trim();
  if (!clean) return null;
  return loadCanvasPrefs().customPresets.find((p) => p.id === clean) ?? null;
}
