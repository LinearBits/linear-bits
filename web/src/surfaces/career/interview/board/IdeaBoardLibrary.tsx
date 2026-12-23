import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindowIcon,
  BookOpenTextIcon,
  DoorOpenIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { searchSimulators } from '@/surfaces/learning/article-studio/simulatorStack';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { SCENE_DND_KEY } from '@/lib/dnd/problemDnD';
import { readStudyBoard, studyBoardMaps, type StudyProblem } from '../study/studyBoardDocument';
import type { IdeaNotePreset } from './ideaBoardDocument';
import { IdeaAppEntityResults } from './IdeaAppEntityResults';
import { NEEDS_EDIT_ACCESS } from './ideaBoardPresets';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { preloadNodeKinds } from './ideaNodeLoader';

export type IdeaLibraryTab = 'problem' | 'room' | 'simulator' | 'app';

type RoomOption = { id: string; title: string; palaceId: string; palaceName: string };

const SEARCH_LABEL: Readonly<Record<IdeaLibraryTab, string>> = {
  problem: 'Find a problem to import',
  room: 'Find a room',
  simulator: 'Search the simulator stack',
  app: 'Search the app',
};

export function IdeaBoardLibrary({
  initialTab,
  onChoose,
  onImportProblem,
  onRemoveProblem,
  importedProblemIds = [],
  onClose,
  canEdit = true,
}: {
  initialTab: IdeaLibraryTab;
  onChoose: (preset: IdeaNotePreset) => void;
  onImportProblem: (id: string) => Promise<boolean>;
  onRemoveProblem: (id: string) => void;
  importedProblemIds?: readonly string[] | undefined;
  onClose: () => void;
  /** Whether this viewer may add cards (`hasBoardEditAccess(board)`); browse-only when false. */
  canEdit?: boolean | undefined;
}) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const catalog = useLiveCatalog();
  const { doc, synced, mode } = useYjsCollab();
  const [sharedProblems, setSharedProblems] = useState<StudyProblem[]>([]);
  const [tab, setTab] = useState(initialTab);
  const [query, setQuery] = useState('');
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const requestedRooms = useRef(false);
  // The cards this tab adds: load their code while the learner picks.
  useEffect(() => void preloadNodeKinds([tab], runtime), [runtime, tab]);

  useEffect(() => {
    if (collab.session.boardPurpose !== 'study' || !doc || !synced || mode !== 'transport') return;
    const maps = studyBoardMaps(doc);
    const refresh = () => setSharedProblems(readStudyBoard(doc).problems);
    refresh();
    maps.problems.observe(refresh);
    maps.progress.observe(refresh);
    return () => {
      maps.problems.unobserve(refresh);
      maps.progress.unobserve(refresh);
    };
  }, [collab.session.boardPurpose, doc, synced, mode]);

  useEffect(() => {
    if (tab !== 'room' || rooms.length || requestedRooms.current) return;
    requestedRooms.current = true;
    setLoadingRooms(true);
    import('@linearbits/rooms-3d/rooms')
      .then(({ PALACES }) => {
        setRooms(
          PALACES.flatMap((palace) =>
            palace.rooms.map((room) => ({
              id: room.id,
              title: room.title,
              palaceId: palace.id,
              palaceName: palace.name,
            })),
          ),
        );
        setLoadingRooms(false);
      })
      .catch(() => {
        requestedRooms.current = false;
        setLoadingRooms(false);
      });
  }, [tab, rooms.length]);

  const choose = (preset: IdeaNotePreset) => {
    if (canEdit) onChoose(preset);
  };
  const imported = new Set(importedProblemIds);
  const toggleProblem = async (id: string) => {
    if (!canEdit || busyId) return;
    if (imported.has(id)) {
      onRemoveProblem(id);
      return;
    }
    setBusyId(id);
    try {
      await onImportProblem(id);
    } finally {
      setBusyId(null);
    }
  };
  const needle = query.trim().toLocaleLowerCase();
  const problemOptions = useMemo(() => {
    const shared = collab.session.boardPurpose === 'study' ? sharedProblems : [];
    const sharedIds = new Set(shared.map((item) => item.id));
    const catalogMatches = catalog.items.filter(
      (item) =>
        item.kind === 'problem' &&
        !sharedIds.has(item.id) &&
        (!needle || `${item.title} ${item.tags.join(' ')}`.toLocaleLowerCase().includes(needle)),
    );
    return [
      ...shared
        .filter((item) => !needle || item.title.toLocaleLowerCase().includes(needle))
        .map((item) => ({ id: item.id, title: item.title, detail: `Shared · ${item.difficulty}` })),
      ...catalogMatches.map((item) => ({
        id: item.id,
        title: item.title,
        detail: item.tags.slice(0, 2).join(' · '),
      })),
    ].slice(0, 12);
  }, [catalog.items, collab.session.boardPurpose, needle, sharedProblems]);
  const roomOptions = useMemo(
    () =>
      rooms
        .filter(
          (room) =>
            !needle || `${room.title} ${room.palaceName}`.toLocaleLowerCase().includes(needle),
        )
        .slice(0, 12),
    [rooms, needle],
  );
  const simulatorOptions = useMemo(() => searchSimulators(needle), [needle]);

  return (
    <aside
      className="idea-board__drawer"
      aria-label="Learning library"
      // The search box has focus when the drawer opens, and the board ignores
      // keys typed into fields: Escape is the drawer's to answer.
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="idea-board__drawer-head">
        <div>
          <small>Bring learning into the room</small>
          <h2>Library</h2>
        </div>
        <button tabIndex={0} type="button" onClick={onClose} aria-label="Close library">
          <XIcon size={16} />
        </button>
      </div>
      <div className="idea-board__drawer-tabs" role="group" aria-label="Library type">
        <button
          tabIndex={0}
          type="button"
          aria-pressed={tab === 'problem'}
          onClick={() => setTab('problem')}
        >
          <BookOpenTextIcon size={15} /> Problems
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-pressed={tab === 'room'}
          onClick={() => setTab('room')}
        >
          <DoorOpenIcon size={15} /> Memory rooms
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-pressed={tab === 'simulator'}
          onClick={() => setTab('simulator')}
        >
          <SlidersHorizontalIcon size={15} /> Simulators
        </button>
        <button
          tabIndex={0}
          type="button"
          aria-pressed={tab === 'app'}
          onClick={() => setTab('app')}
        >
          <AppWindowIcon size={15} /> From the app
        </button>
      </div>
      <label className="idea-board__drawer-search">
        <SearchIcon size={15} />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={SEARCH_LABEL[tab]}
          aria-label={SEARCH_LABEL[tab]}
        />
      </label>
      {!canEdit ? (
        <div className="idea-board__drawer-list">
          <p role="note">
            {NEEDS_EDIT_ACCESS}: ask the host for edit access to add these to the board.
          </p>
        </div>
      ) : null}
      {tab === 'app' ? (
        <IdeaAppEntityResults query={query} onChoose={choose} canEdit={canEdit} />
      ) : null}
      <div className="idea-board__drawer-list" hidden={tab === 'app'}>
        {tab === 'problem'
          ? problemOptions.map((item) => (
              <div key={item.id} className="idea-board__drawer-item">
                <button
                  tabIndex={0}
                  type="button"
                  className="idea-board__drawer-item-main"
                  disabled={!canEdit || busyId !== null}
                  title={canEdit ? undefined : NEEDS_EDIT_ACCESS}
                  aria-label={`${imported.has(item.id) ? 'Remove' : 'Import'} ${item.title} ${imported.has(item.id) ? 'study cards' : 'with all study cards'}`}
                  onClick={() => void toggleProblem(item.id)}
                >
                  {imported.has(item.id) ? (
                    <Trash2Icon size={16} />
                  ) : (
                    <BookOpenTextIcon size={16} />
                  )}
                  <span>
                    <strong>{item.title}</strong>
                    <small>
                      {busyId === item.id
                        ? 'Importing…'
                        : imported.has(item.id)
                          ? 'On canvas · click to remove all'
                          : `${item.detail || 'Problem'} · import full study layout`}
                    </small>
                  </span>
                </button>
              </div>
            ))
          : tab === 'room'
            ? roomOptions.map((room) => (
                <div
                  key={`${room.palaceId}/${room.id}`}
                  className="idea-board__drawer-item"
                  draggable={canEdit}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(SCENE_DND_KEY, room.id);
                    e.dataTransfer.setData('text/plain', room.title);
                    e.dataTransfer.setData(
                      'application/json',
                      JSON.stringify({
                        type: 'note',
                        kind: 'room',
                        title: room.title,
                        referenceId: room.id,
                        palaceId: room.palaceId,
                        color: 'mint',
                      }),
                    );
                    e.dataTransfer.effectAllowed = 'copyMove';
                  }}
                >
                  <button
                    tabIndex={!canEdit ? -1 : 0}
                    type="button"
                    className="idea-board__drawer-item-main"
                    disabled={!canEdit}
                    title={canEdit ? undefined : NEEDS_EDIT_ACCESS}
                    onClick={() =>
                      choose({
                        kind: 'room',
                        title: room.title,
                        referenceId: room.id,
                        palaceId: room.palaceId,
                        color: 'mint',
                      })
                    }
                  >
                    <DoorOpenIcon size={16} />
                    <span>
                      <strong>{room.title}</strong>
                      <small>{room.palaceName}</small>
                    </span>
                  </button>
                </div>
              ))
            : simulatorOptions.map((sim) => (
                <div
                  key={sim.id}
                  className="idea-board__drawer-item"
                  draggable={canEdit}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', sim.title);
                    e.dataTransfer.setData(
                      'application/json',
                      JSON.stringify({
                        type: 'note',
                        kind: 'simulator',
                        title: sim.title,
                        referenceId: sim.id,
                        color: 'sky',
                        meta: { simulatorId: sim.id },
                      }),
                    );
                    e.dataTransfer.effectAllowed = 'copyMove';
                  }}
                >
                  <button
                    tabIndex={!canEdit ? -1 : 0}
                    type="button"
                    className="idea-board__drawer-item-main"
                    disabled={!canEdit}
                    title={canEdit ? undefined : NEEDS_EDIT_ACCESS}
                    onClick={() =>
                      choose({
                        kind: 'simulator',
                        title: sim.title,
                        referenceId: sim.id,
                        color: 'sky',
                        meta: { simulatorId: sim.id },
                      })
                    }
                  >
                    <SlidersHorizontalIcon size={16} />
                    <span>
                      <strong>{sim.title}</strong>
                      <small>
                        {sim.category} · {sim.formula}
                      </small>
                    </span>
                  </button>
                </div>
              ))}
        {tab === 'room' && loadingRooms ? <p role="status">Loading rooms…</p> : null}
        {tab === 'problem' && !problemOptions.length ? <p>No matching problems.</p> : null}
        {tab === 'room' && !loadingRooms && !roomOptions.length ? <p>No matching rooms.</p> : null}
        {tab === 'simulator' && !simulatorOptions.length ? <p>No matching simulators.</p> : null}
      </div>
    </aside>
  );
}
