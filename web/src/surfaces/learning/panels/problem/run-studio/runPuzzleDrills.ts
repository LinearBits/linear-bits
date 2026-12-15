/**
 * The assemble drills the Run stage offers. Ids match `AssembleMode` so the Run
 * host can drive the shared `AssembleModeProvider` without a translation table.
 */
export type RunPuzzleDrill = 'blocks' | 'blanks' | 'parsons';

export const PUZZLE_DRILLS: readonly {
  id: RunPuzzleDrill;
  label: string;
  hint: string;
}[] = [
  {
    id: 'blocks',
    label: 'Blocks · Rush',
    hint: 'Drag blocks into source order, then beat the clock',
  },
  { id: 'blanks', label: 'Fill blanks', hint: 'Drop each block into the empty slot it belongs in' },
  { id: 'parsons', label: 'Structure', hint: 'Rebuild the whole solution from a shuffled tray' },
];

export const DEFAULT_PUZZLE_DRILL: RunPuzzleDrill = 'blocks';

export function isRunPuzzleDrill(value: unknown): value is RunPuzzleDrill {
  return value === 'blocks' || value === 'blanks' || value === 'parsons';
}
