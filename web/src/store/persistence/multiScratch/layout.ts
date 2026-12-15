import {
  isScratchViewId,
  SCRATCH_VIEW_KEYS,
  scratchViewId,
} from '@/store/persistence/scratchViews';
import { DEFAULT_NOTE_ID, defaultWidthsForCount } from './defaults';
import { emit, isKnownTab, multiScratchRuntime, persistState } from './state';
import type { ScratchItem } from './types';

export function setActiveScratchId(id: string): void {
  const { state } = multiScratchRuntime;
  if (state.activeId === id || !isKnownTab(id)) return;
  const nextCols = [...state.columns];
  const shownAt = nextCols.indexOf(id, 1);
  // Already in a later pane: the two panes trade places, so the tab is never
  // open twice and the learner's other panes stay where they were.
  if (shownAt > 0) nextCols[shownAt] = nextCols[0]!;
  nextCols[0] = id;
  multiScratchRuntime.state = {
    ...state,
    activeId: id,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columns: nextCols,
  };
  persistState();
  emit();
}

export function getSplitScratchId(): string | null {
  return multiScratchRuntime.state.splitId;
}

export function getSplitScratch(): ScratchItem | undefined {
  const { splitId, scratches } = multiScratchRuntime.state;
  if (!splitId) return undefined;
  return scratches.find((s) => s.id === splitId);
}

export function setSplitScratchId(id: string | null): void {
  const { state } = multiScratchRuntime;
  if (id === state.splitId) return;
  if (id !== null && (!isKnownTab(id) || id === state.activeId)) return;
  const nextCols =
    id === null ? [state.columns[0] || state.activeId] : [state.columns[0] || state.activeId, id];
  multiScratchRuntime.state = {
    ...state,
    splitId: id,
    columns: nextCols,
    columnWidths: defaultWidthsForCount(nextCols.length),
  };
  persistState();
  emit();
}

export function getColumnCount(): 1 | 2 | 3 {
  return Math.min(Math.max(multiScratchRuntime.state.columns.length, 1), 3) as 1 | 2 | 3;
}

export function getColumnScratchIds(): readonly string[] {
  return multiScratchRuntime.state.columns;
}

let cachedColsKey = '';
let cachedScratchesRef = multiScratchRuntime.state.scratches;
let cachedColumnScratches: ScratchItem[] = [];

export function getColumnScratches(): readonly ScratchItem[] {
  const { state } = multiScratchRuntime;
  const key = state.columns.join('|');
  if (key === cachedColsKey && state.scratches === cachedScratchesRef) {
    return cachedColumnScratches;
  }
  cachedColsKey = key;
  cachedScratchesRef = state.scratches;
  cachedColumnScratches = state.columns
    .map((id) => state.scratches.find((s) => s.id === id))
    .filter((s): s is ScratchItem => Boolean(s));
  return cachedColumnScratches;
}

export function getColumnWidths(): readonly number[] {
  return multiScratchRuntime.state.columnWidths;
}

export function getStudioFocus(): boolean {
  return multiScratchRuntime.state.studioFocus;
}

export function setStudioFocus(focus: boolean): void {
  if (multiScratchRuntime.state.studioFocus === focus) return;
  multiScratchRuntime.state = { ...multiScratchRuntime.state, studioFocus: focus };
  persistState();
  emit();
}

export function toggleStudioFocus(): void {
  setStudioFocus(!multiScratchRuntime.state.studioFocus);
}

export function setColumnCount(count: 1 | 2 | 3): void {
  const { state } = multiScratchRuntime;
  if (state.columns.length === count) return;
  let nextCols = [...state.columns];
  if (count < nextCols.length) {
    nextCols = nextCols.slice(0, count);
  } else {
    const used = new Set(nextCols);
    const candidates = [
      ...state.scratches.filter((s) => !s.archived).map((s) => s.id),
      ...SCRATCH_VIEW_KEYS.map(scratchViewId),
    ];
    for (const id of candidates) {
      if (nextCols.length >= count) break;
      if (!used.has(id)) {
        nextCols.push(id);
        used.add(id);
      }
    }
    while (nextCols.length < count) {
      nextCols.push(nextCols[0]!);
    }
  }
  multiScratchRuntime.state = {
    ...state,
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columnWidths: defaultWidthsForCount(nextCols.length),
  };
  persistState();
  emit();
}

export function setColumnScratch(columnIndex: number, id: string): void {
  if (!isKnownTab(id) || columnIndex < 0 || columnIndex > 2) return;
  const { state } = multiScratchRuntime;
  const nextCols = [...state.columns];
  while (nextCols.length <= columnIndex) nextCols.push(id);
  nextCols[columnIndex] = id;
  multiScratchRuntime.state = {
    ...state,
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columnWidths:
      nextCols.length === state.columns.length
        ? state.columnWidths
        : defaultWidthsForCount(nextCols.length),
  };
  persistState();
  emit();
}

/**
 * Shows a tab (a scratch or a library view) in one pane and returns the pane it
 * ended up in. A tab already open in another pane trades places with what this
 * pane showed, so no tab is open twice; an index one past the last pane adds a
 * pane (up to three) unless the tab is already open, which keeps its pane.
 */
export function openInPane(columnIndex: number, id: string): number {
  if (!isKnownTab(id)) return -1;
  const { state } = multiScratchRuntime;
  const cols = [...state.columns];
  const index = Math.max(0, Math.min(columnIndex, cols.length, 2));
  const shownAt = cols.indexOf(id);
  if (shownAt === index) return index;
  if (index === cols.length) {
    if (shownAt !== -1) return shownAt;
    cols.push(id);
  } else if (shownAt !== -1) {
    cols[shownAt] = cols[index]!;
    cols[index] = id;
  } else {
    cols[index] = id;
  }
  const resized = cols.length !== state.columns.length;
  multiScratchRuntime.state = {
    ...state,
    columns: cols,
    activeId: cols[0]!,
    splitId: cols.length > 1 ? cols[1]! : null,
    columnWidths: resized ? defaultWidthsForCount(cols.length) : state.columnWidths,
  };
  persistState();
  emit();
  return index;
}

export function closeColumn(columnIndex: number): void {
  const { state } = multiScratchRuntime;
  if (state.columns.length <= 1 || columnIndex < 0 || columnIndex >= state.columns.length) return;
  const nextCols = state.columns.filter((_, idx) => idx !== columnIndex);
  multiScratchRuntime.state = {
    ...state,
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columnWidths: defaultWidthsForCount(nextCols.length),
  };
  persistState();
  emit();
}

export function setColumnWidths(widths: readonly number[]): void {
  const { state } = multiScratchRuntime;
  if (widths.length !== state.columns.length) return;
  if (!widths.every((w) => Number.isFinite(w) && w >= 10 && w <= 85)) return;
  multiScratchRuntime.state = { ...state, columnWidths: [...widths] };
  persistState(false);
  emit();
}

export function resetColumnWidths(): void {
  const { state } = multiScratchRuntime;
  multiScratchRuntime.state = {
    ...state,
    columnWidths: defaultWidthsForCount(state.columns.length),
  };
  persistState();
  emit();
}

export function swapColumns(indexA: number, indexB: number): void {
  const { state } = multiScratchRuntime;
  if (
    indexA < 0 ||
    indexA >= state.columns.length ||
    indexB < 0 ||
    indexB >= state.columns.length ||
    indexA === indexB
  ) {
    return;
  }
  const nextCols = [...state.columns];
  const temp = nextCols[indexA]!;
  nextCols[indexA] = nextCols[indexB]!;
  nextCols[indexB] = temp;
  multiScratchRuntime.state = {
    ...state,
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
  };
  persistState();
  emit();
}

export function moveScratch(id: string, direction: 'left' | 'right'): boolean {
  const { state } = multiScratchRuntime;
  const index = state.scratches.findIndex((s) => s.id === id);
  if (index === -1) return false;
  const targetIndex = direction === 'left' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= state.scratches.length) return false;
  const next = [...state.scratches];
  const item = next[index]!;
  next.splice(index, 1);
  next.splice(targetIndex, 0, item);
  multiScratchRuntime.state = { ...state, scratches: next };
  persistState();
  emit();
  return true;
}

export function reorderScratch(id: string, targetIndex: number): boolean {
  const { state } = multiScratchRuntime;
  const index = state.scratches.findIndex((s) => s.id === id);
  if (index === -1 || targetIndex < 0 || targetIndex >= state.scratches.length) return false;
  if (targetIndex === index) return true;
  const next = [...state.scratches];
  const item = next[index]!;
  next.splice(index, 1);
  next.splice(targetIndex, 0, item);
  multiScratchRuntime.state = { ...state, scratches: next };
  persistState();
  emit();
  return true;
}

export function closeOtherScratches(keepId: string): number {
  const { state } = multiScratchRuntime;
  const keep = state.scratches.find((s) => s.id === keepId);
  if (!keep) return 0;
  const nextScratches = state.scratches.filter(
    (s) => s.id === keepId || s.id === DEFAULT_NOTE_ID || s.pinned || s.archived,
  );
  const closedCount = state.scratches.length - nextScratches.length;
  if (closedCount <= 0) return 0;
  const validIds = new Set(nextScratches.map((s) => s.id));
  for (const id of multiScratchRuntime.visitNotes.keys()) {
    if (!validIds.has(id)) multiScratchRuntime.visitNotes.delete(id);
  }
  let nextCols = state.columns.filter((cId) => validIds.has(cId) || isScratchViewId(cId));
  if (!nextCols.includes(keepId)) {
    nextCols = [keepId, ...nextCols.filter((cId) => cId !== keepId)].slice(0, 3);
  }
  if (nextCols.length === 0) nextCols = [keepId];
  multiScratchRuntime.state = {
    ...state,
    scratches: nextScratches,
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columnWidths: defaultWidthsForCount(nextCols.length),
  };
  persistState();
  emit();
  return closedCount;
}

export function closeScratchesToRight(id: string): number {
  const { state } = multiScratchRuntime;
  const targetIndex = state.scratches.findIndex((s) => s.id === id);
  if (targetIndex === -1 || targetIndex === state.scratches.length - 1) return 0;
  const nextScratches = state.scratches.filter(
    (s, idx) => idx <= targetIndex || s.id === DEFAULT_NOTE_ID || s.pinned || s.archived,
  );
  const closedCount = state.scratches.length - nextScratches.length;
  if (closedCount <= 0) return 0;
  const validIds = new Set(nextScratches.map((s) => s.id));
  for (const visitId of multiScratchRuntime.visitNotes.keys()) {
    if (!validIds.has(visitId)) multiScratchRuntime.visitNotes.delete(visitId);
  }
  let nextCols = state.columns.filter((cId) => validIds.has(cId) || isScratchViewId(cId));
  if (nextCols.length === 0) nextCols = [id];
  multiScratchRuntime.state = {
    ...state,
    scratches: nextScratches,
    columns: nextCols,
    activeId: nextCols[0]!,
    splitId: nextCols.length > 1 ? nextCols[1]! : null,
    columnWidths: defaultWidthsForCount(nextCols.length),
  };
  persistState();
  emit();
  return closedCount;
}
