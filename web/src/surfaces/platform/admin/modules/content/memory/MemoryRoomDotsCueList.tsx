import { CrosshairIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import type { MemoryRoomSceneFact } from '@/surfaces/learning/learn/memory-room/decoder/types';
import { formatPoint, type PlacementDraft, type Point } from './memoryRoomDotsHelpers';

export function MemoryRoomDotsSelectedBar({
  selectedFactId,
  selectedPoint,
  selectedPlaced,
  canPlace,
  onPlaceDerived,
  onClearPoint,
}: {
  selectedFactId: string | null;
  selectedPoint: Point | null;
  selectedPlaced: boolean;
  canPlace: boolean;
  onPlaceDerived: () => void;
  onClearPoint: () => void;
}) {
  return (
    <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2">
      {selectedFactId && selectedPoint ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-ink2">
            {selectedFactId} · {formatPoint(selectedPoint)} ·{' '}
            <span className={selectedPlaced ? 'text-good' : 'text-warn'}>
              {selectedPlaced ? 'authored' : 'derived'}
            </span>
          </span>
          <button
            tabIndex={!canPlace ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={!canPlace}
            onClick={onPlaceDerived}
          >
            <CrosshairIcon className="h-3.5 w-3.5" /> Place at derived spot
          </button>
          <button
            tabIndex={!canPlace || !selectedPlaced ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={!canPlace || !selectedPlaced}
            onClick={onClearPoint}
          >
            Remove dot
          </button>
        </div>
      ) : (
        <p className="text-[11px] text-ink3">
          Select a cue on the right, then click the plate where it actually is.
        </p>
      )}
      <p className="mt-1 text-[10px] leading-snug text-ink3">
        Arrow keys nudge the selected cue by 1%, or 0.1% with Shift. A cue with no dot yet is placed
        at its derived spot first, so no step here needs a mouse. Drag a dot to move it.
      </p>
    </div>
  );
}

export function MemoryRoomDotsCueList({
  roomLabel,
  facts,
  placements,
  selectedFactId,
  onSelect,
}: {
  roomLabel: string;
  facts: readonly MemoryRoomSceneFact[];
  placements: PlacementDraft;
  selectedFactId: string | null;
  onSelect: (factId: string) => void;
}) {
  return (
    <div className="min-w-0">
      <div
        className="max-h-[24rem] space-y-1 overflow-y-auto pr-1"
        role="group"
        aria-label={`Cues in ${roomLabel}`}
      >
        {facts.map((fact, index) => {
          const point = placements[fact.id];
          const selected = selectedFactId === fact.id;
          const status = point ? `placed at ${formatPoint(point)}` : 'derived';
          return (
            <button
              tabIndex={0}
              key={fact.id}
              type="button"
              aria-pressed={selected}
              aria-label={`${fact.label} — ${status}`}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left',
                selected
                  ? 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                  : 'border-edge bg-panel',
              )}
              onClick={() => onSelect(fact.id)}
            >
              <span
                className={cn(
                  'grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold',
                  point
                    ? 'border-accent bg-accent text-accent-contrast'
                    : 'border-dashed border-ink3 text-ink3',
                )}
              >
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] font-semibold text-ink">
                  {fact.label}
                </span>
                <span className="block truncate font-mono text-[10px] text-ink3">{fact.id}</span>
              </span>
              <span
                className={cn(
                  'shrink-0 text-[10px] font-semibold',
                  point ? 'text-good' : 'text-warn',
                )}
              >
                {point ? formatPoint(point) : 'derived'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
