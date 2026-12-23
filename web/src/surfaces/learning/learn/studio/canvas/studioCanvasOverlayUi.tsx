/**
 * Floating overlay chrome for StudioProblemCanvas — cell drop targets, align
 * toolbar, and the hidden-panel restore tray.
 */
import { useViewport } from '@xyflow/react';
import { Tooltip } from '@linearbits/design/components';
import {
  AlignCenterHorizontalIcon,
  AlignCenterVerticalIcon,
  AlignEndHorizontalIcon,
  AlignEndVerticalIcon,
  AlignStartHorizontalIcon,
  AlignStartVerticalIcon,
  PlusIcon,
  StretchHorizontalIcon,
  StretchVerticalIcon,
} from 'lucide-react';
import type { AlignKind } from '@/surfaces/collaboration/canvas';
import { cn } from '@/lib/utils/cn';
import type { StudioCell } from './studioCells';

interface StudioCellDrag {
  draggedId: string;
  startCellId: string | null;
  cells: StudioCell[];
  hoverId: string | null;
  hoverOccupied: boolean;
}

/**
 * Drop targets while a mosaic panel drags: every home cell gets a dashed
 * outline; the hovered sibling cell fills in and offers a swap.
 */
export function StudioCellLayer({ drag }: { drag: StudioCellDrag | null }) {
  // Only a live drag subscribes to the viewport; otherwise every pan/zoom frame re-rendered this.
  return drag ? <StudioCellTargets drag={drag} /> : null;
}

function StudioCellTargets({ drag }: { drag: StudioCellDrag }) {
  const { x: tx, y: ty, zoom } = useViewport();
  return (
    <div className="studio-cell-layer pointer-events-none absolute inset-0 z-[5] overflow-hidden">
      {drag.cells.map(({ id, rect }) => {
        const hover = id === drag.hoverId;
        const home = id === drag.startCellId;
        return (
          <div
            key={id}
            className={cn(
              'studio-cell-layer__cell',
              hover && 'studio-cell-layer__cell--hover',
              home && 'studio-cell-layer__cell--home',
            )}
            style={{
              left: rect.x * zoom + tx,
              top: rect.y * zoom + ty,
              width: rect.w * zoom,
              height: rect.h * zoom,
            }}
          >
            {hover ? (
              <span className="studio-cell-layer__tag">
                {drag.hoverOccupied ? 'Swap' : 'Move here'}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

const ALIGN_BUTTONS: { kind: AlignKind; label: string; icon: typeof AlignStartVerticalIcon }[] = [
  { kind: 'left', label: 'Align left edges', icon: AlignStartVerticalIcon },
  { kind: 'hcenter', label: 'Align horizontal centers', icon: AlignCenterVerticalIcon },
  { kind: 'right', label: 'Align right edges', icon: AlignEndVerticalIcon },
  { kind: 'top', label: 'Align top edges', icon: AlignStartHorizontalIcon },
  { kind: 'vmiddle', label: 'Align vertical middles', icon: AlignCenterHorizontalIcon },
  { kind: 'bottom', label: 'Align bottom edges', icon: AlignEndHorizontalIcon },
];

/** Floating align/distribute tools for a multi-selection in arrange mode. */
export function StudioAlignBar({
  onAlign,
  onDistribute,
  canDistribute,
}: {
  onAlign: (kind: AlignKind) => void;
  onDistribute: (axis: 'h' | 'v') => void;
  canDistribute: boolean;
}) {
  return (
    <div className="studio-align-bar nodrag nowheel" role="toolbar" aria-label="Align panels">
      {ALIGN_BUTTONS.map(({ kind, label, icon: Icon }) => (
        <Tooltip key={kind} label={label}>
          <button
            tabIndex={0}
            type="button"
            aria-label={label}
            className="studio-align-bar__btn"
            onClick={() => onAlign(kind)}
          >
            <Icon aria-hidden />
          </button>
        </Tooltip>
      ))}
      <span aria-hidden className="studio-align-bar__divider" />
      <Tooltip label="Distribute horizontally (3+ panels)">
        <button
          tabIndex={!canDistribute ? -1 : 0}
          type="button"
          aria-label="Distribute horizontally (3+ panels)"
          className="studio-align-bar__btn"
          disabled={!canDistribute}
          onClick={() => onDistribute('h')}
        >
          <StretchHorizontalIcon aria-hidden />
        </button>
      </Tooltip>
      <Tooltip label="Distribute vertically (3+ panels)">
        <button
          tabIndex={!canDistribute ? -1 : 0}
          type="button"
          aria-label="Distribute vertically (3+ panels)"
          className="studio-align-bar__btn"
          disabled={!canDistribute}
          onClick={() => onDistribute('v')}
        >
          <StretchVerticalIcon aria-hidden />
        </button>
      </Tooltip>
    </div>
  );
}

/** Hidden panels wait here — one tap brings a panel back into the mosaic. */
export function StudioRestoreTray({
  ids,
  titleFor,
  onRestore,
  onRestoreAll,
}: {
  ids: string[];
  titleFor: (id: string) => string;
  onRestore: (id: string) => void;
  onRestoreAll: () => void;
}) {
  return (
    <div className="studio-restore-tray nodrag nowheel" role="group" aria-label="Hidden panels">
      {ids.map((id) => (
        <button
          tabIndex={0}
          key={id}
          type="button"
          className="studio-restore-tray__chip"
          aria-label={`Bring back ${titleFor(id)}`}
          onClick={() => onRestore(id)}
        >
          <PlusIcon aria-hidden />
          <span>{titleFor(id)}</span>
        </button>
      ))}
      {ids.length > 1 ? (
        <button
          tabIndex={0}
          type="button"
          className="studio-restore-tray__chip studio-restore-tray__chip--all"
          onClick={onRestoreAll}
        >
          Restore all
        </button>
      ) : null}
    </div>
  );
}
