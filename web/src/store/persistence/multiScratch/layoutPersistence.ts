import { removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import type { MultiScratchState } from './types';

function sameLayoutArray<T>(a: readonly T[] | null, b: readonly T[]): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export interface PersistedMultiScratchLayout {
  scope: string;
  activeId: string;
  splitId: string | null;
  columns: readonly string[];
  columnWidths: readonly number[];
  studioFocus: boolean;
}

export function snapshotMultiScratchLayout(
  scope: string,
  state: MultiScratchState,
): PersistedMultiScratchLayout {
  return {
    scope,
    activeId: state.activeId,
    splitId: state.splitId,
    columns: state.columns,
    columnWidths: state.columnWidths,
    studioFocus: state.studioFocus,
  };
}

/** Write only the layout keys whose value changed since `prev`. Returns the updated snapshot. */
export function persistMultiScratchLayout(
  scope: string,
  state: MultiScratchState,
  prev: PersistedMultiScratchLayout | null,
  keyFor: (part: string) => string,
): PersistedMultiScratchLayout {
  const baseline = prev?.scope === scope ? prev : null;
  if (!baseline || baseline.activeId !== state.activeId) {
    writeStorageText(keyFor('active'), state.activeId);
  }
  if (!baseline || baseline.splitId !== state.splitId) {
    if (state.splitId) writeStorageText(keyFor('split'), state.splitId);
    else removeStorageValue(keyFor('split'));
  }
  if (
    !baseline ||
    (baseline.columns !== state.columns && !sameLayoutArray(baseline.columns, state.columns))
  ) {
    writeStorageText(keyFor('columns'), JSON.stringify(state.columns));
  }
  if (
    !baseline ||
    (baseline.columnWidths !== state.columnWidths &&
      !sameLayoutArray(baseline.columnWidths, state.columnWidths))
  ) {
    writeStorageText(keyFor('column-widths'), JSON.stringify(state.columnWidths));
  }
  if (!baseline || baseline.studioFocus !== state.studioFocus) {
    writeStorageText(keyFor('studio-focus'), state.studioFocus ? 'true' : 'false');
  }
  return snapshotMultiScratchLayout(scope, state);
}
