import { useCallback, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { Btn, Field } from '@linearbits/shared/ui/formControls';
import { nodeText } from '@linearbits/design/ui/typography';
import {
  createEuclideanPadGrid,
  createPadGrid,
  EUCLIDEAN_PRESETS,
  padGridToArray,
  toggleCell,
  type ColumnModifier,
  type PadGridState,
} from './padGrid';

const MODIFIERS: readonly { readonly id: ColumnModifier; readonly label: string }[] = [
  { id: 'none', label: '—' },
  { id: 'repeat', label: '!2' },
  { id: 'euclid', label: 'E' },
];

export function PadGridBuilder({
  onApply,
  playheadCol,
}: {
  readonly onApply: (values: number[]) => void;
  readonly playheadCol?: number;
}): ReactNode {
  const [grid, setGrid] = useState<PadGridState>(() => createPadGrid(4, 8));

  const onCell = (row: number, col: number, shift: boolean) => {
    setGrid((g) => toggleCell(g, row, col, shift));
  };

  const setColMod = (col: number, mod: ColumnModifier) => {
    if (col < 0) return;
    setGrid((g) => ({ ...g, columnModifiers: { ...g.columnModifiers, [col]: mod } }));
  };

  const apply = useCallback(() => {
    onApply(padGridToArray(grid));
  }, [grid, onApply]);

  return (
    <div className="input-builder input-builder--pad-grid nodrag flex flex-col gap-2">
      <Field label="Pad grid — click cells; Shift+click to multi-select">
        <div className="input-builder-grid-shell overflow-x-auto">
          <div className="input-builder-pad-grid inline-flex flex-col gap-0.5">
            {grid.cells.map((row, ri) => (
              <div key={ri} className="input-builder-pad-row flex gap-0.5">
                {row.map((on, ci) => {
                  const key = `${ri},${ci}`;
                  const grouped = grid.selected.has(key);
                  const playhead = playheadCol === ci;
                  return (
                    <button
                      tabIndex={0}
                      key={ci}
                      type="button"
                      onClick={(e) => onCell(ri, ci, e.shiftKey)}
                      aria-label={`${on ? 'Disable' : 'Enable'} row ${ri + 1}, column ${ci + 1}`}
                      aria-pressed={on}
                      className={cn(
                        'h-6 w-6 rounded-sm border transition-colors',
                        'input-builder-pad-cell',
                        nodeText['2xs'],
                        on
                          ? 'input-builder-pad-cell--active border-accent bg-accent/30 text-ink'
                          : 'input-builder-pad-cell--idle border-edge bg-panel2 text-ink3',
                        grouped && 'input-builder-pad-cell--grouped ring-1 ring-accent',
                        playhead && 'input-builder-pad-cell--playhead ring-2 ring-good',
                      )}
                    >
                      {on ? ri + 1 : ''}
                    </button>
                  );
                })}
              </div>
            ))}
            <div className="input-builder-mod-row mt-1 flex gap-0.5">
              {Array.from({ length: grid.cols }, (_, ci) => (
                <select
                  key={ci}
                  value={grid.columnModifiers[ci] ?? 'none'}
                  onChange={(e) => setColMod(ci, e.target.value as ColumnModifier)}
                  className={cn(
                    'input-builder-mod-select h-5 w-6 rounded border border-edge bg-panel2',
                    nodeText['2xs'],
                  )}
                  title={`Column ${ci + 1} modifier`}
                >
                  {MODIFIERS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              ))}
            </div>
          </div>
        </div>
      </Field>
      <div className="input-builder-preset-row flex flex-wrap gap-1">
        {EUCLIDEAN_PRESETS.map((p) => (
          <button
            tabIndex={0}
            key={p.label}
            type="button"
            className={cn(
              'rounded border border-edge px-1.5 py-0.5 text-ink2 hover:bg-panel2',
              'input-builder-preset',
              nodeText.xs,
            )}
            onClick={() => setGrid((g) => createEuclideanPadGrid(g.rows, p.steps, p.pulses))}
          >
            Euclid {p.label}
          </button>
        ))}
      </div>
      <Btn variant="good" size="sm" onClick={apply}>
        Apply pad → input
      </Btn>
    </div>
  );
}
