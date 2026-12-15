import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { isPersistableMemoryScene, MEMORY_SCENE_MAX_SHAPES } from '@/lib/memory/memoryScene';
import { useMemorySceneCardCreatorDrag } from './memorySceneCardCreatorDrag';
import {
  clampToScene,
  materializeTemplate,
  pushHistory,
  sceneDraft,
  shapeKeyMovement,
  shapeLabel,
  unshiftFuture,
  withShapes,
  type MemorySceneTemplate,
} from './memorySceneCardCreatorModel';
import {
  clearStudioMemoryScene,
  type MemorySceneColorId,
  type MemorySceneShape,
  type MemorySceneShapeKind,
  type StudioMemorySceneDraft,
  useStudioMemoryScene,
} from './studioMemorySceneState';
import {
  dropUnsavedMemorySceneDraft,
  GUEST_DRAFT_SCOPE,
  keepUnsavedMemorySceneDraft,
  readUnsavedMemorySceneDraft,
} from './memorySceneUnsavedDrafts';

const EMPTY_CLEARED_SCENE: StudioMemorySceneDraft = {
  title: '',
  note: '',
  background: 'grid',
  templateId: 'custom',
  shapes: [],
};

/**
 * The scene editor's state: the persisted card, the working draft, undo/redo
 * history, selection, the status line, and every edit the toolbar and canvas make.
 */
export function useMemorySceneCardCreatorEditor(
  problemId: string,
  starter: MemorySceneTemplate,
  /** Whose unsaved drafts this editor keeps and restores: the account id, or guest. */
  draftScope: string = GUEST_DRAFT_SCOPE,
) {
  const [persisted, setPersisted] = useStudioMemoryScene(problemId);
  const userClearedRef = useRef(false);
  const skipInitialResetRef = useRef(false);
  const initialScene = useMemo(() => {
    if (persisted.updatedAt > 0) {
      userClearedRef.current = false;
      return sceneDraft(persisted);
    }
    // After the learner clears a saved scene, keep an empty custom canvas — do not
    // rematerialize the starter template (that also wiped undo history via the effect).
    if (userClearedRef.current) return sceneDraft(EMPTY_CLEARED_SCENE);
    return materializeTemplate(starter);
  }, [persisted, starter]);
  // An editor that reopens on a problem with an unsaved draft picks it up where
  // the learner left it, undo history included.
  const [restored] = useState(() => readUnsavedMemorySceneDraft(draftScope, problemId));
  const [scene, setScene] = useState<StudioMemorySceneDraft>(() =>
    restored ? sceneDraft(restored.scene) : initialScene,
  );
  const [history, setHistory] = useState<StudioMemorySceneDraft[]>(() => [
    ...(restored?.history ?? []),
  ]);
  const [future, setFuture] = useState<StudioMemorySceneDraft[]>(() => [
    ...(restored?.future ?? []),
  ]);
  /**
   * Whose draft is on the canvas (account and problem). It trails the props for
   * one commit on a switch, so the outgoing draft is never filed under the
   * incoming problem or account.
   */
  const ownerKey = `${draftScope}\u0000${problemId}`;
  const draftOwnerRef = useRef(ownerKey);
  const restoredOnMountRef = useRef(!!restored);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const sceneRef = useRef(scene);
  const addCounter = useRef(0);
  /** Coalesce key of the last commit, so a run of keystrokes shares one undo step. */
  const lastCommitKey = useRef<string | null>(null);

  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);

  const drag = useMemorySceneCardCreatorDrag({
    scene,
    sceneRef,
    lastCommitKey,
    setScene,
    setHistory,
    setFuture,
    setSelectedId,
    setStatus,
  });

  useEffect(() => {
    userClearedRef.current = false;
    skipInitialResetRef.current = false;
  }, [problemId]);

  const selected = scene.shapes.find(({ id }) => id === selectedId);
  // The saved side only changes when a save lands; re-serialising it on every drag
  // frame and keystroke was pure waste.
  const savedJson = useMemo(() => JSON.stringify(sceneDraft(persisted)), [persisted]);
  // `scene` is replaced by identity on every edit, so this memo is exact — and it
  // stops the live side being re-serialised on every drag frame too.
  const sceneJson = useMemo(() => JSON.stringify(scene), [scene]);
  const dirty = persisted.updatedAt === 0 || sceneJson !== savedJson;
  const hasScene = isPersistableMemoryScene(persisted);

  // Keep every edit that is not saved yet, so the draft survives this editor
  // unmounting. Runs before the reset below, which takes over on a switch.
  useEffect(() => {
    if (draftOwnerRef.current !== ownerKey) return;
    if (dirty && history.length > 0) {
      keepUnsavedMemorySceneDraft(draftScope, problemId, { scene, history, future });
    } else {
      dropUnsavedMemorySceneDraft(draftScope, problemId);
    }
  }, [dirty, draftScope, future, history, ownerKey, problemId, scene]);

  // A new problem, a changed saved scene, or a new account: start from the
  // unsaved draft when there is one, else from the saved scene or the starter.
  useEffect(() => {
    draftOwnerRef.current = ownerKey;
    if (restoredOnMountRef.current) {
      restoredOnMountRef.current = false;
      return;
    }
    if (skipInitialResetRef.current) {
      skipInitialResetRef.current = false;
      return;
    }
    const kept = readUnsavedMemorySceneDraft(draftScope, problemId);
    setScene(sceneDraft(kept?.scene ?? initialScene));
    setHistory([...(kept?.history ?? [])]);
    setFuture([...(kept?.future ?? [])]);
    setSelectedId(null);
    lastCommitKey.current = null;
  }, [draftScope, initialScene, ownerKey, problemId]);

  useEffect(() => {
    setStatus('');
  }, [problemId]);

  /**
   * `coalesceKey` groups a run of edits into one undo step. Text fields fire
   * `onChange` per keystroke, and pushing each one made undo walk back through
   * the title one character at a time instead of reverting the edit.
   */
  const commit = (next: StudioMemorySceneDraft, coalesceKey?: string) => {
    if (JSON.stringify(next) === JSON.stringify(scene)) return;
    // Consecutive edits under the same key reuse the entry already holding the
    // pre-edit scene, so only the first keystroke of a run costs a history slot.
    if (!coalesceKey || coalesceKey !== lastCommitKey.current) {
      setHistory((current) => pushHistory(current, sceneDraft(scene)));
    }
    lastCommitKey.current = coalesceKey ?? null;
    setFuture([]);
    setScene(next);
    setStatus('');
  };

  const applyTemplate = (template: MemorySceneTemplate) => {
    commit(materializeTemplate(template));
    setSelectedId(null);
    setStatus(`${template.title} template loaded. Every piece is editable.`);
  };

  const addShape = (kind: MemorySceneShapeKind, color: MemorySceneColorId) => {
    if (scene.shapes.length >= MEMORY_SCENE_MAX_SHAPES) return;
    addCounter.current += 1;
    const nextShape: MemorySceneShape = {
      id: `custom-${Date.now().toString(36)}-${addCounter.current}`,
      kind,
      x: 288 + (addCounter.current % 3) * 32,
      y: 154 + (addCounter.current % 2) * 36,
      scale: kind === 'label' ? 1.1 : 1,
      rotation: 0,
      color,
      ...(kind === 'label' ? { text: 'REMEMBER' } : {}),
    };
    commit(withShapes(scene, [...scene.shapes, nextShape]));
    setSelectedId(nextShape.id);
    setStatus(`${shapeLabel(kind)} added to the canvas.`);
  };

  const updateSelected = (patch: Partial<MemorySceneShape>, coalesceKey?: string) => {
    if (!selectedId) return;
    commit(
      withShapes(
        scene,
        scene.shapes.map((shape) => (shape.id === selectedId ? { ...shape, ...patch } : shape)),
      ),
      coalesceKey,
    );
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    commit(
      withShapes(
        scene,
        scene.shapes.filter(({ id }) => id !== selectedId),
      ),
    );
    setSelectedId(null);
    setStatus('Piece removed.');
  };

  const duplicateSelected = () => {
    // Saving keeps only the first MEMORY_SCENE_MAX_SHAPES pieces, so a copy past the
    // cap would vanish on save and leave the scene dirty forever.
    if (!selected || scene.shapes.length >= MEMORY_SCENE_MAX_SHAPES) return;
    addCounter.current += 1;
    const copy: MemorySceneShape = {
      ...selected,
      id: `copy-${Date.now().toString(36)}-${addCounter.current}`,
      ...clampToScene(selected.x + 28, selected.y + 28),
    };
    commit(withShapes(scene, [...scene.shapes, copy]));
    setSelectedId(copy.id);
    setStatus(`${shapeLabel(copy.kind)} duplicated.`);
  };

  const bringSelectedForward = () => {
    if (!selected) return;
    commit(withShapes(scene, [...scene.shapes.filter(({ id }) => id !== selected.id), selected]));
    setStatus(`${shapeLabel(selected.kind)} brought to the front.`);
  };

  const setBackground = (background: StudioMemorySceneDraft['background']) => {
    commit({ ...scene, templateId: 'custom', background });
  };

  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((current) => current.slice(0, -1));
    setFuture((current) => unshiftFuture(current, sceneDraft(scene)));
    setScene(sceneDraft(previous));
    setSelectedId(null);
    lastCommitKey.current = null;
    setStatus('Undid the last scene change.');
  };

  const redo = () => {
    const next = future[0];
    if (!next) return;
    setFuture((current) => current.slice(1));
    setHistory((current) => pushHistory(current, sceneDraft(scene)));
    setScene(sceneDraft(next));
    setSelectedId(null);
    lastCommitKey.current = null;
    setStatus('Redid the scene change.');
  };

  const handleShapeKeyDown = (event: KeyboardEvent<SVGGElement>, shape: MemorySceneShape) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      setSelectedId(shape.id);
      setStatus('Piece selected.');
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      setSelectedId(shape.id);
      commit(
        withShapes(
          scene,
          scene.shapes.filter(({ id }) => id !== shape.id),
        ),
      );
      setStatus('Piece removed.');
      return;
    }
    const movement = shapeKeyMovement(event.key, event.shiftKey);
    if (!movement) return;
    event.preventDefault();
    setSelectedId(shape.id);
    commit(
      withShapes(
        scene,
        scene.shapes.map((candidate) =>
          candidate.id === shape.id
            ? { ...candidate, ...clampToScene(candidate.x + movement.x, candidate.y + movement.y) }
            : candidate,
        ),
      ),
    );
  };

  /** Empties the canvas; a saved scene is also cleared from this device. */
  const clearCanvas = () => {
    const hadShapes = scene.shapes.length > 0;
    commit(withShapes(scene, []));
    if (!hadShapes && hasScene && persisted.shapes.length > 0) {
      setHistory((current) => pushHistory(current, sceneDraft(persisted)));
      lastCommitKey.current = null;
      setFuture([]);
    }
    setSelectedId(null);
    if (hasScene) {
      userClearedRef.current = true;
      skipInitialResetRef.current = true;
      clearStudioMemoryScene(problemId);
      setStatus('Scene cleared on this device.');
    } else {
      setStatus('Canvas cleared. Undo is available.');
    }
  };

  /** Forget the unsaved draft: the learner chose to discard it. */
  const discardDraft = () => dropUnsavedMemorySceneDraft(draftScope, problemId);

  return {
    persisted,
    setPersisted,
    discardDraft,
    scene,
    canUndo: history.length > 0,
    canRedo: future.length > 0,
    selectedId,
    setSelectedId,
    selected,
    status,
    setStatus,
    dirty,
    hasScene,
    ...drag,
    commit,
    applyTemplate,
    addShape,
    updateSelected,
    deleteSelected,
    duplicateSelected,
    bringSelectedForward,
    setBackground,
    undo,
    redo,
    handleShapeKeyDown,
    clearCanvas,
  };
}
