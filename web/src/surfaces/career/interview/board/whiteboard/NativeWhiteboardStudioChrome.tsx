import { encodeStroke, type SketchMode, type SketchStroke } from '../ideaSketchStrokes';
import type { PinnedCapacityCardSpec } from '../CapacityEstimatorPanel';
import {
  hasSystemNodeAnnotations,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '../ideaSystemPrimitives';
import type { SystemDesignTemplateVersionId } from '../ideaSystemTemplates';
import {
  SystemArchitectureLinterPopover,
  SystemDeepThoughtsDrawer,
  SystemQuickInsertPalette,
  SystemStudioTopBar,
  type SketchGridMode,
  type SystemArchitectureLintFinding,
} from '../SystemDesignStudioTools';
import { type PenPrefs } from './whiteboardPrefs';
import {
  NativeAnnotationPopovers,
  NativeInlineLabelEditor,
  NativePenToolbar,
  NativeSelectionHud,
} from './NativeWhiteboardOverlays';
import type { SystemNodeComment, SystemNodeNoteTag } from '@/lib/session/systemDesignElement';

interface NativeWhiteboardStudioChromeProps {
  hideTopBar?: boolean;
  readOnly: boolean;
  drawing: boolean;
  analysedElements: SystemDesignElement[];
  displayElements: SystemDesignElement[];
  sysElements: SystemDesignElement[];
  rawStrokes: string[];
  strokes: (SketchStroke | null)[];
  activeTemplateId: string | null;
  activeTemplateVersion: SystemDesignTemplateVersionId;
  savedVersions: SystemCanvasVersionSnapshot[];
  activeSavedVersionId: string | null;
  deepThoughtsOpen: boolean;
  linterOpen: boolean;
  trafficSimActive: boolean;
  chaosModeActive: boolean;
  quickInsertOpen: boolean;
  gridMode: SketchGridMode;
  selectedElementId: string | null;
  selectedStrokeIdx: number | null;
  activeNoteElementId: string | null;
  hoveredElementId: string | null;
  notesOverviewOpen: boolean;
  compactBar: boolean;
  canvasDimensions: { width: number; height: number };
  viewHeight: number;
  currentUserName: string | undefined;
  editingId: string | null;
  editingLabel: string;
  prefs: PenPrefs;
  inkMode: SketchMode | null;
  palette: readonly { readonly color: string; readonly label: string }[];
  activeColor: string;
  canUndo: boolean;
  confirmingClear: boolean;
  onApplyTemplate: (id: string, version?: SystemDesignTemplateVersionId) => void;
  onSaveVersionSnapshot: () => void;
  onRestoreVersionSnapshot: (snapshot: SystemCanvasVersionSnapshot) => void;
  setDeepThoughtsOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setLinterOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setTrafficSimActive: (updater: boolean | ((prev: boolean) => boolean)) => void;
  onToggleChaosMode: () => void;
  onAutoLayout: () => void;
  setQuickInsertOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  onCycleGridMode: () => void;
  setActiveNoteElementId: (
    updater: string | null | ((prev: string | null) => string | null),
  ) => void;
  setSelectedElementId: (id: string | null) => void;
  setSelectedStrokeIdx: (idx: number | null) => void;
  setNotesOverviewOpen: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setCompactBar: (updater: boolean | ((prev: boolean) => boolean)) => void;
  setPrefsState: (updater: (prev: PenPrefs) => PenPrefs) => void;
  setRawStrokes: (next: string[]) => void;
  emitChange: (nextStrokes: string[], nextElements: SystemDesignElement[]) => void;
  onStepSelectedReplicas: () => void;
  onToggleSelectedLock: () => void;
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
  setEditingLabel: (label: string) => void;
  onLabelCommit: () => void;
  onLabelCancel: () => void;
  onUndo: () => void;
  onClear: () => void;
}

export function NativeWhiteboardStudioChrome(props: NativeWhiteboardStudioChromeProps) {
  const {
    hideTopBar = false,
    readOnly,
    drawing,
    analysedElements,
    displayElements,
    sysElements,
    rawStrokes,
    strokes,
    activeTemplateId,
    activeTemplateVersion,
    savedVersions,
    activeSavedVersionId,
    deepThoughtsOpen,
    linterOpen,
    trafficSimActive,
    chaosModeActive,
    quickInsertOpen,
    gridMode,
    selectedElementId,
    selectedStrokeIdx,
    activeNoteElementId,
    hoveredElementId,
    notesOverviewOpen,
    compactBar,
    canvasDimensions,
    viewHeight,
    currentUserName,
    editingId,
    editingLabel,
    prefs,
    inkMode,
    palette,
    activeColor,
    canUndo,
    confirmingClear,
  } = props;

  return (
    <>
      {!hideTopBar ? (
        <SystemStudioTopBar
          elements={analysedElements}
          strokes={rawStrokes}
          activeTemplateId={activeTemplateId}
          activeTemplateVersion={activeTemplateVersion}
          savedVersions={savedVersions}
          activeSavedVersionId={activeSavedVersionId}
          deepThoughtsOpen={deepThoughtsOpen}
          linterOpen={linterOpen}
          trafficSimActive={trafficSimActive}
          chaosModeActive={chaosModeActive}
          gridMode={gridMode}
          readOnly={readOnly}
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
          onToggleChaosMode={props.onToggleChaosMode}
          onAutoLayout={props.onAutoLayout}
          onOpenQuickInsert={() => props.setQuickInsertOpen((prev) => !prev)}
          onCycleGridMode={props.onCycleGridMode}
        />
      ) : null}

      {!readOnly && !drawing && (selectedElementId !== null || selectedStrokeIdx !== null) && (
        <NativeSelectionHud
          selectedElement={
            selectedElementId !== null
              ? displayElements.find((e) => e.id === selectedElementId)
              : undefined
          }
          activeNoteElementId={activeNoteElementId}
          onToggleNote={() =>
            selectedElementId !== null &&
            props.setActiveNoteElementId((prev) =>
              prev === selectedElementId ? null : selectedElementId,
            )
          }
          onStepReplicas={props.onStepSelectedReplicas}
          onToggleLock={props.onToggleSelectedLock}
          onDuplicate={props.onDuplicateSelection}
          onDelete={props.onDeleteSelection}
        />
      )}

      {deepThoughtsOpen && (
        <SystemDeepThoughtsDrawer
          elements={displayElements}
          strokes={rawStrokes}
          activeTemplateId={activeTemplateId}
          activeTemplateVersion={activeTemplateVersion}
          savedVersions={savedVersions}
          readOnly={readOnly}
          onSelectTemplateVersion={
            activeTemplateId ? (verId) => props.onApplyTemplate(activeTemplateId, verId) : undefined
          }
          onInjectFault={props.onInjectFault}
          onPinCapacityCard={props.onPinCapacityCard}
          onClose={() => props.setDeepThoughtsOpen(false)}
        />
      )}

      {linterOpen && (
        <SystemArchitectureLinterPopover
          elements={displayElements}
          readOnly={readOnly}
          onApplyFix={props.onApplyLintFix}
          onApplyAllFixes={props.onApplyAllLintFixes}
          onSelectElement={(id) => {
            props.setSelectedElementId(id);
            props.setSelectedStrokeIdx(null);
          }}
          onClose={() => props.setLinterOpen(false)}
        />
      )}

      {quickInsertOpen && (
        <SystemQuickInsertPalette
          onAddPrimitive={props.onAddPrimitive}
          onApplyTemplate={props.onApplyTemplate}
          onClose={() => props.setQuickInsertOpen(false)}
        />
      )}

      <NativeAnnotationPopovers
        displayElements={displayElements}
        activeNoteElementId={activeNoteElementId}
        hoveredElementId={hoveredElementId}
        notesOverviewOpen={notesOverviewOpen}
        canvasDimensions={canvasDimensions}
        viewHeight={viewHeight}
        currentUserName={currentUserName}
        readOnly={readOnly}
        onUpdateNote={props.onUpdateElementNote}
        onCloseNote={() => props.setActiveNoteElementId(null)}
        onSelectOverviewElement={(id) => {
          props.setSelectedElementId(id);
          props.setSelectedStrokeIdx(null);
          props.setActiveNoteElementId(id);
        }}
        onCloseOverview={() => props.setNotesOverviewOpen(false)}
      />

      {editingId && (
        <NativeInlineLabelEditor
          element={displayElements.find((el) => el.id === editingId)}
          editingLabel={editingLabel}
          canvasWidth={canvasDimensions.width}
          viewHeight={viewHeight}
          onChangeLabel={props.setEditingLabel}
          onCommit={props.onLabelCommit}
          onCancel={props.onLabelCancel}
        />
      )}

      {!readOnly && (
        <NativePenToolbar
          prefs={prefs}
          inkMode={inkMode}
          palette={palette}
          activeColor={activeColor}
          selectedStrokeIdx={selectedStrokeIdx}
          compactBar={compactBar}
          notesOverviewOpen={notesOverviewOpen}
          annotatedCount={displayElements.filter(hasSystemNodeAnnotations).length}
          canUndo={canUndo}
          confirmingClear={confirmingClear}
          strokeCount={rawStrokes.length}
          elementCount={sysElements.length}
          onSelectTool={(tool) => props.setPrefsState((p) => ({ ...p, tool }))}
          onSelectColor={(color) => {
            if (selectedStrokeIdx !== null && !inkMode) {
              const target = strokes[selectedStrokeIdx];
              if (target) {
                const encoded = encodeStroke({ ...target, color });
                if (encoded) {
                  const next = rawStrokes.map((raw, idx) =>
                    idx === selectedStrokeIdx ? encoded : raw,
                  );
                  props.setRawStrokes(next);
                  props.emitChange(next, sysElements);
                }
              }
            }
            props.setPrefsState((p) =>
              inkMode === 'highlight' ? { ...p, highlight: color } : { ...p, pen: color },
            );
          }}
          onSelectSize={(size) => props.setPrefsState((p) => ({ ...p, size }))}
          onToggleNotesOverview={() => props.setNotesOverviewOpen((prev) => !prev)}
          onUndo={props.onUndo}
          onClear={props.onClear}
          onToggleCompact={() => props.setCompactBar((prev) => !prev)}
        />
      )}
    </>
  );
}
