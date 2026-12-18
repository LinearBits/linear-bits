import type { PanelFlowNode } from '@/lib/canvas/panelTypes';
import {
  PREP_FOCUS_LANES,
  channelFor,
  isMergedPrepKind,
  type PrepFocus,
} from '@/lib/canvas/consoleChannels';

export type ConsolePreset = 'auto' | 'code' | 'board' | 'split' | 'prep';

export interface ConsoleRect {
  width: number;
  height: number;
}

/**
 * Re-sequence a docked column after a drag-reorder. `columnIds` is the column's
 * members in top-to-bottom order (may or may not include the dragged panel,
 * since a drag pulls it out of place); the dragged panel is spliced in relative
 * to the drop target. Returns the new top-to-bottom id order — index i is the
 * panel's `dockOrder`. A missing target appends the dragged panel to the end.
 */
export function reorderedColumnIds(
  columnIds: string[],
  draggedId: string,
  targetId: string,
  insertAfter: boolean,
): string[] {
  const ids = columnIds.filter((id) => id !== draggedId);
  const targetIdx = ids.indexOf(targetId);
  const at = targetIdx < 0 ? ids.length : insertAfter ? targetIdx + 1 : targetIdx;
  ids.splice(at, 0, draggedId);
  return ids;
}

/** Board inset and gutter — one 8px rhythm so docked cards read as one sheet. */
const PAD = 8;
const GAP = 8;
const HOST_EVALUATION = ['interview-evaluation', 'interview-scorecard', 'interview-recap'];
const HOST_SESSION = [
  'interview-session',
  'interview-room',
  'interview-export',
  'interview-timeline',
];

/** A column is an ordered list of channel kinds plus a relative width weight. */
interface Column {
  kinds: string[];
  weight: number;
  drawing?: boolean;
}

interface DockColumn {
  ids: string[];
  weight: number;
  drawing?: boolean;
}

/** Narrowest a docked column may get, by the channels it holds. */
function consoleColumnFloor(kinds: readonly string[]): number {
  return kinds.includes('whiteboard')
    ? 560
    : kinds.includes('collab-code')
      ? 420
      : kinds.some((kind) => kind.startsWith('prep-'))
        ? 320
        : 300;
}

function columnMinWidth(col: DockColumn, width: number, kindOf: (id: string) => string): number {
  return Math.min(consoleColumnFloor(col.ids.map(kindOf)), Math.max(1, width - PAD * 2));
}

/** The drawing surface anchors every live preset; supporting tools fill adjacent columns. */
function columnsFor(
  preset: ConsolePreset,
  present: (k: string) => boolean,
  prepFocus?: PrepFocus,
): Column[] {
  const f = (kinds: string[]) => kinds.filter(present);
  // A focused prep lane gives each of its cards a full column — a merged card
  // spreads its sections side by side once it is wide enough.
  if (preset === 'prep' && prepFocus && prepFocus !== 'all') {
    return PREP_FOCUS_LANES[prepFocus]
      .map((kind) => ({ kinds: f([kind]), weight: 1 }))
      .filter((c) => c.kinds.length > 0);
  }
  const drawing = (weight: number): Column => ({
    kinds: f(['whiteboard']),
    weight,
    drawing: true,
  });
  let cols: Column[];
  switch (preset) {
    case 'code':
      cols = [
        drawing(0.31),
        { kinds: f(['collab-code']), weight: 0.43 },
        { kinds: f(['workbench', 'notes']), weight: 0.14 },
        { kinds: f([...HOST_EVALUATION, ...HOST_SESSION]), weight: 0.12 },
      ];
      break;
    case 'board':
      cols = [
        drawing(0.52),
        { kinds: f(['collab-code']), weight: 0.26 },
        { kinds: f(['workbench', 'notes']), weight: 0.12 },
        { kinds: f([...HOST_EVALUATION, ...HOST_SESSION]), weight: 0.1 },
      ];
      break;
    case 'split':
      cols = [
        drawing(0.42),
        { kinds: f(['collab-code']), weight: 0.38 },
        { kinds: f(['workbench', 'notes']), weight: 0.12 },
        { kinds: f([...HOST_EVALUATION, ...HOST_SESSION]), weight: 0.08 },
      ];
      break;
    case 'prep':
      cols = [
        drawing(0.3),
        { kinds: f(['prep-brief']), weight: 0.34 },
        { kinds: f(['prep-agenda']), weight: 0.36 },
        {
          kinds: f(['collab-code', 'workbench', 'notes', ...HOST_SESSION, ...HOST_EVALUATION]),
          weight: 0.3,
        },
      ];
      break;
    case 'auto':
    default:
      cols = [
        drawing(0.42),
        { kinds: f(['collab-code']), weight: 0.31 },
        { kinds: f(['workbench', 'notes']), weight: 0.15 },
        { kinds: f([...HOST_EVALUATION, ...HOST_SESSION]), weight: 0.12 },
      ];
      break;
  }
  return cols.filter((c) => c.kinds.length > 0);
}

/** Keep drawing and code usable before merging supporting columns. */
function fitColumns(
  columns: DockColumn[],
  width: number,
  kindOf: (id: string) => string,
): DockColumn[] {
  const cols = columns.map((c) => ({ ...c, ids: [...c.ids] }));
  const priority = (col: DockColumn) =>
    col.drawing ? 2 : col.ids.some((id) => kindOf(id) === 'collab-code') ? 1 : 0;
  while (cols.length > 1) {
    const total = cols.reduce((s, c) => s + c.weight, 0) || 1;
    const avail = width - PAD * 2 - GAP * (cols.length - 1);
    const widths = cols.map((c) => (avail * c.weight) / total);
    const floors = cols.map((col) => columnMinWidth(col, width, kindOf));
    if (avail >= floors.reduce((sum, floor) => sum + floor, 0)) {
      // Give small utility lanes their minimum width before distributing the
      // rest by preset weight. A usable four-column desktop should not become
      // three columns just because one lane's preferred share was narrow.
      const fixed = new Set<number>();
      let remaining = avail;
      let remainingWeight = total;
      while (remainingWeight > 0) {
        const undersized = cols.findIndex(
          (c, i) => !fixed.has(i) && (remaining * c.weight) / remainingWeight < floors[i]!,
        );
        if (undersized < 0) break;
        fixed.add(undersized);
        remaining -= floors[undersized]!;
        remainingWeight -= cols[undersized]!.weight;
      }
      cols.forEach((c, i) => {
        c.weight = fixed.has(i) ? floors[i]! : (remaining * c.weight) / (remainingWeight || 1);
      });
      break;
    }
    const corePresent = cols.some((col) => priority(col) > 0);
    const utilityIndexes = cols.flatMap((col, index) => (priority(col) === 0 ? [index] : []));
    if (corePresent && utilityIndexes.length < 2) {
      // Preserve drawing and code as full-height columns. The board viewport
      // scrolls horizontally when their combined minimum exceeds its width.
      cols.forEach((col, index) => {
        col.weight = floors[index]!;
      });
      break;
    }
    if (corePresent) {
      const [first, second] = utilityIndexes.slice(-2);
      const left = cols[first!]!;
      const right = cols[second!]!;
      left.ids.push(...right.ids);
      left.weight += right.weight;
      cols.splice(second!, 1);
      continue;
    }
    const minIdx =
      cols
        .map((c, i) => ({ i, width: widths[i]!, priority: priority(c) }))
        .sort((a, b) => a.priority - b.priority || a.width - b.width)[0]?.i ?? 0;
    // When the only companion is too narrow, a single stacked column is the
    // usable mobile fallback. Otherwise merge supporting tools with each other.
    const left = minIdx - 1;
    const right = minIdx + 1;
    const neighbors = [left, right].filter((i) => i >= 0 && i < cols.length);
    const nb = neighbors.sort((a, b) => priority(cols[a]!) - priority(cols[b]!))[0]!;
    const merged = cols[nb]!;
    merged.ids =
      nb < minIdx ? [...merged.ids, ...cols[minIdx]!.ids] : [...cols[minIdx]!.ids, ...merged.ids];
    merged.weight += cols[minIdx]!.weight;
    merged.drawing = Boolean(merged.drawing || cols[minIdx]!.drawing);
    cols.splice(minIdx, 1);
  }
  return cols;
}

/**
 * Dock the visible interview channels into a filled grid for the console band.
 * Each panel gets an explicit position + size and `snapFill` so it stretches to
 * fill its cell — panels stay draggable (React Flow), this just (re)snaps them.
 */
/** Header-only height for a collapsed channel. */
const COLLAPSED_H = 28;
const STACK_TABS_H = 34;
/** Top of a short-viewport tab stack — the board surface keys its stack tabs on it. */
export const CONSOLE_STACK_Y = PAD + STACK_TABS_H;
/**
 * Keyed on CANONICAL channel kinds only. Both lookups below resolve through
 * `channelFor`, which folds the aliases in consoleChannels.ts — `interview-room`,
 * `interview-timeline`, `interview-scorecard`, `interview-export` and
 * `interview-recap` all become `interview-session`/`interview-evaluation`, so an
 * entry under those names can never be read. Adding one looks like tuning a
 * panel and does nothing.
 */
const ROW_WEIGHT: Record<string, number> = {
  workbench: 0.7,
  whiteboard: 1.7,
  notes: 0.24,
  'interview-session': 0.95,
  'interview-evaluation': 0.95,
  'prep-brief': 1.3,
  'prep-agenda': 1.4,
};

/**
 * Floor height (px, header included) below which a channel's body stops being
 * usable — a note editor you cannot type two lines into, a roster with no room
 * for a row. Weight alone used to decide the split, so a low-weight card in a
 * tall column collapsed to its header: `notes` (weight 0.24) beside
 * `interview-session` (0.95) landed at 101px with its editor and footer cut off.
 * Heights are now handed out as floor-first, surplus-by-weight.
 */
const ROW_MIN_H: Record<string, number> = {
  workbench: 200,
  whiteboard: 360,
  'collab-code': 360,
  notes: 188,
  // The grouped Session / Review cards carry a tab strip plus whichever tab body
  // is showing, so their floor is the tallest of the bodies they host.
  'interview-session': 232,
  'interview-evaluation': 232,
  'prep-brief': 320,
  'prep-agenda': 300,
};
const DEFAULT_MIN_H = 160;

interface ChannelState {
  unplugged?: boolean;
  maximized?: boolean;
  collapsed?: boolean;
}
const stateOf = (n: PanelFlowNode): ChannelState => (n.data ?? {}) as ChannelState;
const channelKindOf = (n: PanelFlowNode) => channelFor(n.data?.kind)?.kind ?? n.data?.kind ?? '';
const notesFloat = (n: PanelFlowNode, floatNotes?: boolean) =>
  floatNotes === true && channelKindOf(n) === 'notes';
const rowWeight = (n: PanelFlowNode) =>
  ROW_WEIGHT[channelFor(n.data?.kind)?.kind ?? n.data?.kind ?? ''] ?? 1;
const rowMinH = (n: PanelFlowNode) =>
  ROW_MIN_H[channelFor(n.data?.kind)?.kind ?? n.data?.kind ?? ''] ?? DEFAULT_MIN_H;

/**
 * Apply cross-column drags: a panel carrying `dockWith` (set in this preset)
 * leaves its template column for the column holding that card. Drawing and
 * code columns neither give nor take — they are single-panel columns.
 */
function moveDockedVisitors(
  columns: Column[],
  idsByColumn: string[][],
  nodeById: Map<string, PanelFlowNode>,
  preset: ConsolePreset,
): string[][] {
  const ids = idsByColumn.map((list) => [...list]);
  const fixed = (index: number) =>
    !!columns[index]!.drawing || columns[index]!.kinds.includes('collab-code');
  const columnOf = (id: string) => ids.findIndex((list) => list.includes(id));
  for (const [id, node] of nodeById) {
    const d = node.data as { dockWith?: string; dockPreset?: string } | undefined;
    if (!d?.dockWith || d.dockPreset !== preset) continue;
    const from = columnOf(id);
    const to = columnOf(d.dockWith);
    if (from < 0 || to < 0 || from === to || fixed(from) || fixed(to)) continue;
    ids[from] = ids[from]!.filter((entry) => entry !== id);
    ids[to]!.push(id);
  }
  return ids;
}

const spanOf = (
  col: DockColumn,
  nodeById: Map<string, PanelFlowNode>,
  preset: ConsolePreset,
): number | undefined => {
  for (const id of col.ids) {
    const d = nodeById.get(id)?.data as { dockSpan?: number; dockSpanPreset?: string } | undefined;
    if (d?.dockSpanPreset === preset && typeof d.dockSpan === 'number' && d.dockSpan > 0) {
      return d.dockSpan;
    }
  }
  return undefined;
};

/**
 * Gutter-dragged widths: once any column carries a span (px) for this preset,
 * every column weighs in px — a column without one (a channel switched on
 * later) takes the average span so it lands at a fair share, not a sliver.
 */
function withDockSpan(
  col: DockColumn,
  all: DockColumn[],
  nodeById: Map<string, PanelFlowNode>,
  preset: ConsolePreset,
): DockColumn {
  const spans = all.map((c) => spanOf(c, nodeById, preset));
  const known = spans.filter((v): v is number => v != null);
  if (known.length === 0) return col;
  const own = spanOf(col, nodeById, preset);
  const average = known.reduce((sum, v) => sum + v, 0) / known.length;
  return { ...col, weight: own ?? average };
}

export interface ConsoleLayoutOpts {
  /**
   * Prep focus lane — channels outside the lane are hidden at layout time
   * (never written to node data, so a lane can't leak into the live board).
   */
  prepFocus?: PrepFocus;
  /**
   * Study boards keep shared notes in the room document, but they open from a
   * floating button instead of taking a docked column.
   */
  floatNotes?: boolean;
}

export function layoutConsolePanels(
  nodes: PanelFlowNode[],
  rect: ConsoleRect,
  preset: ConsolePreset = 'auto',
  opts?: ConsoleLayoutOpts,
): PanelFlowNode[] {
  const isChannel = (n: PanelFlowNode) => !!channelFor(n.data?.kind);
  const focusKinds =
    preset === 'prep' && opts?.prepFocus && opts.prepFocus !== 'all'
      ? new Set(PREP_FOCUS_LANES[opts.prepFocus])
      : null;
  const inFocus = (n: PanelFlowNode) =>
    !focusKinds || focusKinds.has(channelFor(n.data?.kind)?.kind ?? '');
  const channels = nodes.filter(isChannel);
  const merged = (n: PanelFlowNode) => isMergedPrepKind(n.data?.kind);
  const plugged = channels.filter(
    (n) => !stateOf(n).unplugged && inFocus(n) && !notesFloat(n, opts?.floatNotes) && !merged(n),
  );
  if (rect.width < 80 || rect.height < 80) return nodes;
  // Nothing plugged: without a lane, keep the legacy no-op; with a lane the
  // hidden flags must still be recomputed, or muting a lane's last card (or
  // switching into an emptied lane) leaves the previous tiling on screen.
  // Floated notes still have to leave the grid when they are the only channel.
  if (plugged.length === 0 && !focusKinds) {
    if (!opts?.floatNotes) return nodes;
    return nodes.map((n) => (notesFloat(n, true) && !n.hidden ? { ...n, hidden: true } : n));
  }

  const innerW0 = rect.width - PAD * 2;
  const innerH = rect.height - PAD * 2;

  // Maximized: one panel fills the whole band, the rest are hidden. A collapsed
  // node can't meaningfully be the maximized one — fall back to the grid.
  const maxNode = plugged.find((n) => stateOf(n).maximized && !stateOf(n).collapsed);
  // Cells are keyed by node id so multi-instance kinds each get their own slot.
  const cell = new Map<string, { x: number; y: number; w: number; h: number }>();
  const hiddenIds = new Set<string>();

  if (maxNode) {
    cell.set(maxNode.id, { x: PAD, y: PAD, w: innerW0, h: innerH });
    for (const n of channels) if (n.id !== maxNode.id) hiddenIds.add(n.id);
  } else {
    for (const n of channels) {
      if (stateOf(n).unplugged || !inFocus(n) || notesFloat(n, opts?.floatNotes) || merged(n)) {
        hiddenIds.add(n.id);
      }
    }

    const present = (k: string) =>
      plugged.some((n) => n.data?.kind === k || channelFor(n.data?.kind)?.kind === k);
    let columns = columnsFor(preset, present, opts?.prepFocus);
    if (columns.length === 0) columns = [{ kinds: plugged.map((n) => n.data!.kind!), weight: 1 }];

    // Expand templates to node ids before fitting. Duplicate whiteboards get
    // individual drawing columns when the viewport has room for them.
    const byKind = new Map<string, PanelFlowNode[]>();
    const nodeById = new Map<string, PanelFlowNode>();
    for (const n of plugged) {
      const k = channelFor(n.data?.kind)?.kind ?? n.data!.kind!;
      byKind.set(k, [...(byKind.get(k) ?? []), n]);
      nodeById.set(n.id, n);
    }
    // Within a column, honor an explicit drag-reorder (`dockOrder`) but fall back
    // to the template order for any panel the host never dragged. A reorder is
    // scoped to the preset it was made in (`dockPreset`) so it can't leak into a
    // different preset's columns, and reordered panels sort as one group ahead of
    // untouched ones — the two never share a numeric space, so a freshly-added
    // channel appends in template order instead of interleaving. Template index
    // is the final tiebreaker, so untouched columns render exactly as before.
    const orderOf = (id: string): number | undefined => {
      const d = nodeById.get(id)?.data as
        | (ChannelState & { dockOrder?: number; dockPreset?: string })
        | undefined;
      return d?.dockPreset === preset ? d.dockOrder : undefined;
    };
    const templateIds = moveDockedVisitors(
      columns,
      columns.map((c) => c.kinds.flatMap((k) => (byKind.get(k) ?? []).map((n) => n.id))),
      nodeById,
      preset,
    );
    const columnsById = fitColumns(
      columns
        .flatMap((c, columnIndex): DockColumn[] => {
          const sorted = templateIds[columnIndex]!.map((id, i) => ({ id, i, o: orderOf(id) }))
            .sort(
              (a, b) =>
                Number(a.o == null) - Number(b.o == null) ||
                (a.o != null && b.o != null ? a.o - b.o : 0) ||
                a.i - b.i,
            )
            .map((e) => e.id);
          if (sorted.length === 0) return [];
          return c.drawing || c.kinds.includes('collab-code')
            ? sorted.map((id) => ({ weight: c.weight, ids: [id], drawing: Boolean(c.drawing) }))
            : [{ weight: c.weight, ids: sorted }];
        })
        .map((col, _index, all) => withDockSpan(col, all, nodeById, preset)),
      rect.width,
      (id) => channelFor(nodeById.get(id)?.data?.kind)?.kind ?? nodeById.get(id)?.data?.kind ?? '',
    );

    const totalWeight = columnsById.reduce((s, c) => s + c.weight, 0) || 1;
    const availableW = rect.width - PAD * 2 - GAP * (columnsById.length - 1);
    const minColumnsW = columnsById.reduce(
      (sum, column) =>
        sum +
        columnMinWidth(
          column,
          rect.width,
          (id) =>
            channelFor(nodeById.get(id)?.data?.kind)?.kind ?? nodeById.get(id)?.data?.kind ?? '',
        ),
      0,
    );
    const innerW = Math.max(availableW, minColumnsW);
    // A focused lane always shows its cards expanded — a header-only card in a
    // two-card lane would waste its column (collapse still applies in `all`).
    const collapsedIds = focusKinds
      ? new Set<string>()
      : new Set(plugged.filter((n) => stateOf(n).collapsed).map((n) => n.id));

    let x = PAD;
    for (const col of columnsById) {
      if (col.ids.length === 0) continue;
      const w = Math.max(160, (innerW * col.weight) / totalWeight);
      const expanded = col.ids
        .filter((id) => !collapsedIds.has(id))
        .map((id) => plugged.find((n) => n.id === id))
        .filter((n): n is PanelFlowNode => !!n);
      const nCollapsed = col.ids.length - expanded.length;
      const expandedWeight = expanded.reduce((sum, n) => sum + rowWeight(n), 0) || 1;
      const minTotal = expanded.reduce((sum, n) => sum + rowMinH(n), 0);
      const reserved = GAP * (col.ids.length - 1) + nCollapsed * COLLAPSED_H;
      const core = col.ids.some((id) => {
        const kind = channelFor(nodeById.get(id)?.data?.kind)?.kind;
        return kind === 'whiteboard' || kind === 'collab-code';
      });
      if (preset !== 'prep' && !core && col.ids.length > 1 && reserved + minTotal > innerH) {
        // A short viewport switches supporting panes into a local tab stack.
        // Each keeps useful height while drawing and code stay on screen.
        for (const id of col.ids) {
          cell.set(id, { x, y: PAD + STACK_TABS_H, w, h: innerH - STACK_TABS_H });
        }
        x += w + GAP;
        continue;
      }
      const columnH = Math.max(innerH, reserved + minTotal);
      const surplus = columnH - reserved - minTotal;
      const expandedHeightFor = (id: string) => {
        const n = expanded.find((candidate) => candidate.id === id);
        if (!n) return COLLAPSED_H;
        return rowMinH(n) + (surplus * rowWeight(n)) / expandedWeight;
      };
      let y = PAD;
      for (const id of col.ids) {
        const h = collapsedIds.has(id) ? COLLAPSED_H : expandedHeightFor(id);
        cell.set(id, { x, y, w, h });
        y += h + GAP;
      }
      x += w + GAP;
    }
  }

  return nodes.map((n) => {
    if (!isChannel(n)) return n;
    const hide = hiddenIds.has(n.id);
    const c = cell.get(n.id);
    if (!c) return n.hidden === hide ? n : { ...n, hidden: hide };
    return {
      ...n,
      hidden: hide,
      position: { x: c.x, y: c.y },
      width: Math.round(c.w),
      height: Math.round(c.h),
      // A focused lane's cards render expanded (bodies too, not just their
      // cells) — collapse is an `all`-grid affordance.
      data: { ...n.data, snapFill: true, ...(focusKinds && !hide ? { collapsed: false } : {}) },
    };
  });
}
