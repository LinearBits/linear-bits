import type {
  DragEvent as ReactDragEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from 'react';
import {
  SKETCH_WIDTH,
  type SketchBox,
  type SketchMode,
  type SketchStroke,
} from '../ideaSketchStrokes';
import {
  hasSystemNodeAnnotations,
  SystemElementsLayer,
  type ConnectionPort,
  type ResizeHandle,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '../ideaSystemPrimitives';
import type { SystemDesignTemplateVersionId } from '../ideaSystemTemplates';
import type { PinnedCapacityCardSpec } from '../CapacityEstimatorPanel';
import {
  SystemStudioTopBar,
  type SketchGridMode,
  type SystemAlignMode,
  type SystemArchitectureLintFinding,
  type analyzeSystemArchitecture,
} from '../SystemDesignStudioTools';
import { SKETCH_SIZE, type PenPrefs } from './whiteboardPrefs';
import type { Underlay } from './whiteboardExport';
import { EMPTY_SET, PenBar, StrokeLayer, StrokeShape } from './WhiteboardChrome';
import {
  IdeaCardInlineInputs,
  IdeaCardSelectionHud,
  IdeaCardStudioPopovers,
  IdeaSnapGuides,
  IdeaStrokeSelectionBox,
} from './IdeaWhiteboardOverlays';
import type { SystemNodeComment, SystemNodeNoteTag } from '@/lib/session/systemDesignElement';

type ArchitectureTelemetry = ReturnType<typeof analyzeSystemArchitecture>;

interface IdeaWhiteboardCardViewportProps {
  canvasWrapRef: RefObject<HTMLDivElement | null>;
  canEdit: boolean;
  drawing: boolean;
  prefs: PenPrefs;
  setPrefs: (patch: Partial<PenPrefs>) => void;
  size: { width: number; height: number } | null;
  viewHeight: number;
  under: Underlay | null;
  strokeCount: number;
  hint: string;
  hasSelection: boolean;
  displayElements: SystemDesignElement[];
  elementsInteractive: boolean;
  selectedElementId: string | null;
  selectedElementIds: ReadonlySet<string>;
  activeNoteElementId: string | null;
  hoveredElementId: string | null;
  notesOverviewOpen: boolean;
  compactBar: boolean;
  architectureTelemetry: ArchitectureTelemetry;
  linterOpen: boolean;
  deepThoughtsOpen: boolean;
  quickInsertOpen: boolean;
  trafficSimActive: boolean;
  chaosModeActive: boolean;
  chaosFaultIds: ReadonlySet<string>;
  gridMode: SketchGridMode;
  roughShapes?: boolean;
  activeTemplateId: string | null;
  activeTemplateVersion: SystemDesignTemplateVersionId;
  savedVersions: SystemCanvasVersionSnapshot[];
  activeSavedVersionId: string | null;
  activeStrokeStrings: readonly string[];
  displayedStrokes: readonly (SketchStroke | null)[];
  selectedStrokeIndices: ReadonlySet<number>;
  erasing: ReadonlySet<number>;
  live: SketchStroke | null;
  snapGuides: { x?: number; y?: number } | null;
  strokeSelectionBounds: SketchBox | null;
  marqueeBox: SketchBox | null;
  canUndo: boolean;
  confirmingClear: boolean;
  pendingTextTool: { x: number; y: number; value: string } | null;
  editingElement: { id: string; label: string } | null;
  onDragOver: (e: ReactDragEvent) => void;
  onDrop: (e: ReactDragEvent) => void;
  onCanvasWrapPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onCanvasWrapPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onSvgPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onSvgPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onSvgPointerUp: (e: ReactPointerEvent<SVGSVGElement>) => void;
  onSvgPointerCancel: (e: ReactPointerEvent<SVGSVGElement>) => void;
  setSelectedElementId: (id: string | null) => void;
  setSelectedElementIds: (ids: ReadonlySet<string>) => void;
  setSelectedStrokeIndices: (ids: ReadonlySet<number>) => void;
  setActiveNoteElementId: (
    updater: string | null | ((prev: string | null) => string | null),
  ) => void;
  setHoveredElementId: (id: string | null) => void;
  setNotesOverviewOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setCompactBar: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setDeepThoughtsOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setLinterOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setTrafficSimActive: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setChaosModeActive: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setQuickInsertOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setPendingTextTool: (
    updater:
      | { x: number; y: number; value: string }
      | null
      | ((
          prev: { x: number; y: number; value: string } | null,
        ) => { x: number; y: number; value: string } | null),
  ) => void;
  setEditingElement: (
    updater:
      | { id: string; label: string }
      | null
      | ((prev: { id: string; label: string } | null) => { id: string; label: string } | null),
  ) => void;
  onElementPointerDown: (e: ReactPointerEvent, element: SystemDesignElement) => void;
  onElementDoubleClick: (e: ReactMouseEvent, element: SystemDesignElement) => void;
  onResizePointerDown: (
    e: ReactPointerEvent,
    handle: ResizeHandle,
    element: SystemDesignElement,
  ) => void;
  onConnectPointerDown: (
    e: ReactPointerEvent,
    port: ConnectionPort,
    element: SystemDesignElement,
  ) => void;
  onStrokeResizePointerDown: (e: ReactPointerEvent, corner: ResizeHandle) => void;
  onColorPick: (color: string, mode: SketchMode) => void;
  onSizePick: (size: 0 | 1 | 2) => void;
  onUndo: () => void;
  onClear: () => void;
  onDone: () => void;
  onApplyTemplate: (id: string, version?: SystemDesignTemplateVersionId) => void;
  onSaveVersionSnapshot: () => void;
  onRestoreVersionSnapshot: (snapshot: SystemCanvasVersionSnapshot) => void;
  onAutoLayout: () => void;
  onCycleGridMode: () => void;
  onCopySpec: (kind: 'mermaid' | 'markdown') => void;
  onStepSelectedReplicas: () => void;
  onToggleSelectedLock: () => void;
  onAlignSelected: (mode: SystemAlignMode) => void;
  onDuplicateSelection: () => void;
  onDeleteSelection: () => void;
  onInjectFault: (componentQuery: string, elementIds?: readonly string[]) => void;
  onPinCapacityCard: (card: PinnedCapacityCardSpec) => void;
  onApplyLintFix: (issue: SystemArchitectureLintFinding) => void;
  onApplyAllLintFixes: (findings: readonly SystemArchitectureLintFinding[]) => void;
  onAddPrimitive: (type: SystemPrimitiveType, x?: number, y?: number) => void;
  onUpdateElementNote: (
    id: string,
    patch: {
      note?: string | undefined;
      noteTag?: SystemNodeNoteTag | undefined;
      comments?: SystemNodeComment[] | undefined;
    },
  ) => void;
  onCommitPendingText: (value: string) => void;
  onCommitRename: (label: string) => void;
}

export function IdeaWhiteboardCardViewport(props: IdeaWhiteboardCardViewportProps) {
  const {
    canvasWrapRef,
    canEdit,
    drawing,
    prefs,
    setPrefs,
    size,
    viewHeight,
    under,
    strokeCount,
    hint,
    hasSelection,
    displayElements,
    elementsInteractive,
    selectedElementId,
    selectedElementIds,
    activeNoteElementId,
    hoveredElementId,
    notesOverviewOpen,
    compactBar,
    architectureTelemetry,
    linterOpen,
    deepThoughtsOpen,
    quickInsertOpen,
    trafficSimActive,
    chaosModeActive,
    chaosFaultIds,
    gridMode,
    roughShapes = false,
    activeTemplateId,
    activeTemplateVersion,
    savedVersions,
    activeSavedVersionId,
    activeStrokeStrings,
    displayedStrokes,
    selectedStrokeIndices,
    erasing,
    live,
    snapGuides,
    strokeSelectionBounds,
    marqueeBox,
    canUndo,
    confirmingClear,
    pendingTextTool,
    editingElement,
  } = props;

  return (
    <div className="idea-sketch__main">
      <SystemStudioTopBar
        elements={displayElements}
        strokes={activeStrokeStrings}
        activeTemplateId={activeTemplateId}
        activeTemplateVersion={activeTemplateVersion}
        savedVersions={savedVersions}
        activeSavedVersionId={activeSavedVersionId}
        deepThoughtsOpen={deepThoughtsOpen}
        linterOpen={linterOpen}
        trafficSimActive={trafficSimActive}
        chaosModeActive={chaosModeActive}
        gridMode={gridMode}
        readOnly={!canEdit}
        onSelectTemplateVersion={
          activeTemplateId ? (verId) => props.onApplyTemplate(activeTemplateId, verId) : undefined
        }
        onSaveVersionSnapshot={props.onSaveVersionSnapshot}
        onRestoreVersionSnapshot={props.onRestoreVersionSnapshot}
        onToggleDeepThoughts={() => {
          props.setDeepThoughtsOpen((prev) => !prev);
          props.setLinterOpen(false);
        }}
        onToggleLinter={() => {
          props.setLinterOpen((prev) => !prev);
          props.setDeepThoughtsOpen(false);
        }}
        onToggleTrafficSim={() => props.setTrafficSimActive((prev) => !prev)}
        onToggleChaosMode={() => props.setChaosModeActive((prev) => !prev)}
        onAutoLayout={props.onAutoLayout}
        onOpenQuickInsert={() => props.setQuickInsertOpen((prev) => !prev)}
        onCycleGridMode={props.onCycleGridMode}
        onCopySpec={props.onCopySpec}
      />
      <div
        ref={canvasWrapRef}
        className="idea-sketch__canvas-wrap"
        onDragOver={props.onDragOver}
        onDrop={props.onDrop}
        onPointerMove={props.onCanvasWrapPointerMove}
        onPointerUp={props.onCanvasWrapPointerUp}
        onPointerCancel={props.onCanvasWrapPointerUp}
      >
        <svg
          className={drawing ? 'idea-sketch__svg nodrag' : 'idea-sketch__svg'}
          viewBox={`0 0 ${SKETCH_WIDTH} ${viewHeight}`}
          preserveAspectRatio="xMinYMin meet"
          role="img"
          aria-label={
            drawing
              ? 'Drawing canvas'
              : `Sketch with ${strokeCount} ${strokeCount === 1 ? 'stroke' : 'strokes'}`
          }
          data-testid="idea-sketch-canvas"
          onPointerDown={drawing ? props.onSvgPointerDown : undefined}
          onPointerMove={drawing ? props.onSvgPointerMove : undefined}
          onPointerUp={drawing ? props.onSvgPointerUp : undefined}
          onPointerCancel={drawing ? props.onSvgPointerCancel : undefined}
          onClick={(event) => {
            if (drawing) {
              event.stopPropagation();
            } else if (event.target === event.currentTarget) {
              props.setSelectedElementId(null);
              props.setSelectedElementIds(new Set());
            }
          }}
        >
          {under ? (
            <image
              className="idea-sketch__underlay"
              href={under.href}
              x={0}
              y={0}
              width={SKETCH_WIDTH}
              height={under.height ?? viewHeight}
              preserveAspectRatio="xMidYMid meet"
            />
          ) : null}
          <SystemElementsLayer
            elements={displayElements}
            selectedId={elementsInteractive ? selectedElementId : null}
            selectedIds={elementsInteractive ? selectedElementIds : undefined}
            activeNoteElementId={activeNoteElementId}
            linterHighlightIds={linterOpen ? architectureTelemetry.flaggedElementIds : undefined}
            chaosFaultIds={chaosFaultIds}
            trafficSimActive={trafficSimActive}
            onSelect={(id) => {
              props.setSelectedElementId(id);
              if (!id) props.setSelectedElementIds(new Set());
              if (id) props.setSelectedStrokeIndices(EMPTY_SET);
            }}
            onOpenNote={(id) => {
              props.setSelectedElementId(id);
              props.setSelectedElementIds(new Set([id]));
              props.setSelectedStrokeIndices(EMPTY_SET);
              props.setActiveNoteElementId((prev) => (prev === id ? null : id));
            }}
            onHoverElement={props.setHoveredElementId}
            onPointerDown={props.onElementPointerDown}
            onDoubleClick={props.onElementDoubleClick}
            onResizePointerDown={props.onResizePointerDown}
            onConnectPointerDown={props.onConnectPointerDown}
            readOnly={!canEdit}
            drawing={drawing && prefs.tool !== 'select'}
          />
          <StrokeLayer
            strokes={displayedStrokes}
            erasing={erasing}
            selectedIndices={selectedStrokeIndices}
            selectable={drawing && prefs.tool === 'select'}
            roughShapes={roughShapes}
          />
          {live ? <StrokeShape stroke={live} erasing={false} roughShapes={roughShapes} /> : null}
          {snapGuides ? <IdeaSnapGuides snapGuides={snapGuides} viewHeight={viewHeight} /> : null}
          {drawing && strokeSelectionBounds ? (
            <IdeaStrokeSelectionBox
              bounds={strokeSelectionBounds}
              onHandlePointerDown={props.onStrokeResizePointerDown}
            />
          ) : null}
          {marqueeBox ? (
            <rect
              className="idea-sketch__marquee"
              x={marqueeBox.x}
              y={marqueeBox.y}
              width={marqueeBox.width}
              height={marqueeBox.height}
              fill="var(--idea-accent)"
              fillOpacity={0.1}
              stroke="var(--idea-accent)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              pointerEvents="none"
            />
          ) : null}
        </svg>
        {!strokeCount && !live && !under && !displayElements.length ? (
          <p className="idea-sketch__empty">{hint}</p>
        ) : null}
        {drawing ? (
          <PenBar
            prefs={prefs}
            setPrefs={setPrefs}
            onColorPick={props.onColorPick}
            onSizePick={props.onSizePick}
            canUndo={canUndo}
            onUndo={props.onUndo}
            confirmingClear={confirmingClear}
            strokeCount={strokeCount}
            onClear={props.onClear}
            onDone={props.onDone}
            annotatedNodeCount={displayElements.filter(hasSystemNodeAnnotations).length}
            notesOverviewOpen={notesOverviewOpen}
            onToggleNotesOverview={() => props.setNotesOverviewOpen((prev) => !prev)}
            compactBar={compactBar}
            onToggleCompactBar={() => props.setCompactBar((prev) => !prev)}
          />
        ) : null}
        {(drawing || selectedElementId !== null || selectedElementIds.size > 0) && hasSelection ? (
          <IdeaCardSelectionHud
            selectedElement={
              selectedElementId !== null
                ? displayElements.find((e) => e.id === selectedElementId)
                : undefined
            }
            selectedCount={selectedElementIds.size}
            activeNoteElementId={activeNoteElementId}
            onToggleNote={() =>
              selectedElementId !== null &&
              props.setActiveNoteElementId((prev) =>
                prev === selectedElementId ? null : selectedElementId,
              )
            }
            onStepReplicas={props.onStepSelectedReplicas}
            onToggleLock={props.onToggleSelectedLock}
            onAlign={props.onAlignSelected}
            onDuplicate={props.onDuplicateSelection}
            onDelete={props.onDeleteSelection}
          />
        ) : null}
        <IdeaCardStudioPopovers
          displayElements={displayElements}
          activeStrokeStrings={activeStrokeStrings}
          activeTemplateId={activeTemplateId}
          activeTemplateVersion={activeTemplateVersion}
          savedVersions={savedVersions}
          deepThoughtsOpen={deepThoughtsOpen}
          linterOpen={linterOpen}
          quickInsertOpen={quickInsertOpen}
          activeNoteElementId={activeNoteElementId}
          hoveredElementId={hoveredElementId}
          notesOverviewOpen={notesOverviewOpen}
          size={size}
          viewHeight={viewHeight}
          canEdit={canEdit}
          onApplyTemplate={props.onApplyTemplate}
          onInjectFault={props.onInjectFault}
          onPinCapacityCard={props.onPinCapacityCard}
          onCloseDeepThoughts={() => props.setDeepThoughtsOpen(false)}
          onApplyLintFix={props.onApplyLintFix}
          onApplyAllLintFixes={props.onApplyAllLintFixes}
          onSelectElement={(id) => {
            props.setSelectedElementId(id);
            props.setSelectedElementIds(new Set([id]));
            props.setSelectedStrokeIndices(EMPTY_SET);
          }}
          onCloseLinter={() => props.setLinterOpen(false)}
          onAddPrimitive={props.onAddPrimitive}
          onCloseQuickInsert={() => props.setQuickInsertOpen(false)}
          onUpdateElementNote={props.onUpdateElementNote}
          onCloseNote={() => props.setActiveNoteElementId(null)}
          onOpenElementNote={(id) => {
            props.setSelectedElementId(id);
            props.setSelectedElementIds(new Set([id]));
            props.setSelectedStrokeIndices(EMPTY_SET);
            props.setActiveNoteElementId(id);
          }}
          onCloseNotesOverview={() => props.setNotesOverviewOpen(false)}
        />
        <IdeaCardInlineInputs
          pendingTextTool={pendingTextTool}
          editingElement={editingElement}
          displayElements={displayElements}
          canvasWidth={size?.width ?? SKETCH_SIZE.width}
          viewHeight={viewHeight}
          onChangePendingText={(value) =>
            props.setPendingTextTool((prev) => (prev ? { ...prev, value } : null))
          }
          onCommitPendingText={props.onCommitPendingText}
          onCancelPendingText={() => props.setPendingTextTool(null)}
          onChangeEditingLabel={(label) =>
            props.setEditingElement((prev) => (prev ? { ...prev, label } : null))
          }
          onCommitRename={props.onCommitRename}
          onCancelRename={() => props.setEditingElement(null)}
        />
      </div>
    </div>
  );
}
