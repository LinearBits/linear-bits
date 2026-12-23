import type { PointerEvent, ReactNode } from 'react';
import {
  ArrowDownFromLineIcon,
  ArrowRightFromLineIcon,
  CopyIcon,
  GroupIcon,
  ShrinkIcon,
  Trash2Icon,
} from 'lucide-react';
import { formatKeys } from './IdeaBoardInfoPopover';
import type { Rect } from './ideaBoardGeometry';

export type SelectionHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
const HANDLES: readonly SelectionHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

/**
 * A multi-selection on the board: the frame around it (with resize handles
 * for editors) and the floating bar of what to do with it. World coordinates;
 * the surface renders it inside the panned world layer.
 */
export function IdeaBoardSelectionBox({
  bounds,
  cardCount,
  sectionCount,
  canEdit,
  resizable = true,
  moving,
  onResize,
  onGroup,
  onLayout,
  onSpread,
  onDuplicate,
  onDelete,
  arrangeMenu,
}: {
  bounds: Rect;
  cardCount: number;
  sectionCount: number;
  canEdit: boolean;
  /**
   * Resize handles on offer. Dense views draw cards at a display size, so a
   * group resizes only at full size (as a single card does).
   */
  resizable?: boolean | undefined;
  /** While the group is being dragged: frame only, no handles or bar. */
  moving: boolean;
  onResize: (event: PointerEvent<HTMLDivElement>, handle: SelectionHandle) => void;
  onGroup: () => void;
  onLayout: (direction: 'LR' | 'TB') => void;
  onSpread: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  /** The align/distribute menu, built by the surface. */
  arrangeMenu: ReactNode;
}) {
  return (
    <>
      <div
        className="idea-board__selection-box"
        aria-hidden
        style={{
          transform: `translate(${bounds.x - 10}px, ${bounds.y - 10}px)`,
          width: bounds.width + 20,
          height: bounds.height + 20,
        }}
      >
        {canEdit && resizable && !moving
          ? HANDLES.map((handle) => (
              <div
                key={handle}
                className={`idea-board__selection-handle idea-board__selection-handle--${handle}`}
                onPointerDown={(event) => onResize(event, handle)}
              />
            ))
          : null}
      </div>
      {moving ? null : (
        <div
          className="idea-board__selection-bar nodrag"
          role="toolbar"
          aria-label="Selection tools"
          // Placed by left/top, not a transform: the bar's own counter-zoom
          // scale (CSS) must not scale its position.
          style={{ left: bounds.x + bounds.width / 2, top: bounds.y - 14 }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          <strong>
            {cardCount} {cardCount === 1 ? 'card' : 'cards'}
            {sectionCount
              ? ` · ${sectionCount} ${sectionCount === 1 ? 'section' : 'sections'}`
              : ''}
          </strong>
          {canEdit ? (
            <>
              <span className="idea-link-toolbar__divider" aria-hidden />
              <button
                tabIndex={!cardCount || !!sectionCount ? -1 : 0}
                type="button"
                title={`Group into a section (${formatKeys('⌘G')})`}
                disabled={!cardCount || !!sectionCount}
                onClick={onGroup}
              >
                <GroupIcon size={13} /> Group
              </button>
              <button
                tabIndex={0}
                type="button"
                title="Auto-layout left to right"
                aria-label="Auto-layout selection left to right"
                disabled={cardCount < 2 || !!sectionCount}
                onClick={() => onLayout('LR')}
              >
                <ArrowRightFromLineIcon size={13} />
              </button>
              <button
                tabIndex={0}
                type="button"
                title="Auto-layout top to bottom"
                aria-label="Auto-layout selection top to bottom"
                disabled={cardCount < 2 || !!sectionCount}
                onClick={() => onLayout('TB')}
              >
                <ArrowDownFromLineIcon size={13} />
              </button>
              <button
                tabIndex={0}
                type="button"
                title="Spread overlapping cards"
                aria-label="Spread overlapping cards"
                disabled={cardCount < 2 || !!sectionCount}
                onClick={onSpread}
              >
                <ShrinkIcon size={13} />
              </button>
              {arrangeMenu}
              <button
                tabIndex={0}
                type="button"
                title={`Duplicate (${formatKeys('⌘D')})`}
                aria-label="Duplicate selection"
                onClick={onDuplicate}
              >
                <CopyIcon size={13} />
              </button>
              <button
                tabIndex={0}
                type="button"
                className="idea-link-toolbar__danger"
                title={`Delete (undo with ${formatKeys('⌘Z')})`}
                aria-label="Delete selection"
                onClick={onDelete}
              >
                <Trash2Icon size={13} />
              </button>
            </>
          ) : null}
        </div>
      )}
    </>
  );
}
