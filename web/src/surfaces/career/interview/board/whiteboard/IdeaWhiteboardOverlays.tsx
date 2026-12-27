import { CopyIcon, StickyNoteIcon, Trash2Icon } from 'lucide-react';
import { isImeComposing, chordHint } from '@/lib/utils/keyboard';
import { SKETCH_WIDTH, type SketchBox } from '../ideaSketchStrokes';
import {
  hasSystemNodeAnnotations,
  MAX_LABEL_LENGTH,
  systemTextScale,
  type ResizeHandle,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '../ideaSystemPrimitives';
import type { SystemDesignTemplateVersionId } from '../ideaSystemTemplates';
import {
  SystemNodeNoteHoverCard,
  SystemNodeNotePopover,
  SystemNotesOverviewPopover,
  type SystemNodeNotePatch,
} from '../SystemNodeNotePopover';
import type { PinnedCapacityCardSpec } from '../CapacityEstimatorPanel';
import {
  SystemArchitectureLinterPopover,
  SystemDeepThoughtsDrawer,
  SystemQuickInsertPalette,
  type SystemArchitectureLintFinding,
} from '../SystemDesignStudioTools';
import { SKETCH_SIZE } from './whiteboardPrefs';

export function IdeaSnapGuides({
  snapGuides,
  viewHeight,
}: {
  snapGuides: { x?: number; y?: number };
  viewHeight: number;
}) {
  return (
    <g className="idea-sketch__snap-guides" pointerEvents="none">
      {snapGuides.x !== undefined ? (
        <line
          x1={snapGuides.x}
          y1={0}
          x2={snapGuides.x}
          y2={viewHeight}
          stroke="var(--idea-accent)"
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
      ) : null}
      {snapGuides.y !== undefined ? (
        <line
          x1={0}
          y1={snapGuides.y}
          x2={SKETCH_WIDTH}
          y2={snapGuides.y}
          stroke="var(--idea-accent)"
          strokeWidth={1.2}
          strokeDasharray="4 4"
        />
      ) : null}
    </g>
  );
}

export function IdeaStrokeSelectionBox({
  bounds,
  onHandlePointerDown,
}: {
  bounds: SketchBox;
  onHandlePointerDown: (e: React.PointerEvent, handle: ResizeHandle) => void;
}) {
  return (
    <g className="idea-sketch__stroke-selection" data-testid="stroke-selection-box">
      <rect
        x={bounds.x - 5}
        y={bounds.y - 5}
        width={bounds.width + 10}
        height={bounds.height + 10}
        rx={5}
        fill="none"
        stroke="var(--idea-accent)"
        strokeWidth={1.6}
        strokeDasharray="5 3"
        pointerEvents="none"
      />
      {(['nw', 'ne', 'sw', 'se'] as const).map((handle) => {
        const cx = handle === 'nw' || handle === 'sw' ? bounds.x - 5 : bounds.x + bounds.width + 5;
        const cy = handle === 'nw' || handle === 'ne' ? bounds.y - 5 : bounds.y + bounds.height + 5;
        return (
          <circle
            key={handle}
            cx={cx}
            cy={cy}
            r={5}
            fill="var(--panel)"
            stroke="var(--idea-accent)"
            strokeWidth={1.5}
            data-stroke-handle={handle}
            style={{
              cursor: handle === 'nw' || handle === 'se' ? 'nwse-resize' : 'nesw-resize',
              pointerEvents: 'all',
            }}
            onPointerDown={(e) => onHandlePointerDown(e, handle)}
          />
        );
      })}
    </g>
  );
}

export function IdeaCardSelectionHud({
  selectedElement,
  selectedCount,
  activeNoteElementId,
  onToggleNote,
  onStepReplicas,
  onToggleLock,
  onAlign,
  onDuplicate,
  onDelete,
}: {
  selectedElement: SystemDesignElement | undefined;
  selectedCount: number;
  activeNoteElementId: string | null;
  onToggleNote: () => void;
  onStepReplicas: () => void;
  onToggleLock: () => void;
  onAlign: (mode: 'left' | 'top' | 'distribute-h') => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className="idea-sketch__selection-hud nodrag"
      data-testid="sketch-selection-hud"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {selectedElement ? (
        <>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__hud-btn"
            aria-label="Node notes"
            title="Add or view node notes & comments (N)"
            aria-pressed={activeNoteElementId === selectedElement.id}
            data-testid="hud-node-note-btn"
            onClick={onToggleNote}
          >
            <StickyNoteIcon size={11} style={{ display: 'inline', marginRight: 3 }} />
            Note
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__hud-btn"
            aria-label="Step node replicas"
            title="Cycle node replica factor (×1 → ×2 → ×3 → ×5 → ×9)"
            data-testid="hud-replica-step-btn"
            onClick={onStepReplicas}
          >
            ×{selectedElement.replicas ?? 1}
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__hud-btn"
            aria-label="Lock or unlock node"
            title="Lock or unlock node position"
            aria-pressed={Boolean(selectedElement.locked)}
            data-testid="hud-lock-btn"
            onClick={onToggleLock}
          >
            {selectedElement.locked ? 'Unlock' : 'Lock'}
          </button>
        </>
      ) : null}
      {selectedCount >= 2 ? (
        <>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__hud-btn"
            data-testid="hud-align-left-btn"
            title="Align selected nodes left"
            onClick={() => onAlign('left')}
          >
            Align L
          </button>
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__hud-btn"
            data-testid="hud-align-top-btn"
            title="Align selected nodes top"
            onClick={() => onAlign('top')}
          >
            Align T
          </button>
          {selectedCount >= 3 ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-sketch__hud-btn"
              data-testid="hud-distribute-h-btn"
              title="Distribute selected nodes horizontally"
              onClick={() => onAlign('distribute-h')}
            >
              Dist H
            </button>
          ) : null}
        </>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__hud-btn"
        aria-label="Duplicate selection"
        title={`Duplicate selection (${chordHint('⌘D')})`}
        onClick={onDuplicate}
      >
        <CopyIcon size={11} style={{ display: 'inline', marginRight: 3 }} />
        Duplicate
      </button>
      <button
        tabIndex={0}
        type="button"
        className="idea-sketch__hud-btn idea-sketch__hud-btn--danger"
        aria-label="Delete selection"
        title="Delete selection (⌫)"
        onClick={onDelete}
      >
        <Trash2Icon size={11} style={{ display: 'inline', marginRight: 3 }} />
        Delete
      </button>
    </div>
  );
}

export function IdeaCardStudioPopovers({
  displayElements,
  activeStrokeStrings,
  activeTemplateId,
  activeTemplateVersion,
  savedVersions,
  deepThoughtsOpen,
  linterOpen,
  quickInsertOpen,
  activeNoteElementId,
  hoveredElementId,
  notesOverviewOpen,
  size,
  viewHeight,
  canEdit,
  onApplyTemplate,
  onInjectFault,
  onPinCapacityCard,
  onCloseDeepThoughts,
  onApplyLintFix,
  onApplyAllLintFixes,
  onSelectElement,
  onCloseLinter,
  onAddPrimitive,
  onCloseQuickInsert,
  onUpdateElementNote,
  onCloseNote,
  onOpenElementNote,
  onCloseNotesOverview,
}: {
  displayElements: SystemDesignElement[];
  activeStrokeStrings: readonly string[];
  activeTemplateId: string | null;
  activeTemplateVersion: SystemDesignTemplateVersionId;
  savedVersions: React.ComponentProps<typeof SystemDeepThoughtsDrawer>['savedVersions'];
  deepThoughtsOpen: boolean;
  linterOpen: boolean;
  quickInsertOpen: boolean;
  activeNoteElementId: string | null;
  hoveredElementId: string | null;
  notesOverviewOpen: boolean;
  size: { width: number; height: number } | null;
  viewHeight: number;
  canEdit: boolean;
  onApplyTemplate: (templateId: string, versionId?: SystemDesignTemplateVersionId) => void;
  onInjectFault: (componentQuery: string, elementIds?: readonly string[]) => void;
  onPinCapacityCard: (card: PinnedCapacityCardSpec) => void;
  onCloseDeepThoughts: () => void;
  onApplyLintFix: (finding: SystemArchitectureLintFinding) => void;
  onApplyAllLintFixes: (findings: readonly SystemArchitectureLintFinding[]) => void;
  onSelectElement: (id: string) => void;
  onCloseLinter: () => void;
  onAddPrimitive: (type: SystemPrimitiveType) => void;
  onCloseQuickInsert: () => void;
  onUpdateElementNote: (elementId: string, patch: SystemNodeNotePatch) => void;
  onCloseNote: () => void;
  onOpenElementNote: (id: string) => void;
  onCloseNotesOverview: () => void;
}) {
  const cw = size?.width ?? SKETCH_SIZE.width;
  const ch = size?.height ?? SKETCH_SIZE.height;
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
      {deepThoughtsOpen ? (
        <SystemDeepThoughtsDrawer
          elements={displayElements}
          strokes={activeStrokeStrings}
          activeTemplateId={activeTemplateId}
          activeTemplateVersion={activeTemplateVersion}
          savedVersions={savedVersions}
          readOnly={!canEdit}
          onSelectTemplateVersion={
            activeTemplateId ? (verId) => onApplyTemplate(activeTemplateId, verId) : undefined
          }
          onInjectFault={onInjectFault}
          onPinCapacityCard={onPinCapacityCard}
          onClose={onCloseDeepThoughts}
        />
      ) : null}
      {linterOpen ? (
        <SystemArchitectureLinterPopover
          elements={displayElements}
          readOnly={!canEdit}
          onApplyFix={onApplyLintFix}
          onApplyAllFixes={onApplyAllLintFixes}
          onSelectElement={onSelectElement}
          onClose={onCloseLinter}
        />
      ) : null}
      {quickInsertOpen ? (
        <SystemQuickInsertPalette
          onAddPrimitive={onAddPrimitive}
          onApplyTemplate={onApplyTemplate}
          onClose={onCloseQuickInsert}
        />
      ) : null}
      {activeElem ? (
        <SystemNodeNotePopover
          element={activeElem}
          anchorLeft={Math.round(
            ((activeElem.x + activeElem.width * 0.5) / SKETCH_WIDTH) * cw - 132,
          )}
          anchorTop={Math.round(((activeElem.y + activeElem.height + 10) / viewHeight) * ch)}
          containerWidth={cw}
          containerHeight={ch}
          readOnly={!canEdit}
          onUpdate={onUpdateElementNote}
          onClose={onCloseNote}
        />
      ) : null}
      {hoveredElem && hasSystemNodeAnnotations(hoveredElem) ? (
        <SystemNodeNoteHoverCard
          element={hoveredElem}
          anchorLeft={Math.round((hoveredElem.x / SKETCH_WIDTH) * cw)}
          anchorTop={Math.round(((hoveredElem.y + hoveredElem.height + 8) / viewHeight) * ch)}
        />
      ) : null}
      {notesOverviewOpen ? (
        <SystemNotesOverviewPopover
          elements={displayElements}
          onSelectElement={onOpenElementNote}
          onClose={onCloseNotesOverview}
        />
      ) : null}
    </>
  );
}

export function IdeaCardInlineInputs({
  pendingTextTool,
  editingElement,
  displayElements,
  canvasWidth,
  viewHeight,
  onChangePendingText,
  onCommitPendingText,
  onCancelPendingText,
  onChangeEditingLabel,
  onCommitRename,
  onCancelRename,
}: {
  pendingTextTool: { x: number; y: number; value: string } | null;
  editingElement: { id: string; label: string } | null;
  displayElements: SystemDesignElement[];
  canvasWidth: number;
  viewHeight: number;
  onChangePendingText: (value: string) => void;
  onCommitPendingText: (value: string) => void;
  onCancelPendingText: () => void;
  onChangeEditingLabel: (label: string) => void;
  onCommitRename: (label: string) => void;
  onCancelRename: () => void;
}) {
  const renamedElem = editingElement
    ? displayElements.find((el) => el.id === editingElement.id)
    : undefined;
  const leftPct = renamedElem ? ((renamedElem.x + renamedElem.width / 2) / SKETCH_WIDTH) * 100 : 50;
  const topPct = renamedElem ? ((renamedElem.y + renamedElem.height / 2) / viewHeight) * 100 : 50;
  const unitPx = canvasWidth / SKETCH_WIDTH;
  const fontPx = renamedElem
    ? Math.max(11, Math.round(10.5 * systemTextScale(renamedElem) * unitPx))
    : 11;

  return (
    <>
      {pendingTextTool ? (
        <input
          autoFocus
          className="idea-sketch__label-input nodrag"
          placeholder="Type label & press Enter..."
          aria-label="Canvas text annotation"
          value={pendingTextTool.value}
          onChange={(e) => onChangePendingText(e.target.value)}
          onKeyDown={(e) => {
            if (isImeComposing(e)) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              onCommitPendingText(pendingTextTool.value);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onCancelPendingText();
            }
          }}
          onBlur={() => onCommitPendingText(pendingTextTool.value)}
          style={{
            left: `${(pendingTextTool.x / SKETCH_WIDTH) * 100}%`,
            top: `${(pendingTextTool.y / viewHeight) * 100}%`,
            transform: 'translate(-50%, -50%)',
          }}
          maxLength={MAX_LABEL_LENGTH}
        />
      ) : null}
      {editingElement ? (
        <input
          autoFocus
          className="idea-sketch__label-input nodrag"
          aria-label="Shape label"
          value={editingElement.label}
          onChange={(e) => onChangeEditingLabel(e.target.value)}
          onKeyDown={(e) => {
            if (isImeComposing(e)) return;
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              onCommitRename(editingElement.label);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              onCancelRename();
            }
          }}
          onBlur={() => onCommitRename(editingElement.label)}
          style={{
            left: `${leftPct}%`,
            top: `${topPct}%`,
            transform: 'translate(-50%, -50%)',
            fontSize: fontPx,
          }}
          maxLength={MAX_LABEL_LENGTH}
        />
      ) : null}
    </>
  );
}
