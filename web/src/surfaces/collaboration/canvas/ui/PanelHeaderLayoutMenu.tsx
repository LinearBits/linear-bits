import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGridIcon } from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useBoard, useBoardStore } from '@/surfaces/collaboration/board';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  assignNodeToSlot,
  LAYOUT_SLOT_COUNT,
  slotIconRect,
} from '@/surfaces/collaboration/canvas/layout/layoutSlots';
import {
  setLayoutDropTarget,
  useLayoutDropTarget,
} from '@/surfaces/collaboration/canvas/layout/layoutDropState';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import {
  PanelHeaderAction,
  RADIUS_SHELL,
  nodeIconGlyph,
  nodeText,
} from '@/components/shared/nodeui';

const CELL =
  'layout-slot-menu__cell grid h-8 w-8 place-items-center rounded-md border border-transparent text-ink3 transition-colors hover:border-edge hover:bg-panel2 hover:text-ink';

function SlotIcon({ slotIndex, filled }: { slotIndex: number; filled: boolean }) {
  const { x, y, w, h } = slotIconRect(slotIndex);
  return (
    <svg viewBox="0 0 12 12" className="h-4 w-4" aria-hidden>
      <rect
        x="0.5"
        y="0.5"
        width="11"
        height="11"
        rx="0.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.75"
        opacity="0.35"
      />
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx="0.25"
        fill="currentColor"
        opacity={filled ? 1 : 0.25}
      />
    </svg>
  );
}

/** Compact 3×3 layout menu — opens host frame and mirrors body drop targets. */
export function PanelHeaderLayoutMenu({
  hostId,
  slots,
}: {
  hostId: string;
  slots?: (string | null)[];
}) {
  const runtime = useAppRuntime();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const { getNode, setNodes } = useBoard();
  const dropTarget = useLayoutDropTarget();

  const close = useCallback(() => {
    setOpen(false);
    setLayoutDropTarget(runtime, null);
  }, [runtime]);

  // Shared outside-pointerdown + Escape handling and viewport-aware placement.
  const {
    panelRef: popoverRef,
    pos,
    panelStyle,
  } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'right',
    anchorRef,
    gap: 6,
  });
  useFocusTrap(open && pos !== null, popoverRef, { onEscape: close });

  const activateHost = useCallback(() => {
    setNodes(
      (nds) =>
        nds.map((n) =>
          n.id === hostId ? { ...n, data: { ...n.data, layoutHost: true } } : n,
        ) as PanelFlowNode[],
    );
  }, [hostId, setNodes]);

  const toggle = () => {
    const next = !open;
    if (next) activateHost();
    else setLayoutDropTarget(runtime, null);
    setOpen(next);
  };

  const occupied = slots ?? Array(LAYOUT_SLOT_COUNT).fill(null);
  const hasSlots = occupied.some(Boolean);
  const selectedPeerId = useBoardStore((s) => {
    for (const n of s.nodes) if (n.selected && n.id !== hostId) return n.id;
    return undefined;
  });

  const pickSlot = (slotIndex: number) => {
    const childId = occupied[slotIndex];
    if (childId) {
      setNodes(
        (nds) =>
          nds.map((n) =>
            !!n.selected === (n.id === childId) ? n : { ...n, selected: n.id === childId },
          ) as PanelFlowNode[],
      );
      close();
      return;
    }
    if (!selectedPeerId) return;
    setNodes((nds) => assignNodeToSlot(nds as PanelFlowNode[], hostId, slotIndex, selectedPeerId));
    close();
  };

  const popover =
    open && pos ? (
      <div
        ref={popoverRef}
        role="dialog"
        aria-label="Layout slots"
        className={cn(
          'layout-slot-menu fixed z-[200] w-[7.75rem] border border-edge bg-panel p-2 shadow-[var(--shadow-xl)] backdrop-blur-sm',
          RADIUS_SHELL,
        )}
        style={panelStyle}
        data-layout-host={hostId}
      >
        <p
          className={cn(
            'layout-slot-menu__hint mb-1.5 text-center leading-tight text-ink3',
            nodeText.xs,
          )}
        >
          {selectedPeerId ? 'Click slot' : 'Select panel'}
        </p>
        <div className="layout-slot-menu__grid grid grid-cols-3 gap-1">
          {Array.from({ length: LAYOUT_SLOT_COUNT }, (_, slotIndex) => {
            const childId = occupied[slotIndex];
            const child = childId ? getNode(childId) : null;
            const title = (child?.data as { title?: string } | undefined)?.title;
            const filled = !!childId;
            const isDrop = dropTarget?.hostId === hostId && dropTarget.slotIndex === slotIndex;
            return (
              <button
                tabIndex={0}
                key={slotIndex}
                type="button"
                data-layout-slot={slotIndex}
                data-layout-host={hostId}
                aria-label={
                  filled
                    ? `Select ${title ?? childId} in slot ${slotIndex + 1}`
                    : selectedPeerId
                      ? `Move selected panel to slot ${slotIndex + 1}`
                      : `Empty slot ${slotIndex + 1}`
                }
                onClick={() => pickSlot(slotIndex)}
                className={cn(
                  CELL,
                  filled &&
                    'layout-slot-menu__cell--filled border-accent/40 bg-accentbg/25 text-accent',
                  isDrop &&
                    'layout-slot-menu__cell--drop border-accent bg-accentbg/50 ring-1 ring-accent/40',
                  !filled && !selectedPeerId && 'layout-slot-menu__cell--idle opacity-50',
                )}
              >
                <SlotIcon slotIndex={slotIndex} filled={filled} />
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  return (
    <div ref={anchorRef} className="layout-slot-menu-anchor relative">
      <PanelHeaderAction
        variant="toggle"
        active={open || hasSlots || !!slots}
        title="Layout slots"
        onClick={toggle}
      >
        <LayoutGridIcon className={nodeIconGlyph} />
      </PanelHeaderAction>
      {typeof document !== 'undefined' && popover ? createPortal(popover, document.body) : null}
    </div>
  );
}
