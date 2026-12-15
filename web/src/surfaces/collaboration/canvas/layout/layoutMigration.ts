import type { LayoutEntry } from '@/store/canvas-layout';
import { PANEL_KIND_ALIASES } from '@/core/panelAliases';
import { SIDEBAR_ONLY_PANELS } from './layout';

// Pure normalizers for persisted canvas layouts, kept out of the render component.

/**
 * Remap absorbed panel ids onto their canonical keys before dock-only stripping
 * (so `replay`→`diff` survives; otherwise SIDEBAR_ONLY_PANELS would delete replay first).
 */
export function remapAliasedLayoutNodes(entry: LayoutEntry): LayoutEntry {
  const nodes = { ...entry.nodes };
  const removed = [...entry.removed];
  let changed = false;
  for (const [from, to] of Object.entries(PANEL_KIND_ALIASES)) {
    if (!nodes[from]) continue;
    if (!nodes[to]) nodes[to] = nodes[from]!;
    delete nodes[from];
    if (!removed.includes(from)) removed.push(from);
    changed = true;
  }
  if (!changed) return entry;
  return { ...entry, nodes, removed };
}

/** Fold aliased panel kinds onto their canonical ids; strip dock-only panels. */
export function migrateVisualizeLayoutEntry(entry: LayoutEntry): LayoutEntry {
  const aliased = remapAliasedLayoutNodes(entry);
  const nodes = { ...aliased.nodes };
  const removed = [...aliased.removed];
  for (const id of SIDEBAR_ONLY_PANELS) {
    if (nodes[id]) {
      delete nodes[id];
      if (!removed.includes(id)) removed.push(id);
    }
  }
  // Spread first: the entry also carries the saved viewport and removed edges.
  return { ...aliased, nodes, removed };
}

function stripLayoutHeights(entry: LayoutEntry): LayoutEntry {
  const nodes: LayoutEntry['nodes'] = {};
  for (const [id, saved] of Object.entries(entry.nodes)) {
    // snapFill panels don't size to content, so their saved height is the only one they have.
    if (saved.snapFill) {
      nodes[id] = saved;
      continue;
    }
    const { height: _, ...rest } = saved;
    nodes[id] = rest;
  }
  return { ...entry, nodes };
}

export function migrateLayouts(stored: Record<string, LayoutEntry>): Record<string, LayoutEntry> {
  const out: Record<string, LayoutEntry> = {};
  for (const [key, entry] of Object.entries(stored)) {
    let migrated = entry;
    if (key.endsWith(':visualize')) migrated = migrateVisualizeLayoutEntry(entry);
    else if (key.endsWith(':learn')) migrated = remapAliasedLayoutNodes(entry);
    out[key] = stripLayoutHeights(migrated);
  }
  return out;
}
