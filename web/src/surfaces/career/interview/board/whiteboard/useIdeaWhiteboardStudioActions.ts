import { useCallback, type Dispatch, type RefObject, type SetStateAction } from 'react';
import {
  createSystemElement,
  encodeSystemVersions,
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
  alignSystemElements,
  applyArchitectureLintFix,
  autoLayoutSystemElements,
  type SketchGridMode,
  type SystemAlignMode,
  type SystemArchitectureLintFinding,
} from '../SystemDesignStudioTools';
import type { IdeaNodeBodyProps } from '../ideaNodeTypes';
import { EMPTY_SET } from './WhiteboardChrome';
import {
  applySystemNodeNotePatch,
  computeDroppedElementPosition,
  createCenteredElement,
  createPinnedCapacityElement,
  cycleElementReplicas,
  toggleElementLock,
} from './whiteboardSystemActions';

export function useIdeaWhiteboardStudioActions({
  noteId,
  board,
  env,
  viewHeight,
  canvasWrapRef,
  sysElements,
  activeStrokeStrings,
  savedVersions,
  selectedElementId,
  selectedElementIds,
  commitSysElements,
  commitNextStrokes,
  setOptimisticSysVersionsRaw,
  setActiveSavedVersionId,
  setActiveTemplateId,
  setActiveTemplateVersion,
  setChaosFaultIds,
  setLinterOpen,
  setGridMode,
  setSelectedElementId,
  setSelectedElementIds,
  setSelectedStrokeIndices,
}: {
  noteId: string;
  board: IdeaNodeBodyProps['board'];
  env: IdeaNodeBodyProps['env'];
  viewHeight: number;
  canvasWrapRef: RefObject<HTMLDivElement | null>;
  sysElements: readonly SystemDesignElement[];
  activeStrokeStrings: readonly string[];
  savedVersions: readonly SystemCanvasVersionSnapshot[];
  selectedElementId: string | null;
  selectedElementIds: ReadonlySet<string>;
  commitSysElements: (next: readonly SystemDesignElement[]) => void;
  commitNextStrokes: (nextEncoded: string[]) => void;
  setOptimisticSysVersionsRaw: Dispatch<SetStateAction<string | null | undefined>>;
  setActiveSavedVersionId: Dispatch<SetStateAction<string | null>>;
  setActiveTemplateId: Dispatch<SetStateAction<string | null>>;
  setActiveTemplateVersion: Dispatch<SetStateAction<SystemDesignTemplateVersionId>>;
  setChaosFaultIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setLinterOpen: Dispatch<SetStateAction<boolean>>;
  setGridMode: Dispatch<SetStateAction<SketchGridMode>>;
  setSelectedElementId: Dispatch<SetStateAction<string | null>>;
  setSelectedElementIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setSelectedStrokeIndices: Dispatch<SetStateAction<ReadonlySet<number>>>;
}) {
  const handleUpdateElementNote = useCallback(
    (elementId: string, patch: SystemNodeNotePatch) => {
      if (!board.canEdit) return;
      const next = applySystemNodeNotePatch(sysElements, elementId, patch);
      commitSysElements(next);
    },
    [board.canEdit, sysElements, commitSysElements],
  );

  const handleSaveVersionSnapshot = useCallback(() => {
    if (!board.canEdit) return;
    const nextIdx = savedVersions.length + 1;
    const snapshot: SystemCanvasVersionSnapshot = {
      id: `snap-v${nextIdx}-${Date.now().toString(36).slice(-4)}`,
      label: `v${nextIdx} Snapshot`,
      elements: [...sysElements],
      strokes: [...activeStrokeStrings],
      createdAt: Date.now(),
    };
    const nextVersions = [...savedVersions, snapshot].slice(-MAX_SYSTEM_VERSIONS);
    const encoded = encodeSystemVersions(nextVersions);
    // Not even this snapshot fits: writing null would delete every saved version.
    if (encoded === null) {
      env.notify('This snapshot is too large to save — erase some strokes first');
      return;
    }
    setOptimisticSysVersionsRaw(encoded);
    setActiveSavedVersionId(snapshot.id);
    board.setNoteMeta(noteId, { sysVersions: encoded });
    board.checkpoint();
    env.notify(`Saved architecture snapshot ${snapshot.label}`);
  }, [
    activeStrokeStrings,
    board,
    env,
    noteId,
    savedVersions,
    setActiveSavedVersionId,
    setOptimisticSysVersionsRaw,
    sysElements,
  ]);

  const handleRestoreVersionSnapshot = useCallback(
    (snapshot: SystemCanvasVersionSnapshot) => {
      if (!board.canEdit) return;
      setActiveSavedVersionId(snapshot.id);
      commitSysElements(snapshot.elements);
      commitNextStrokes([...snapshot.strokes]);
      env.notify(`Restored ${snapshot.label}`);
    },
    [board.canEdit, commitNextStrokes, commitSysElements, env, setActiveSavedVersionId],
  );

  const handleApplyLintFix = useCallback(
    (finding: SystemArchitectureLintFinding) => {
      if (!board.canEdit) return;
      const next = applyArchitectureLintFix(sysElements, finding);
      commitSysElements(next);
      setChaosFaultIds(new Set());
      env.notify(`Applied architecture fix: ${finding.fixLabel}`);
    },
    [board.canEdit, commitSysElements, env, setChaosFaultIds, sysElements],
  );

  const handleApplyAllLintFixes = useCallback(
    (findings: readonly SystemArchitectureLintFinding[]) => {
      if (!board.canEdit) return;
      let next = [...sysElements];
      for (const f of findings) {
        next = applyArchitectureLintFix(next, f);
      }
      commitSysElements(next);
      setChaosFaultIds(new Set());
      env.notify(`Resolved ${findings.length} architectural findings`);
    },
    [board.canEdit, commitSysElements, env, setChaosFaultIds, sysElements],
  );

  const handleAutoLayout = useCallback(() => {
    if (!board.canEdit || sysElements.length === 0) return;
    const next = autoLayoutSystemElements(sysElements, viewHeight);
    commitSysElements(next);
    env.notify('Organized components into Edge → Gateway → Compute → Storage tiers');
  }, [board.canEdit, commitSysElements, env, sysElements, viewHeight]);

  const handleAlignSelected = useCallback(
    (mode: SystemAlignMode) => {
      if (!board.canEdit || selectedElementIds.size < 2) return;
      const next = alignSystemElements(sysElements, selectedElementIds, mode);
      commitSysElements(next);
    },
    [board.canEdit, commitSysElements, selectedElementIds, sysElements],
  );

  const handleInjectFault = useCallback(
    (componentQuery: string, elementIds?: readonly string[]) => {
      if (!board.canEdit || sysElements.length === 0) return;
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
      env.notify(`Injected chaos fault into ${targets.map((el) => el.label).join(', ')}`);
    },
    [board.canEdit, env, setChaosFaultIds, setLinterOpen, sysElements],
  );

  const handleStepSelectedReplicas = useCallback(() => {
    if (!board.canEdit || !selectedElementId) return;
    const next = cycleElementReplicas(sysElements, selectedElementId);
    commitSysElements(next);
  }, [board.canEdit, commitSysElements, selectedElementId, sysElements]);

  const handleToggleSelectedLock = useCallback(() => {
    if (!board.canEdit || !selectedElementId) return;
    const next = toggleElementLock(sysElements, selectedElementId);
    commitSysElements(next);
  }, [board.canEdit, commitSysElements, selectedElementId, sysElements]);

  const handleCycleGridMode = useCallback(() => {
    const order: SketchGridMode[] = ['dots', 'blueprint', 'iso', 'plain'];
    setGridMode((prev) => {
      const next = order[(order.indexOf(prev) + 1) % order.length]!;
      if (board.canEdit) {
        board.setNoteMeta(noteId, { grid: next !== 'plain' });
      }
      return next;
    });
  }, [board, noteId, setGridMode]);

  const handleAddPrimitive = useCallback(
    (type: SystemPrimitiveType) => {
      if (!board.canEdit) return;
      const newElem = createCenteredElement(type, sysElements.length, viewHeight);
      const next = [...sysElements, newElem];
      commitSysElements(next);
      setSelectedElementId(newElem.id);
      setSelectedElementIds(new Set([newElem.id]));
      setSelectedStrokeIndices(EMPTY_SET);
    },
    [
      board.canEdit,
      commitSysElements,
      setSelectedElementId,
      setSelectedElementIds,
      setSelectedStrokeIndices,
      sysElements,
      viewHeight,
    ],
  );

  const handlePinCapacityCard = useCallback(
    (card: PinnedCapacityCardSpec) => {
      if (!board.canEdit) return;
      const nextElem = createPinnedCapacityElement(card, viewHeight);
      const next = [...sysElements, nextElem];
      commitSysElements(next);
      setSelectedElementId(nextElem.id);
      setSelectedElementIds(new Set([nextElem.id]));
      setSelectedStrokeIndices(EMPTY_SET);
    },
    [
      board.canEdit,
      commitSysElements,
      setSelectedElementId,
      setSelectedElementIds,
      setSelectedStrokeIndices,
      sysElements,
      viewHeight,
    ],
  );

  const handleApplyTemplate = useCallback(
    (templateId: string, versionId?: SystemDesignTemplateVersionId) => {
      if (!board.canEdit) return;
      const instance = instantiateSystemDesignTemplate(templateId, versionId);
      if (!instance) return;
      const snapshot: SystemCanvasVersionSnapshot = {
        id: `${templateId}-${instance.versionId}`,
        label: `${instance.template.name} (${instance.versionId.toUpperCase()})`,
        elements: instance.elements,
        strokes: instance.strokes,
        createdAt: Date.now(),
      };
      const nextVersions = [...savedVersions.filter((v) => v.id !== snapshot.id), snapshot].slice(
        -MAX_SYSTEM_VERSIONS,
      );
      const encodedVers = encodeSystemVersions(nextVersions);
      if (encodedVers !== null) {
        setOptimisticSysVersionsRaw(encodedVers);
        setActiveSavedVersionId(snapshot.id);
        board.setNoteMeta(noteId, {
          sysVersions: encodedVers,
        });
      }
      setActiveTemplateId(templateId);
      setActiveTemplateVersion(instance.versionId);
      setChaosFaultIds(new Set());
      commitSysElements(instance.elements);
      commitNextStrokes(instance.strokes);
      setSelectedElementId(null);
      setSelectedElementIds(new Set());
      setSelectedStrokeIndices(EMPTY_SET);
      env.notify(
        `Loaded ${instance.template.name} (${instance.versionId.toUpperCase()}) architecture template`,
      );
    },
    [
      board,
      commitNextStrokes,
      commitSysElements,
      env,
      noteId,
      savedVersions,
      setActiveSavedVersionId,
      setActiveTemplateId,
      setActiveTemplateVersion,
      setChaosFaultIds,
      setOptimisticSysVersionsRaw,
      setSelectedElementId,
      setSelectedElementIds,
      setSelectedStrokeIndices,
    ],
  );

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      if (!board.canEdit) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    },
    [board.canEdit],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      if (!board.canEdit) return;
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
      commitSysElements(next);
      setSelectedElementId(newElem.id);
      setSelectedStrokeIndices(EMPTY_SET);
    },
    [
      board.canEdit,
      canvasWrapRef,
      commitSysElements,
      setSelectedElementId,
      setSelectedStrokeIndices,
      sysElements,
      viewHeight,
    ],
  );

  return {
    handleUpdateElementNote,
    handleSaveVersionSnapshot,
    handleRestoreVersionSnapshot,
    handleApplyLintFix,
    handleApplyAllLintFixes,
    handleAutoLayout,
    handleAlignSelected,
    handleInjectFault,
    handleStepSelectedReplicas,
    handleToggleSelectedLock,
    handleCycleGridMode,
    handleAddPrimitive,
    handlePinCapacityCard,
    handleApplyTemplate,
    handleDragOver,
    handleDrop,
  };
}
