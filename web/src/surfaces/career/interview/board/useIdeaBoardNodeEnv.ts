import {
  useCallback,
  useMemo,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import type { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import type { useLiveCatalog } from '@/content/catalogStore';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { sendBoardToToolkit, type BoardToolkitTool } from './boardToolkitBridge';
import type { BoardSettingsTab } from './IdeaBoardSettingsDialog';
import type { IdeaNote } from './ideaBoardDocument';
import type { Point, Rect } from './ideaBoardGeometry';
import { hasBoardEditAccess } from './ideaBoardPresets';
import { noteSize } from './ideaBoardSurfaceModel';
import { problemHasDoodles } from './ideaDoodleRegistry';
import type { IdeaNodeBodyProps, IdeaNodeEnv } from './ideaNodeTypes';
import {
  importedProblemIds,
  importProblemBlueprint,
  removeImportedProblem,
} from './problemBoardImport';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { useIdeaBoardPlacement } from './useIdeaBoardPlacement';
import type { useIdeaBoardRun } from './useIdeaBoardRun';
import { candidatePolicy, withoutRoomHints, type useBoardViewer } from './ideaBoardViewer';

export function useIdeaBoardNodeEnv({
  board,
  boardRef,
  catalog,
  collab,
  viewer,
  peers,
  allNotesById,
  inlineEditId,
  selectedId,
  farOut,
  presentingRef,
  run,
  centerWorld,
  reveal,
  notify,
  selectNote,
  selectNotes,
  addLinkedCards,
  setSelectedId,
  setMulti,
  setChromePopover,
  setSettingsTab,
  setEditingId,
  setInlineEditId,
  onOpenTool,
  onSwitchToTools,
}: {
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  catalog: ReturnType<typeof useLiveCatalog>;
  collab: ReturnType<typeof useCanvasCollab>;
  viewer: ReturnType<typeof useBoardViewer>;
  peers: readonly { id: string; name?: string | undefined }[];
  allNotesById: ReadonlyMap<string, IdeaNote>;
  inlineEditId: string | null;
  selectedId: { id: string; kind: 'note' | 'section' } | null;
  farOut: boolean;
  presentingRef: MutableRefObject<boolean>;
  run: ReturnType<typeof useIdeaBoardRun>;
  centerWorld: () => Point;
  reveal: (origin: Point, size: { width: number; height: number }) => void;
  notify: (message: string) => void;
  selectNote: (id: string) => void;
  selectNotes: (ids: string[]) => void;
  addLinkedCards: ReturnType<typeof useIdeaBoardPlacement>['addLinkedCards'];
  setSelectedId: Dispatch<SetStateAction<{ id: string; kind: 'note' | 'section' } | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setChromePopover: Dispatch<SetStateAction<'share' | null>>;
  setSettingsTab: Dispatch<SetStateAction<BoardSettingsTab | null>>;
  setEditingId: Dispatch<SetStateAction<string | null>>;
  setInlineEditId: Dispatch<SetStateAction<string | null>>;
  onOpenTool?: ((tool: BoardToolkitTool, options?: { fullView?: boolean }) => void) | undefined;
  onSwitchToTools?: (() => void) | undefined;
}) {
  const inspectNote = (id: string) => {
    setSelectedId({ id, kind: 'note' });
    setMulti([]);
    setChromePopover(null);
    setSettingsTab('card');
  };

  const activityAtRef = useRef(new Map<string, number>());
  const scratchEnabled = useFeatureFlag('scratch');
  const roomsStudioEnabled = useFeatureFlag('rooms_studio');
  const similarProblemsEnabled = useFeatureFlag('similar_problems');
  const doodlesEnabled = useFeatureFlag('scribble_explainers');
  const importedProblemSetIds = useMemo(
    () => importedProblemIds({ allNotes: board.allNotes, allSections: board.allSections }),
    [board.allNotes, board.allSections],
  );

  const importProblem = async (id: string): Promise<boolean> => {
    const item = catalog.getItem(id);
    if (!hasBoardEditAccess(board) || !item || item.kind !== 'problem') {
      notify('This problem is not available to import');
      return false;
    }
    const targetDoc = board.doc;
    try {
      const [doodle, { sharedProblemCanvasBlueprint }] = await Promise.all([
        doodlesEnabled ? problemHasDoodles(id, runtime) : false,
        import('./problemCanvasBlueprint'),
      ]);
      if (boardRef.current.doc !== targetDoc || !hasBoardEditAccess(boardRef.current)) return false;
      const blueprint = sharedProblemCanvasBlueprint(item, {
        doodle,
        similar: similarProblemsEnabled,
      });
      const applied = importProblemBlueprint(boardRef.current, id, blueprint, centerWorld());
      if (applied.refused || applied.shortfall) {
        notify(applied.refused ?? applied.shortfall ?? 'Could not import the problem');
        return false;
      }
      if (applied.bounds) requestAnimationFrame(() => reveal(applied.bounds!, applied.bounds!));
      notify(`Imported ${item.title} with ${applied.noteIds.length} study cards`);
      return true;
    } catch {
      notify('Could not load this problem’s study cards');
      return false;
    }
  };

  const removeProblemImport = (id: string) => {
    if (removeImportedProblem(boardRef.current, id))
      notify('Removed the imported problem and its study cards');
  };

  const runtime = useAppRuntime();
  const envImplRef = useRef<IdeaNodeEnv | null>(null);
  envImplRef.current = {
    runtime,
    board: () => boardRef.current,
    scratchEnabled: () => scratchEnabled,
    roomsStudioEnabled: () => roomsStudioEnabled,
    similarProblemsEnabled: () => similarProblemsEnabled,
    doodlesEnabled: () => doodlesEnabled,
    selfName: () => collab.self?.name || (boardRef.current.isSolo ? 'Me' : ''),
    selfId: () => collab.self?.id || '',
    role: () => viewer.role,
    candidatePolicy: () => viewer.policy,
    reportActivity: (kind, id) => {
      if (viewer.role !== 'guest') return;
      const key = `${kind}:${id ?? ''}`;
      const now = Date.now();
      if (now - (activityAtRef.current.get(key) ?? 0) < 5000) return;
      activityAtRef.current.set(key, now);
      collab.broadcastCandidateActivity(kind, id);
    },
    peers: () => peers.map((peer) => ({ id: peer.id, name: peer.name || 'Teammate' })),
    select: (id) => selectNote(id),
    openEditor: (id) => {
      if (!presentingRef.current) setEditingId(id);
    },
    inspect: inspectNote,
    pages: () => boardRef.current.pages,
    activePage: () => boardRef.current.activePage,
    moveToPage: (id, page) => {
      const current = boardRef.current;
      current.checkpoint();
      if (current.moveToPage({ notes: [id] }, page))
        notify(`Moved to ${current.pages.find((entry) => entry.id === page)?.title ?? 'the page'}`);
    },
    openSettings: (id) => {
      selectNotes([id]);
      setChromePopover(null);
      setSettingsTab('card');
    },
    addLinked: (fromId, preset, options) =>
      addLinkedCards(fromId, [{ preset, label: options?.label }], options?.side ?? 'right', {
        direction: options?.direction,
        style: options?.style,
      })[0],
    addLinkedMany: (fromId, presets, side = 'right') => addLinkedCards(fromId, presets, side),
    sendToToolkit: (request, confirmation) => {
      let problem: string | null = null;
      const handled = sendBoardToToolkit({
        ...request,
        onError: (message) => {
          problem = message;
          request.onError?.(message);
        },
      });
      notify(
        problem ??
          (handled
            ? (confirmation ?? 'Sent to Session tools')
            : 'Session tools are not available on this board'),
      );
    },
    openTool: (tool, options) => {
      if (onOpenTool) onOpenTool(tool, options);
      else onSwitchToTools?.();
    },
    notify,
    reveal: (id) => {
      const note = boardRef.current.notes.find((item) => item.id === id);
      if (note) reveal({ x: note.x, y: note.y }, noteSize(note));
    },
    revealArea: (area: Rect) => reveal(area, area),
    run: {
      start: (fromId) => run.start(fromId),
      toggleMute: (id) => run.toggleMute(id),
      isMuted: (id) => run.mutedIds.has(id),
      minutesFor: (id) => run.minutesFor(id),
      setMinutes: (id, minutes) => run.setMinutes(id, minutes),
    },
  };
  const nodeEnv = useMemo(
    () =>
      new Proxy({} as IdeaNodeEnv, {
        get: (_target, key) => envImplRef.current?.[key as keyof IdeaNodeEnv],
      }),
    [],
  );
  const hideRoomNames = candidatePolicy(nodeEnv).hideHints;
  const viewerBoard = useMemo(
    (): IdeaBoardApi =>
      hideRoomNames
        ? ({
            ...board,
            notes: withoutRoomHints(board.notes),
            allNotes: withoutRoomHints(board.allNotes),
            exportable: { ...board.exportable, notes: withoutRoomHints(board.exportable.notes) },
          } as IdeaBoardApi)
        : board,
    [board, hideRoomNames],
  );
  const titleOf = useCallback(
    (id: string) => {
      const note = allNotesById.get(id);
      if (hideRoomNames && note?.kind === 'room') return 'Memory room';
      return note?.title || 'Untitled';
    },
    [allNotesById, hideRoomNames],
  );
  const nodeBodyProps = useCallback(
    (note: IdeaNote): IdeaNodeBodyProps => ({
      note,
      board,
      env: nodeEnv,
      editing: inlineEditId === note.id,
      setEditing: (next) => {
        setSelectedId({ id: note.id, kind: 'note' });
        setInlineEditId(next ? note.id : null);
      },
      selected: selectedId?.kind === 'note' && selectedId.id === note.id,
      far: farOut,
    }),
    [board, nodeEnv, inlineEditId, selectedId, farOut, setSelectedId, setInlineEditId],
  );

  return {
    importedProblemSetIds,
    importProblem,
    removeProblemImport,
    nodeEnv,
    hideRoomNames,
    viewerBoard,
    titleOf,
    nodeBodyProps,
  };
}
