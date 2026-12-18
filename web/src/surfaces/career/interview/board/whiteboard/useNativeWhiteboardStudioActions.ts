import { useCallback, useRef, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { sameStrokeList } from '../ideaSketchStrokes';
import {
  createSystemElement,
  encodeSystemElements,
  isSystemPrimitiveType,
  MAX_SYSTEM_VERSIONS,
  type SystemCanvasVersionSnapshot,
  type SystemDesignElement,
  type SystemPrimitiveType,
} from '../ideaSystemPrimitives';
import {
  instantiateSystemDesignTemplate,
  type SystemDesignTemplateVersionId,
} from '../ideaSystemTemplates';
import type { SystemNodeNotePatch } from '../SystemNodeNotePopover';
import type { PinnedCapacityCardSpec } from '../CapacityEstimatorPanel';
import {
  applyArchitectureLintFix,
  autoLayoutSystemElements,
  type SketchGridMode,
  type SystemArchitectureLintFinding,
} from '../SystemDesignStudioTools';
import type { PenPrefs } from './whiteboardPrefs';
import {
  applySystemNodeNotePatch,
  computeDroppedElementPosition,
  createCenteredElement,
  createPinnedCapacityElement,
  cycleElementReplicas,
  toggleElementLock,
} from './whiteboardSystemActions';

export function useNativeWhiteboardStudioActions({
  readOnly,
  viewHeight,
  canvasWrapRef,
  sysElements,
  rawStrokes,
  savedVersions,
  activeSavedVersionId,
  selectedElementId,
  setSysElements,
  setRawStrokes,
  setSavedVersions,
  setActiveSavedVersionId,
  setActiveTemplateId,
  setActiveTemplateVersion,
  setChaosFaultIds,
  setLinterOpen,
  setGridMode,
  setSelectedElementId,
  setSelectedStrokeIdx,
  setPrefsState,
  emitChange,
}: {
  readOnly: boolean;
  viewHeight: number;
  canvasWrapRef: RefObject<HTMLDivElement | null>;
  sysElements: SystemDesignElement[];
  rawStrokes: string[];
  savedVersions: SystemCanvasVersionSnapshot[];
  activeSavedVersionId: string | null;
  selectedElementId: string | null;
  setSysElements: Dispatch<SetStateAction<SystemDesignElement[]>>;
  setRawStrokes: Dispatch<SetStateAction<string[]>>;
  setSavedVersions: Dispatch<SetStateAction<SystemCanvasVersionSnapshot[]>>;
  setActiveSavedVersionId: Dispatch<SetStateAction<string | null>>;
  setActiveTemplateId: Dispatch<SetStateAction<string | null>>;
  setActiveTemplateVersion: Dispatch<SetStateAction<SystemDesignTemplateVersionId>>;
  setChaosFaultIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setLinterOpen: Dispatch<SetStateAction<boolean>>;
  setGridMode: Dispatch<SetStateAction<SketchGridMode>>;
  setSelectedElementId: Dispatch<SetStateAction<string | null>>;
  setSelectedStrokeIdx: Dispatch<SetStateAction<number | null>>;
  setPrefsState: Dispatch<SetStateAction<PenPrefs>>;
  emitChange: (
    nextStrokes: string[],
    nextElements: SystemDesignElement[],
    record?: boolean | string,
  ) => void;
}) {
  // Snapshot numbers only grow: the list is capped, so its length repeats.
  const snapshotSeqRef = useRef(0);

  const handleSaveVersionSnapshot = useCallback(() => {
    if (readOnly) return;
    const nextIdx = ++snapshotSeqRef.current;
    const snapshot: SystemCanvasVersionSnapshot = {
      id: `snap-v${nextIdx}-${Date.now().toString(36).slice(-4)}`,
      label: `v${nextIdx} Snapshot`,
      elements: sysElements,
      strokes: [...rawStrokes],
      createdAt: Date.now(),
    };
    setSavedVersions((prev) => [...prev, snapshot].slice(-MAX_SYSTEM_VERSIONS));
    setActiveSavedVersionId(snapshot.id);
  }, [readOnly, sysElements, rawStrokes, setSavedVersions, setActiveSavedVersionId]);

  /**
   * Before a template or version replaces the canvas: the diagram on it goes
   * into the saved versions (unless it is the saved version it was opened from,
   * unchanged), so it can be brought back after later edits.
   */
  const keepDiagramAsVersion = useCallback(() => {
    if (!sysElements.length && !rawStrokes.length) return;
    const open = savedVersions.find((version) => version.id === activeSavedVersionId);
    if (
      open &&
      sameStrokeList(open.strokes, rawStrokes) &&
      encodeSystemElements(open.elements) === encodeSystemElements(sysElements)
    )
      return;
    const nextIdx = ++snapshotSeqRef.current;
    const snapshot: SystemCanvasVersionSnapshot = {
      id: `snap-v${nextIdx}-${Date.now().toString(36).slice(-4)}`,
      label: `v${nextIdx} Snapshot`,
      elements: sysElements,
      strokes: [...rawStrokes],
      createdAt: Date.now(),
    };
    setSavedVersions((prev) => [...prev, snapshot].slice(-MAX_SYSTEM_VERSIONS));
  }, [sysElements, rawStrokes, savedVersions, activeSavedVersionId, setSavedVersions]);

  const handleRestoreVersionSnapshot = useCallback(
    (snapshot: SystemCanvasVersionSnapshot) => {
      if (readOnly) return;
      keepDiagramAsVersion();
      setActiveSavedVersionId(snapshot.id);
      setSysElements([...snapshot.elements]);
      setRawStrokes([...snapshot.strokes]);
      emitChange([...snapshot.strokes], [...snapshot.elements]);
    },
    [
      readOnly,
      keepDiagramAsVersion,
      setActiveSavedVersionId,
      setSysElements,
      setRawStrokes,
      emitChange,
    ],
  );

  const handleApplyLintFix = useCallback(
    (finding: SystemArchitectureLintFinding) => {
      if (readOnly) return;
      const next = applyArchitectureLintFix(sysElements, finding);
      setSysElements(next);
      setChaosFaultIds(new Set());
      emitChange(rawStrokes, next);
    },
    [readOnly, sysElements, rawStrokes, setSysElements, setChaosFaultIds, emitChange],
  );

  const handleApplyAllLintFixes = useCallback(
    (findings: readonly SystemArchitectureLintFinding[]) => {
      if (readOnly) return;
      let next = [...sysElements];
      for (const f of findings) {
        next = applyArchitectureLintFix(next, f);
      }
      setSysElements(next);
      setChaosFaultIds(new Set());
      emitChange(rawStrokes, next);
    },
    [readOnly, sysElements, rawStrokes, setSysElements, setChaosFaultIds, emitChange],
  );

  const handleAutoLayout = useCallback(() => {
    if (readOnly || sysElements.length === 0) return;
    const next = autoLayoutSystemElements(sysElements, viewHeight);
    setSysElements(next);
    emitChange(rawStrokes, next);
  }, [readOnly, sysElements, viewHeight, rawStrokes, setSysElements, emitChange]);

  const handleInjectFault = useCallback(
    (componentQuery: string, elementIds?: readonly string[]) => {
      if (readOnly || sysElements.length === 0) return;
      const nodes = sysElements.filter((el) => el.type !== 'zone-box');
      const q = componentQuery.toLowerCase();
      const byId = elementIds?.length ? nodes.filter((el) => elementIds.includes(el.id)) : [];
      const targets = byId.length
        ? byId
        : nodes
            .filter(
              (el) =>
                el.label.length > 0 &&
                (el.label.toLowerCase().includes(q) || q.includes(el.label.toLowerCase())),
            )
            .slice(0, 1);
      if (!targets.length) return;
      setChaosFaultIds((prev) => new Set([...prev, ...targets.map((el) => el.id)]));
      setLinterOpen(true);
    },
    [readOnly, sysElements, setChaosFaultIds, setLinterOpen],
  );

  const handleStepSelectedReplicas = useCallback(() => {
    if (readOnly || !selectedElementId) return;
    const next = cycleElementReplicas(sysElements, selectedElementId);
    setSysElements(next);
    emitChange(rawStrokes, next);
  }, [readOnly, selectedElementId, sysElements, rawStrokes, setSysElements, emitChange]);

  const handleToggleSelectedLock = useCallback(() => {
    if (readOnly || !selectedElementId) return;
    const next = toggleElementLock(sysElements, selectedElementId);
    setSysElements(next);
    emitChange(rawStrokes, next);
  }, [readOnly, selectedElementId, sysElements, rawStrokes, setSysElements, emitChange]);

  const handleCycleGridMode = useCallback(() => {
    const order: SketchGridMode[] = ['dots', 'blueprint', 'iso', 'plain'];
    setGridMode((prev) => order[(order.indexOf(prev) + 1) % order.length]!);
  }, [setGridMode]);

  const handleAddPrimitive = useCallback(
    (type: SystemPrimitiveType) => {
      if (readOnly) return;
      const newElem = createCenteredElement(type, sysElements.length, viewHeight);
      const next = [...sysElements, newElem];
      setSysElements(next);
      setSelectedElementId(newElem.id);
      setSelectedStrokeIdx(null);
      setPrefsState((p) => ({ ...p, tool: 'select' }));
      emitChange(rawStrokes, next);
    },
    [
      readOnly,
      sysElements,
      viewHeight,
      rawStrokes,
      setSysElements,
      setSelectedElementId,
      setSelectedStrokeIdx,
      setPrefsState,
      emitChange,
    ],
  );

  const handlePinCapacityCard = useCallback(
    (card: PinnedCapacityCardSpec) => {
      if (readOnly) return;
      const nextElem = createPinnedCapacityElement(card, viewHeight);
      const next = [...sysElements, nextElem];
      setSysElements(next);
      setSelectedElementId(nextElem.id);
      setSelectedStrokeIdx(null);
      emitChange(rawStrokes, next);
    },
    [
      readOnly,
      sysElements,
      viewHeight,
      rawStrokes,
      setSysElements,
      setSelectedElementId,
      setSelectedStrokeIdx,
      emitChange,
    ],
  );

  const handleApplyTemplate = useCallback(
    (templateId: string, versionId?: SystemDesignTemplateVersionId) => {
      if (readOnly) return;
      const instantiated = instantiateSystemDesignTemplate(templateId, versionId);
      if (!instantiated) return;
      keepDiagramAsVersion();
      const snapshot: SystemCanvasVersionSnapshot = {
        id: `${templateId}-${instantiated.versionId}`,
        label: `${instantiated.template.name} (${instantiated.versionId.toUpperCase()})`,
        elements: instantiated.elements,
        strokes: instantiated.strokes,
        createdAt: Date.now(),
      };
      setSavedVersions((prev) =>
        [...prev.filter((v) => v.id !== snapshot.id), snapshot].slice(-MAX_SYSTEM_VERSIONS),
      );
      setActiveSavedVersionId(snapshot.id);
      setActiveTemplateId(templateId);
      setActiveTemplateVersion(instantiated.versionId);
      setChaosFaultIds(new Set());
      setSysElements(instantiated.elements);
      setRawStrokes(instantiated.strokes);
      setSelectedElementId(null);
      setSelectedStrokeIdx(null);
      setPrefsState((p) => ({ ...p, tool: 'select' }));
      emitChange(instantiated.strokes, instantiated.elements);
    },
    [
      readOnly,
      keepDiagramAsVersion,
      setSavedVersions,
      setActiveSavedVersionId,
      setActiveTemplateId,
      setActiveTemplateVersion,
      setChaosFaultIds,
      setSysElements,
      setRawStrokes,
      setSelectedElementId,
      setSelectedStrokeIdx,
      setPrefsState,
      emitChange,
    ],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      if (readOnly) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    [readOnly],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (readOnly) return;
      e.preventDefault();
      const type = e.dataTransfer.getData('application/x-idea-primitive') as SystemPrimitiveType;
      if (!isSystemPrimitiveType(type)) return;

      const svgElem = canvasWrapRef.current?.querySelector('svg');
      const rect =
        svgElem?.getBoundingClientRect() ?? canvasWrapRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;

      const pos = computeDroppedElementPosition(e.clientX, e.clientY, rect, type, viewHeight);
      const newElem = createSystemElement(type, pos.x, pos.y);
      const next = [...sysElements, newElem];
      setSysElements(next);
      setSelectedElementId(newElem.id);
      setPrefsState((p) => ({ ...p, tool: 'select' }));
      emitChange(rawStrokes, next);
    },
    [
      readOnly,
      canvasWrapRef,
      sysElements,
      viewHeight,
      rawStrokes,
      setSysElements,
      setSelectedElementId,
      setPrefsState,
      emitChange,
    ],
  );

  const handleUpdateElementNote = useCallback(
    (elementId: string, patch: SystemNodeNotePatch) => {
      if (readOnly) return;
      const next = applySystemNodeNotePatch(sysElements, elementId, patch);
      setSysElements(next);
      emitChange(rawStrokes, next, `note:${elementId}`);
    },
    [readOnly, sysElements, rawStrokes, setSysElements, emitChange],
  );

  return {
    handleSaveVersionSnapshot,
    handleRestoreVersionSnapshot,
    handleApplyLintFix,
    handleApplyAllLintFixes,
    handleAutoLayout,
    handleInjectFault,
    handleStepSelectedReplicas,
    handleToggleSelectedLock,
    handleCycleGridMode,
    handleAddPrimitive,
    handlePinCapacityCard,
    handleApplyTemplate,
    handleDragOver,
    handleDrop,
    handleUpdateElementNote,
  };
}
