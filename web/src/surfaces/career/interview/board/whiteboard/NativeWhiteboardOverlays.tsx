import React from 'react';
import {
  CopyIcon,
  MessageSquareIcon,
  Minimize2Icon,
  StickyNoteIcon,
  Trash2Icon,
  Undo2Icon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { isImeComposing } from '@/lib/utils/keyboard';
import { SKETCH_INK, SKETCH_WIDTH, type SketchBox, type SketchMode } from '../ideaSketchStrokes';
import {
  hasSystemNodeAnnotations,
  MAX_LABEL_LENGTH,
  systemTextScale,
  type ResizeHandle,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import {
  SystemNodeNoteHoverCard,
  SystemNodeNotePopover,
  SystemNotesOverviewPopover,
  type SystemNodeNotePatch,
} from '../SystemNodeNotePopover';
import { SKETCH_TOOLS } from './WhiteboardChrome';
import { SIZE_LABELS, type PenPrefs, type SizeIndex, type SketchTool } from './whiteboardPrefs';
import type { CollaboratorPointer } from './nativeWhiteboardModel';

export function StrokeSelectionOverlay({
  bounds,
  readOnly,
  onHandlePointerDown,
}: {
  bounds: SketchBox;
  readOnly: boolean;
  onHandlePointerDown: (e: React.PointerEvent, handle: ResizeHandle) => void;
}) {
  const handles = [
    { h: 'nw' as ResizeHandle, cx: bounds.x - 6, cy: bounds.y - 6, cursor: 'nwse-resize' },
    {
      h: 'ne' as ResizeHandle,
      cx: bounds.x - 6 + Math.max(12, bounds.width + 12),
      cy: bounds.y - 6,
      cursor: 'nesw-resize',
    },
    {
      h: 'sw' as ResizeHandle,
      cx: bounds.x - 6,
      cy: bounds.y - 6 + Math.max(12, bounds.height + 12),
      cursor: 'nesw-resize',
    },
    {
      h: 'se' as ResizeHandle,
      cx: bounds.x - 6 + Math.max(12, bounds.width + 12),
      cy: bounds.y - 6 + Math.max(12, bounds.height + 12),
      cursor: 'nwse-resize',
    },
  ] as const;

  return (
    <g className="idea-sketch__stroke-selection-box">
      <rect
        x={bounds.x - 6}
        y={bounds.y - 6}
        width={Math.max(12, bounds.width + 12)}
        height={Math.max(12, bounds.height + 12)}
        rx="4"
        fill="rgba(37, 99, 235, 0.04)"
        stroke="#2563eb"
        strokeWidth="1.5"
        strokeDasharray="4 3"
        pointerEvents="none"
      />
      {!readOnly &&
        handles.map((item) => (
          <rect
            key={item.h}
            x={item.cx - 4}
            y={item.cy - 4}
            width={8}
            height={8}
            rx={1.5}
            fill="#ffffff"
            stroke="#2563eb"
            strokeWidth={1.5}
            style={{ cursor: item.cursor }}
            data-testid={`stroke-resize-${item.h}`}
            onPointerDown={(e) => onHandlePointerDown(e, item.h)}
          />
        ))}
    </g>
  );
}

export function CollaboratorsOverlay({
  collaborators,
}: {
  collaborators: Map<string, CollaboratorPointer>;
}) {
  return (
    <g className="idea-sketch__collaborators pointer-events-none">
      {Array.from(collaborators.entries()).map(([peerId, c]) => {
        if (!c.pointer) return null;
        const fill = c.color?.background ?? '#2563eb';
        return (
          <g
            key={peerId}
            transform={`translate(${c.pointer.x}, ${c.pointer.y})`}
            className="transition-transform duration-75"
          >
            <path
              d="M0 0 L12 12 L7 13 L10 20 L7 21 L4 14 L0 18 Z"
              fill={fill}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            {c.username && (
              <g transform="translate(14, 14)">
                <rect
                  x="0"
                  y="-10"
                  rx="4"
                  ry="4"
                  width={Math.max(40, c.username.length * 7 + 10)}
                  height="18"
                  fill={fill}
                  opacity="0.9"
                />
                <text
                  x="5"
                  y="3"
                  fill="#ffffff"
                  fontSize="10"
                  fontWeight="bold"
                  fontFamily="sans-serif"
                >
                  {c.username}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

export function NativeSelectionHud({
  selectedElement,
  activeNoteElementId,
  onToggleNote,
  onStepReplicas,
  onToggleLock,
  onDuplicate,
  onDelete,
}: {
  selectedElement: SystemDesignElement | undefined;
  activeNoteElementId: string | null;
  onToggleNote: () => void;
  onStepReplicas: () => void;
  onToggleLock: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="idea-sketch__selection-hud"
      role="toolbar"
      aria-label="Selection actions"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {selectedElement && (
        <>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__selection-btn"
            title="Add or view node notes & comments (N)"
            aria-label="Node notes"
            aria-pressed={activeNoteElementId === selectedElement.id}
            data-testid="hud-node-note-btn"
            onClick={onToggleNote}
          >
            <StickyNoteIcon size={12} aria-hidden />
            <span>Note</span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__selection-btn"
            title="Cycle node replica factor (×1 → ×2 → ×3 → ×5 → ×9)"
            aria-label="Step node replicas"
            data-testid="hud-replica-step-btn"
            onClick={onStepReplicas}
          >
            <span>×{selectedElement.replicas ?? 1}</span>
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__selection-btn"
            title="Lock or unlock node position"
            aria-label="Lock or unlock node"
            aria-pressed={Boolean(selectedElement.locked)}
            data-testid="hud-lock-btn"
            onClick={onToggleLock}
          >
            <span>{selectedElement.locked ? 'Unlock' : 'Lock'}</span>
          </button>
        </>
      )}
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__selection-btn"
        title="Duplicate selection (Cmd/Ctrl+D)"
        aria-label="Duplicate selection"
        onClick={onDuplicate}
      >
        <CopyIcon size={12} aria-hidden />
        <span>Duplicate</span>
      </button>
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__selection-btn idea-sketch__selection-btn--danger"
        title="Delete selection (Backspace)"
        aria-label="Delete selection"
        onClick={onDelete}
      >
        <Trash2Icon size={12} aria-hidden />
        <span>Delete</span>
      </button>
    </div>
  );
}

export function NativeAnnotationPopovers({
  displayElements,
  activeNoteElementId,
  hoveredElementId,
  notesOverviewOpen,
  canvasDimensions,
  viewHeight,
  currentUserName,
  readOnly,
  onUpdateNote,
  onCloseNote,
  onSelectOverviewElement,
  onCloseOverview,
}: {
  displayElements: SystemDesignElement[];
  activeNoteElementId: string | null;
  hoveredElementId: string | null;
  notesOverviewOpen: boolean;
  canvasDimensions: { width: number; height: number };
  viewHeight: number;
  currentUserName?: string | undefined;
  readOnly: boolean;
  onUpdateNote: (id: string, patch: SystemNodeNotePatch) => void;
  onCloseNote: () => void;
  onSelectOverviewElement: (id: string) => void;
  onCloseOverview: () => void;
}) {
  const activeElem =
    activeNoteElementId !== null
      ? displayElements.find((el) => el.id === activeNoteElementId)
      : undefined;
  const hoveredElem =
    hoveredElementId !== null && hoveredElementId !== activeNoteElementId
      ? displayElements.find((el) => el.id === hoveredElementId)
      : undefined;

  return (
    <>
      {activeElem && (
        <SystemNodeNotePopover
          element={activeElem}
          anchorLeft={Math.round(
            ((activeElem.x + activeElem.width * 0.5) / SKETCH_WIDTH) * canvasDimensions.width - 132,
          )}
          anchorTop={Math.round(
            ((activeElem.y + activeElem.height + 10) / viewHeight) * canvasDimensions.height,
          )}
          containerWidth={canvasDimensions.width}
          containerHeight={canvasDimensions.height}
          author={currentUserName ? { name: currentUserName } : undefined}
          readOnly={readOnly}
          onUpdate={onUpdateNote}
          onClose={onCloseNote}
        />
      )}
      {hoveredElem && hasSystemNodeAnnotations(hoveredElem) && (
        <SystemNodeNoteHoverCard
          element={hoveredElem}
          anchorLeft={Math.round((hoveredElem.x / SKETCH_WIDTH) * canvasDimensions.width)}
          anchorTop={Math.round(
            ((hoveredElem.y + hoveredElem.height + 8) / viewHeight) * canvasDimensions.height,
          )}
        />
      )}
      {notesOverviewOpen && (
        <SystemNotesOverviewPopover
          elements={displayElements}
          onSelectElement={onSelectOverviewElement}
          onClose={onCloseOverview}
        />
      )}
    </>
  );
}

export function NativeInlineLabelEditor({
  element,
  editingLabel,
  canvasWidth,
  viewHeight,
  onChangeLabel,
  onCommit,
  onCancel,
}: {
  element: SystemDesignElement | undefined;
  editingLabel: string;
  canvasWidth: number;
  viewHeight: number;
  onChangeLabel: (label: string) => void;
  onCommit: () => void;
  onCancel: () => void;
}) {
  const unitPx = canvasWidth / SKETCH_WIDTH;
  const fontPx = element ? Math.max(12, Math.round(10.5 * systemTextScale(element) * unitPx)) : 12;
  return (
    <div
      className="absolute z-30"
      style={{
        left: `${((element?.x ?? 0) / SKETCH_WIDTH) * 100}%`,
        top: `${((element?.y ?? 0) / viewHeight) * 100}%`,
        width: `${((element?.width ?? 120) / SKETCH_WIDTH) * 100}%`,
      }}
    >
      <input
        type="text"
        className="w-full rounded border border-blue-500 bg-white/95 px-2 py-1 text-xs font-medium text-slate-900 shadow-md outline-none dark:bg-slate-900/95 dark:text-slate-100"
        style={{ fontSize: fontPx }}
        aria-label="Shape label"
        value={editingLabel}
        maxLength={MAX_LABEL_LENGTH}
        autoFocus
        onChange={(e) => onChangeLabel(e.target.value)}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === 'Enter') onCommit();
          else if (e.key === 'Escape') onCancel();
        }}
        onBlur={onCommit}
      />
    </div>
  );
}

export function NativePenToolbar({
  prefs,
  inkMode,
  palette,
  activeColor,
  selectedStrokeIdx,
  compactBar,
  notesOverviewOpen,
  annotatedCount,
  canUndo,
  confirmingClear,
  strokeCount,
  elementCount,
  onSelectTool,
  onSelectColor,
  onSelectSize,
  onToggleNotesOverview,
  onUndo,
  onClear,
  onToggleCompact,
}: {
  prefs: PenPrefs;
  inkMode: SketchMode | null;
  palette: readonly { readonly color: string; readonly label: string }[];
  activeColor: string;
  selectedStrokeIdx: number | null;
  compactBar: boolean;
  notesOverviewOpen: boolean;
  annotatedCount: number;
  canUndo: boolean;
  confirmingClear: boolean;
  strokeCount: number;
  elementCount: number;
  onSelectTool: (tool: SketchTool) => void;
  onSelectColor: (color: string) => void;
  onSelectSize: (size: SizeIndex) => void;
  onToggleNotesOverview: () => void;
  onUndo: () => void;
  onClear: () => void;
  onToggleCompact: () => void;
}) {
  return (
    <div
      className={cn(
        'idea-sketch__bar absolute bottom-2.5 left-1/2 z-20 -translate-x-1/2',
        compactBar && 'idea-sketch__bar--compact',
      )}
      role="toolbar"
      aria-label="Pen tools"
      data-compact={compactBar || undefined}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {SKETCH_TOOLS.map(({ tool, label, icon: Icon }) => (
        <button
          tabIndex={0}
          key={tool}
          type="button"
          className="idea-sketch__btn"
          aria-label={label}
          title={label}
          aria-pressed={prefs.tool === tool}
          onClick={() => onSelectTool(tool)}
        >
          <Icon size={12} aria-hidden />
        </button>
      ))}

      {inkMode || selectedStrokeIdx !== null ? (
        <>
          <span className="idea-sketch__sep" aria-hidden />
          {palette.map((option) => (
            <button
              tabIndex={0}
              key={option.color}
              type="button"
              className="idea-sketch__swatch"
              aria-label={`${option.label} ${inkMode === 'highlight' ? 'highlighter' : 'pen'}`}
              title={option.label}
              aria-pressed={activeColor === option.color}
              data-ink={option.color === SKETCH_INK || undefined}
              onClick={() => onSelectColor(option.color)}
            >
              <span style={{ background: option.color }} />
            </button>
          ))}
          {inkMode ? (
            <>
              <span className="idea-sketch__sep" aria-hidden />
              {SIZE_LABELS.map((label, index) => (
                <button
                  tabIndex={0}
                  key={label}
                  type="button"
                  className="idea-sketch__btn idea-sketch__size"
                  aria-label={`${label} stroke (${index + 1})`}
                  title={`${label} (${index + 1})`}
                  aria-pressed={prefs.size === index}
                  onClick={() => onSelectSize(index as SizeIndex)}
                >
                  <span style={{ width: 3 + index * 2.5, height: 3 + index * 2.5 }} />
                </button>
              ))}
            </>
          ) : null}
        </>
      ) : null}

      <span className="idea-sketch__sep" aria-hidden />
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__btn idea-sketch__btn--notes"
        aria-label="All node notes"
        title="View all annotated nodes & comments"
        aria-pressed={notesOverviewOpen}
        data-testid="sketch-notes-overview-btn"
        onClick={onToggleNotesOverview}
      >
        <MessageSquareIcon size={12} aria-hidden />
        {annotatedCount > 0 ? (
          <span className="idea-sketch__bar-badge">{annotatedCount}</span>
        ) : null}
      </button>
      <button
        tabIndex={!canUndo ? -1 : 0}
        type="button"
        className="idea-sketch__btn"
        aria-label="Undo last change"
        title="Undo last change"
        disabled={!canUndo}
        onClick={onUndo}
      >
        <Undo2Icon size={12} aria-hidden />
      </button>
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__btn"
        data-confirm={confirmingClear || undefined}
        aria-label={
          confirmingClear
            ? `Confirm: clear ${countLabel(strokeCount, 'stroke')} and ${countLabel(elementCount, 'node')}`
            : 'Clear sketch'
        }
        title={confirmingClear ? 'Click again to clear everything' : 'Clear sketch'}
        disabled={strokeCount === 0 && elementCount === 0}
        onClick={onClear}
      >
        {confirmingClear ? 'Clear?' : <Trash2Icon size={12} aria-hidden />}
      </button>
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__btn"
        aria-label="Toggle compact tools"
        title={compactBar ? 'Expand tool bar' : 'Compact tool bar'}
        aria-pressed={compactBar}
        data-testid="sketch-compact-bar-toggle"
        onClick={onToggleCompact}
      >
        <Minimize2Icon size={11} aria-hidden />
      </button>
    </div>
  );
}
