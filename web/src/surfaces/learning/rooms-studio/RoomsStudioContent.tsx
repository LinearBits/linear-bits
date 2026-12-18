import { lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { announce } from '@linearbits/sdk/ui';
import { PALACES, roomFor, type Palace, type Room } from '@linearbits/rooms-3d/rooms';
import { countLabel } from '@/lib/utils/plural';
import './roomsStudio.css';
import { AUTHORED_ROOMS } from './rooms/index';
import { anchorForRoom } from './rooms/anchors';
import { pushAppUrl, replaceAppUrl, subscribeAppUrl } from '@/hooks/appRoute';
import { useRoom3DEngagement } from '@/surfaces/learning/rooms-studio/useRoom3DEngagement';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { useRoomsStudioAccountState } from '@/surfaces/learning/rooms-studio/useRoomsStudioAccountState';
import { BIG_O_CITY_ORIGIN } from './CityFrame';
import { QuestCard, type QuestPhase } from './QuestCard';
import { RoomCatalog } from './RoomCatalog';
import { GuideBar, RoomGuide } from './RoomGuide';
import { RoomStage } from './RoomStage';
import { StudioSaveState } from './SaveState';
import { SceneBoundary } from './SceneBoundary';
import { StudioHeader } from './StudioHeader';
import { StudioViewOptions } from './StudioViewOptions';
import {
  canRender3D,
  useQueryUrlWrite,
  useSceneActive,
  useStudioKeys,
  useStudioTitle,
} from './studioHooks';
import { StudioScene } from './StudioScene';
import {
  BIG_O_CITY_ID,
  entryRoom,
  filterRooms,
  QUEST,
  QUEST_ID,
  queryFromUrl,
  reachableSelection,
  roomFromParams,
  selectedFromUrl,
  urlNamesRoom,
  urlWithRoom,
} from './studioRoute';
import { useStudioView } from './studioView';

const loadRoomScene = () => import('./RoomScene').then((module) => ({ default: module.RoomScene }));
const RoomScene = lazy(loadRoomScene);

export interface RoomsStudioContentProps {
  readonly forcedWorldId?: string | undefined;
  readonly onExitWorld?: (() => void) | undefined;
  readonly focusedStage?: boolean | undefined;
}

export function RoomsStudioContent({
  forcedWorldId,
  onExitWorld,
  focusedStage = false,
}: RoomsStudioContentProps = {}) {
  const {
    completedCount,
    lastRoom,
    hydrationVersion,
    status: questSaveStatus,
    completeQuestRoom: saveQuestRoom,
    rememberRoom,
    retry: retryQuestSave,
  } = useRoomsStudioAccountState(QUEST.contentVersion, QUEST.rooms.length);
  const { view, update: updateView, reset: resetView } = useStudioView();
  const [guideOpen, setGuideOpen] = useState(true);
  const [selection, setSelection] = useState(() => {
    const initial = selectedFromUrl(completedCount);
    if (!forcedWorldId) return initial;
    const forced = PALACES.find((entry) => entry.id === forcedWorldId);
    if (!forced) return initial;
    const chamber = roomFromParams(new URLSearchParams(window.location.search));
    const room = chamber ? roomFor(forced, chamber) : entryRoom(forced, completedCount);
    return reachableSelection(forced, room, completedCount);
  });
  const [query, setQuery] = useState(queryFromUrl);
  const [floorId, setFloorId] = useState(selection.room.floorId);
  const [questAnswer, setQuestAnswer] = useState('');
  const [questPhase, setQuestPhase] = useState<QuestPhase>('recall');
  const [webgl] = useState(canRender3D);
  const [SceneView, setSceneView] = useState(() => RoomScene);
  const searchRef = useRef<HTMLInputElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneHeadingRef = useRef<HTMLHeadingElement>(null);
  const guideHeadingRef = useRef<HTMLHeadingElement>(null);
  const mapSelectionRef = useRef(false);
  const focusGuideRef = useRef<string | null>(null);
  const walkedOnRef = useRef(false);
  const sceneActive = useSceneActive(webgl, viewportRef);
  const { palace, room } = selection;
  useCollabSurfaceRegistration({
    surface: 'room-3d',
    title: `${palace.name} · ${room.title}`,
    url: urlWithRoom(palace.id, room.id),
    itemId: room.id,
    section: palace.id,
  });
  const isQuest = palace.id === QUEST_ID;
  const questCompleted = isQuest && room.order <= completedCount;
  const sceneFallback =
    isQuest && !questCompleted ? 'Use the clue card below.' : 'The room guide is ready below.';
  const unlockedOrder = isQuest ? completedCount + 1 : palace.rooms.length;
  const rooms = useMemo(
    () => (isQuest ? palace.rooms : filterRooms(palace.rooms, query)),
    [isQuest, palace, query],
  );

  const selectionRef = useRef(selection);
  selectionRef.current = selection;
  const { dropQueryWrite, flushQueryWrite, changeQuery } = useQueryUrlWrite(setQuery, selectionRef);
  const appliedHydrationRef = useRef(0);
  useEffect(() => {
    if (hydrationVersion === 0 || appliedHydrationRef.current === hydrationVersion) return;
    appliedHydrationRef.current = hydrationVersion;
    const savedPalace = lastRoom && PALACES.find((entry) => entry.id === lastRoom.palaceId);
    const savedRoom = savedPalace?.rooms.find((entry) => entry.id === lastRoom?.roomId);
    const next =
      !urlNamesRoom() && savedPalace && savedRoom
        ? reachableSelection(savedPalace, savedRoom, completedCount)
        : selectedFromUrl(completedCount);
    const current = selectionRef.current;
    selectionRef.current = next;
    setSelection(next);
    setFloorId(next.room.floorId);
    if (next.palace.id === current.palace.id && next.room.id === current.room.id) return;
    if (next.palace.id !== current.palace.id) changeQuery('');
    setQuestAnswer('');
    setQuestPhase('recall');
  }, [changeQuery, completedCount, hydrationVersion, lastRoom]);
  useEffect(() => {
    if (
      (questSaveStatus !== 'temporary' && questSaveStatus !== 'local') ||
      !isQuest ||
      room.order <= completedCount + 1
    )
      return;
    const nextRoom = palace.rooms[completedCount]!;
    const next = { palace, room: nextRoom };
    selectionRef.current = next;
    setSelection(next);
    setFloorId(nextRoom.floorId);
    setQuestAnswer('');
    setQuestPhase('recall');
    replaceAppUrl(urlWithRoom(palace.id, nextRoom.id));
  }, [completedCount, isQuest, palace, questSaveStatus, room.order]);
  useEffect(() => {
    const onUrl = () => {
      if (!urlNamesRoom()) return;
      const next = selectedFromUrl(completedCount);
      const current = selectionRef.current;
      // Our own writes emit too; only a URL that names another room moves the page.
      if (next.palace.id === current.palace.id && next.room.id === current.room.id) return;
      dropQueryWrite();
      setQuery(queryFromUrl());
      selectionRef.current = next;
      setSelection(next);
      rememberRoom(next.palace.id, next.room.id);
      setFloorId(next.room.floorId);
      setQuestAnswer('');
      setQuestPhase('recall');
    };
    window.addEventListener('popstate', onUrl);
    const unsubscribe = subscribeAppUrl(onUrl);
    return () => {
      window.removeEventListener('popstate', onUrl);
      unsubscribe();
    };
  }, [completedCount, dropQueryWrite, rememberRoom]);

  useEffect(() => {
    if (
      !isQuest ||
      questSaveStatus === 'loading' ||
      questSaveStatus === 'load-error' ||
      selectionRef.current.room.id !== room.id ||
      roomFromParams(new URLSearchParams(window.location.search)) === room.id
    )
      return;
    replaceAppUrl(urlWithRoom(palace.id, room.id));
  }, [isQuest, palace.id, questSaveStatus, room.id]);

  useEffect(() => {
    if (!forcedWorldId) return;
    const forced = PALACES.find((entry) => entry.id === forcedWorldId);
    if (!forced || forced.id === selectionRef.current.palace.id) return;
    const roomTarget = entryRoom(forced, completedCount);
    const next = reachableSelection(forced, roomTarget, completedCount);
    selectionRef.current = next;
    setSelection(next);
    setFloorId(next.room.floorId);
    setQuestAnswer('');
    setQuestPhase('recall');
  }, [completedCount, forcedWorldId]);

  useStudioTitle(isQuest, questCompleted, room, palace);

  const revealSelectedRoom = useCallback(() => {
    const heading = sceneHeadingRef.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView?.({ block: 'start' });
  }, []);

  useLayoutEffect(() => {
    if (!mapSelectionRef.current) return;
    mapSelectionRef.current = false;
    revealSelectedRoom();
  }, [palace.id, room.id, revealSelectedRoom]);

  useLayoutEffect(() => {
    const opened = focusGuideRef.current === room.id;
    if (opened && !questCompleted) return;
    focusGuideRef.current = null;
    if (opened) guideHeadingRef.current?.focus();
  }, [questCompleted, room.id]);

  const [searchIndex, setSearchIndex] = useState(false);
  const previousFocus = useRef<HTMLElement | null>(null);
  const showIndex = view.showIndex || (searchIndex && !isQuest);
  useLayoutEffect(() => {
    if (searchIndex) searchRef.current?.focus();
  }, [searchIndex]);
  const changeIndex = (next: boolean) => {
    setSearchIndex(false);
    updateView({ showIndex: next });
  };

  // Stepping room to room replaces the entry, so Back leaves the studio rather
  // than walking every room again; a pick from a map, world or route pushes.
  const select = useCallback(
    (nextPalace: Palace, nextRoom: Room, history: 'push' | 'replace' = 'push') => {
      if (nextPalace.id === QUEST_ID && nextRoom.order > completedCount + 1) return;
      setFloorId(nextRoom.floorId);
      const current = selectionRef.current;
      if (nextPalace.id === current.palace.id && nextRoom.id === current.room.id) return;
      flushQueryWrite();
      if (history === 'push' && !urlNamesRoom()) {
        replaceAppUrl(urlWithRoom(current.palace.id, current.room.id));
      }
      const samePalace = nextPalace.id === current.palace.id;
      selectionRef.current = { palace: nextPalace, room: nextRoom };
      (history === 'replace' ? replaceAppUrl : pushAppUrl)(
        urlWithRoom(nextPalace.id, nextRoom.id, samePalace ? undefined : ''),
      );
      if (!samePalace) setQuery('');
      setSelection({ palace: nextPalace, room: nextRoom });
      rememberRoom(nextPalace.id, nextRoom.id);
      setQuestAnswer('');
      setQuestPhase('recall');
    },
    [completedCount, flushQueryWrite, rememberRoom],
  );

  const cityEmbedOrigin = palace.id === BIG_O_CITY_ID ? BIG_O_CITY_ORIGIN : '';
  // RoomScene records its own rooms once they render; the city embed reports no load state.
  useRoom3DEngagement(webgl && sceneActive && Boolean(cityEmbedOrigin), palace.id, room.id);
  const selectCityChamber = (chamber: string) => {
    const current = selectionRef.current;
    if (current.palace.id !== BIG_O_CITY_ID) return;
    const target = current.palace.rooms.find((candidate) => candidate.id === chamber);
    if (target) select(current.palace, target);
  };

  const completeQuestRoom = () => {
    if (!isQuest || room.order !== completedCount + 1) return;
    focusGuideRef.current = room.id;
    saveQuestRoom(room.order);
  };

  const previous = palace.rooms[room.order - 2];
  const next = palace.rooms[room.order];
  const nextOpen = Boolean(next && next.order <= unlockedOrder);
  const stepTo = (target: Room) => {
    select(palace, target, 'replace');
    announce(`${target.room}, room ${target.order} of ${palace.rooms.length}.`);
  };

  useStudioKeys({
    ArrowLeft: () => {
      if (!previous) return false;
      stepTo(previous);
      return true;
    },
    ArrowRight: () => {
      if (!next || !nextOpen) return false;
      stepTo(next);
      return true;
    },
    '/': () => {
      if (isQuest) return false;
      previousFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!showIndex) {
        setSearchIndex(true);
        return true;
      }
      const search = searchRef.current;
      if (!search) return false;
      search.focus();
      return true;
    },
  });

  const authored = Boolean(
    AUTHORED_ROOMS[`${palace.id}:${room.id}`] || anchorForRoom(palace.id, room.id),
  );
  const showGuide = !isQuest || questCompleted || questPhase === 'study';
  useLayoutEffect(() => {
    const walked = walkedOnRef.current;
    walkedOnRef.current = false;
    if (walked && !showGuide) guideHeadingRef.current?.focus();
  }, [room.id, showGuide]);
  const selectInPalace = (target: Room) => select(palace, target);
  const selectFromIndexMap = (target: Room) => {
    if (!window.matchMedia?.('(max-width: 1250px)').matches) {
      select(palace, target);
      return;
    }
    if (target.id === room.id) {
      revealSelectedRoom();
      return;
    }
    mapSelectionRef.current = true;
    select(palace, target);
  };

  const saveState = (
    <StudioSaveState
      isQuest={isQuest}
      completedCount={completedCount}
      roomCount={palace.rooms.length}
      status={questSaveStatus}
      onRetry={retryQuestSave}
    />
  );

  return (
    <div className="rooms-studio" data-density={view.density}>
      {focusedStage ? (
        <header className="flex min-h-[2.75rem] flex-wrap items-center justify-between gap-2 border-b border-border bg-panel px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2">
            {onExitWorld ? (
              <button
                type="button"
                onClick={onExitWorld}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-edge bg-studio px-2.5 text-xs font-medium text-ink hover:bg-panel-2"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>All Worlds</span>
              </button>
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-ink">{palace.name}</h2>
              <p className="truncate text-xs text-ink-2">
                {countLabel(palace.rooms.length, 'room')} · {room.room}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choose a room"
              value={room.id}
              onChange={(event) => {
                const picked = palace.rooms.find((r) => r.id === event.target.value);
                if (picked && picked.order <= unlockedOrder) select(palace, picked);
              }}
              className="h-8 max-w-full rounded-md border border-edge bg-studio px-2.5 text-xs text-ink"
            >
              {palace.rooms.map((entry) => (
                <option key={entry.id} value={entry.id} disabled={entry.order > unlockedOrder}>
                  {String(entry.order).padStart(2, '0')} · {entry.room}
                </option>
              ))}
            </select>
            <StudioViewOptions
              view={showIndex === view.showIndex ? view : { ...view, showIndex }}
              onChange={(patch) => {
                if (patch.showIndex !== undefined) setSearchIndex(false);
                updateView(patch);
              }}
              onReset={() => {
                setSearchIndex(false);
                resetView();
              }}
              hideIndexOption
            />
            <button
              type="button"
              aria-pressed={guideOpen}
              onClick={() => setGuideOpen((open) => !open)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-edge bg-studio px-2.5 text-xs font-medium text-ink hover:bg-panel-2"
            >
              {guideOpen ? (
                <PanelRightClose size={14} aria-hidden="true" />
              ) : (
                <PanelRightOpen size={14} aria-hidden="true" />
              )}
              <span>Guide</span>
            </button>
          </div>
        </header>
      ) : (
        <StudioHeader
          palaceId={palace.id}
          onWorld={(world) => {
            setSearchIndex(false);
            if (world.id === selectionRef.current.palace.id) changeQuery('');
            select(world, entryRoom(world, completedCount));
          }}
          view={showIndex === view.showIndex ? view : { ...view, showIndex }}
          onViewChange={(patch) => {
            if (patch.showIndex !== undefined) setSearchIndex(false);
            updateView(patch);
          }}
          onViewReset={() => {
            setSearchIndex(false);
            resetView();
          }}
        />
      )}

      <RoomStage
        headingRef={sceneHeadingRef}
        viewportRef={viewportRef}
        palace={palace}
        room={room}
        previous={previous}
        next={next}
        nextOpen={nextOpen}
        hideAnswer={isQuest && !questCompleted}
        authored={authored}
        unlockedOrder={unlockedOrder}
        completedCount={isQuest ? completedCount : 0}
        floorId={floorId}
        onFloorChange={setFloorId}
        onSelect={selectInPalace}
        onStep={stepTo}
        showSceneHelp={view.showSceneHelp && webgl && !cityEmbedOrigin}
        showStageMap={view.showStageMap}
      >
        <SceneBoundary
          roomKey={`${palace.id}:${room.id}`}
          roomName={room.room}
          hint={sceneFallback}
          focusAfter={sceneHeadingRef}
          onRetry={() => setSceneView(() => lazy(loadRoomScene))}
        >
          <StudioScene
            webgl={webgl}
            cityOrigin={cityEmbedOrigin}
            room={room}
            palace={palace}
            active={sceneActive}
            hint={sceneFallback}
            SceneView={SceneView}
            onChamber={selectCityChamber}
          />
        </SceneBoundary>
      </RoomStage>

      {!focusedStage || guideOpen ? (
        <div className="rooms-studio__workspace" data-index={showIndex ? 'shown' : 'hidden'}>
          {showIndex ? (
            <RoomCatalog
              searchRef={searchRef}
              palace={palace}
              room={room}
              rooms={rooms}
              isQuest={isQuest}
              unlockedOrder={unlockedOrder}
              saveState={saveState}
              query={query}
              onQueryChange={changeQuery}
              onDismissSearch={() => {
                setSearchIndex(false);
                const target = previousFocus.current;
                if (target?.isConnected && target !== document.body) target.focus();
                else sceneHeadingRef.current?.focus();
                previousFocus.current = null;
              }}
              floorId={floorId}
              onFloorChange={setFloorId}
              onSelect={selectInPalace}
              onMapSelect={selectFromIndexMap}
            />
          ) : null}

          <section
            className="rooms-studio__main"
            aria-label="Room guide"
            data-layout={view.guideLayout}
          >
            {!focusedStage ? (
              <GuideBar
                headingRef={guideHeadingRef}
                title={showGuide ? 'Room guide' : 'Recall challenge'}
                showIndex={showIndex}
                onShowIndexChange={changeIndex}
                saveState={showIndex ? null : saveState}
                layout={view.guideLayout}
                onLayoutChange={(guideLayout) => updateView({ guideLayout })}
              />
            ) : null}
            {isQuest && !questCompleted ? (
              <QuestCard
                room={room}
                completedCount={completedCount}
                roomCount={palace.rooms.length}
                phase={questPhase}
                answer={questAnswer}
                onAnswerChange={setQuestAnswer}
                onPhaseChange={setQuestPhase}
                onOpenDoor={completeQuestRoom}
              />
            ) : null}
            {showGuide ? (
              <RoomGuide
                room={room}
                next={next}
                nextOpen={nextOpen}
                roomCount={palace.rooms.length}
                onWalkOn={(target) => {
                  walkedOnRef.current = true;
                  selectInPalace(target);
                }}
                onRestart={() => select(palace, palace.rooms[0]!)}
              />
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
