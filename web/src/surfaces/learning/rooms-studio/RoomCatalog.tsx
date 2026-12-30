import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { Btn } from '@linearbits/sdk/ui';
import { DoorOpenIcon, SearchIcon, SearchXIcon, XIcon } from 'lucide-react';
import { KeyboardShortcut } from '@linearbits/design/ui/ChromePolish';
import type { Palace, Room } from '@linearbits/rooms-3d/rooms';
import { countLabel, plural } from '@/lib/utils/plural';
import { ArchetypeGlyph } from './studioGlyphs';
import { centerInStrip, revealInPanel, useAlignOnResize } from './studioHooks';
import { FloorMap, FloorTabs } from './StudioMaps';
import { roomAccess, roomCue, roomNumber, roomStyle } from './studioRoute';

/** The world's index rail: save state, room search, the route-ordered list and the floor plan. */
export function RoomCatalog({
  searchRef,
  palace,
  room,
  rooms,
  isQuest,
  unlockedOrder,
  saveState,
  query,
  onQueryChange,
  onDismissSearch,
  floorId,
  onFloorChange,
  onSelect,
  onMapSelect,
}: {
  readonly searchRef: RefObject<HTMLInputElement | null>;
  readonly palace: Palace;
  readonly room: Room;
  readonly rooms: readonly Room[];
  readonly isQuest: boolean;
  readonly unlockedOrder: number;
  readonly saveState: ReactNode;
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly onDismissSearch: () => void;
  readonly floorId: string;
  readonly onFloorChange: (floorId: string) => void;
  readonly onSelect: (room: Room) => void;
  readonly onMapSelect: (room: Room) => void;
}) {
  const catalogRef = useRef<HTMLElement>(null);
  const [onlyFloor, setOnlyFloor] = useState(false);
  const filtered = onlyFloor && !isQuest;
  const visible = filtered ? rooms.filter((entry) => entry.floorId === floorId) : rooms;
  const choices = visible.filter((entry) => entry.id !== room.id);
  const matchIndex = visible.findIndex((entry) => entry.id === room.id);
  const stepMatch = (direction: -1 | 1) => {
    const index =
      matchIndex < 0 ? (direction === 1 ? 0 : visible.length - 1) : matchIndex + direction;
    const target = visible[index];
    if (target) onMapSelect(target);
  };
  const roomListRef = useRef<HTMLDivElement>(null);
  useAlignOnResize(() => {
    const list = roomListRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!list || !active) return;
    if (getComputedStyle(list).display === 'flex') centerInStrip(list, active);
    else if (catalogRef.current) revealInPanel(catalogRef.current, active);
  }, `${palace.id}:${room.id}:${query}:${filtered}:${floorId}`);

  const clearSearch = () => {
    setOnlyFloor(false);
    onQueryChange('');
    searchRef.current?.focus();
  };
  const availableButtons = () =>
    Array.from(roomListRef.current?.querySelectorAll('button') ?? []).filter(
      (button) => !button.disabled,
    );

  return (
    <aside ref={catalogRef} className="rooms-studio__catalog" aria-label={`${palace.name} rooms`}>
      <div className="rooms-studio__catalog-heading">
        <div className="rooms-studio__catalog-title">
          <span className="rooms-studio__eyebrow">World index</span>
          <span className="rooms-studio__count rooms-studio__num">
            {countLabel(palace.rooms.length, 'room')}
          </span>
        </div>
        <h2>{palace.name}</h2>
        <p>{palace.description}</p>
        <div className="rooms-studio__catalog-save">{saveState}</div>
      </div>
      {!isQuest ? (
        <div className="rooms-studio__find">
          <div className="rooms-studio__search">
            <SearchIcon size={15} aria-hidden="true" />
            <input
              ref={searchRef}
              aria-label="Find a room"
              aria-keyshortcuts="/"
              type="search"
              placeholder="Find a room or idea"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey)
                  return;
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  if (query || filtered) clearSearch();
                  else onDismissSearch();
                } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  availableButtons()
                    .at(event.key === 'ArrowDown' ? 0 : -1)
                    ?.focus();
                } else if (event.key === 'Enter' && (query.trim() || filtered) && visible[0]) {
                  event.preventDefault();
                  onMapSelect(visible[0]);
                }
              }}
            />
            {query ? (
              <button
                tabIndex={0}
                type="button"
                className="rooms-studio__search-clear"
                aria-label="Clear room search"
                onClick={clearSearch}
              >
                <XIcon size={15} aria-hidden />
              </button>
            ) : (
              <KeyboardShortcut keys={['/']} variant="pill" className="rooms-studio__kbd" />
            )}
          </div>
          {query.trim() || filtered ? (
            <span
              role="status"
              aria-atomic="true"
              className="rooms-studio__find-count rooms-studio__num"
            >
              {visible.length} of {palace.rooms.length}
              <span className="rooms-studio__sr"> {plural(palace.rooms.length, 'room')}</span>
              {matchIndex >= 0 ? ` · Match ${matchIndex + 1} of ${visible.length}` : null}
            </span>
          ) : null}
          <div className="flex w-full flex-wrap gap-1">
            <Btn variant="ghost" aria-pressed={filtered} onClick={() => setOnlyFloor(!filtered)}>
              This floor only
            </Btn>
            <Btn
              variant="ghost"
              disabled={choices.length === 0}
              onClick={() => {
                const target = choices[Math.floor(Math.random() * choices.length)];
                if (target) onMapSelect(target);
              }}
            >
              Random room
            </Btn>
          </div>
          {(query.trim() || filtered) && visible.length > 0 ? (
            <div className="flex w-full flex-wrap gap-1">
              <Btn variant="ghost" disabled={matchIndex === 0} onClick={() => stepMatch(-1)}>
                Previous match
              </Btn>
              <Btn
                variant="ghost"
                disabled={matchIndex === visible.length - 1}
                onClick={() => stepMatch(1)}
              >
                Next match
              </Btn>
              <Btn variant="ghost" onClick={clearSearch}>
                Clear filters
              </Btn>
            </div>
          ) : null}
        </div>
      ) : null}
      {visible.length ? (
        <div
          ref={roomListRef}
          className="rooms-studio__room-list"
          role="group"
          aria-label="Rooms in route order"
          onKeyDown={(event) => {
            if (isQuest || event.ctrlKey || event.metaKey || event.altKey) return;
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              searchRef.current?.focus();
              return;
            }
            if (event.key === 'Home' || event.key === 'End') {
              event.preventDefault();
              availableButtons()
                .at(event.key === 'Home' ? 0 : -1)
                ?.focus();
              return;
            }
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
            const choices = availableButtons();
            const current = choices.findIndex((button) => button === event.target);
            if (current < 0) return;
            event.preventDefault();
            (choices[current + (event.key === 'ArrowDown' ? 1 : -1)] ?? searchRef.current)?.focus();
          }}
        >
          {visible.map((item) => {
            const access = roomAccess(palace, item, unlockedOrder);
            const cue = roomCue(palace, item, unlockedOrder);
            return (
              <button
                tabIndex={0}
                key={item.id}
                type="button"
                aria-current={item.id === room.id ? 'location' : undefined}
                aria-keyshortcuts={isQuest ? undefined : 'Home End ArrowUp ArrowDown'}
                style={roomStyle(item)}
                disabled={access === 'locked'}
                onClick={() => onSelect(item)}
              >
                <span className="rooms-studio__room-number">{roomNumber(item.order)}</span>
                <span>
                  <strong>{item.room}</strong>
                  <small>
                    {access === 'open' ? cue : `${cue.charAt(0).toUpperCase()}${cue.slice(1)}`}
                  </small>
                </span>
                <span className="rooms-studio__room-glyph">
                  <ArchetypeGlyph archetype={item.archetype} />
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rooms-studio__empty" role="status">
          <SearchXIcon size={18} aria-hidden="true" />
          <p>No rooms match. Try another idea.</p>
          <button
            tabIndex={0}
            type="button"
            className="rooms-studio__empty-action"
            onClick={clearSearch}
          >
            {filtered ? 'Clear filters' : 'Clear search'}
          </button>
        </div>
      )}
      <div className="rooms-studio__map-panel">
        <div className="rooms-studio__map-head">
          <span className="rooms-studio__eyebrow">Floor plan</span>
          <FloorTabs
            palace={palace}
            floorId={floorId}
            label="Choose a floor"
            onChange={onFloorChange}
          />
        </div>
        <FloorMap
          palace={palace}
          floorId={floorId}
          room={room}
          unlockedOrder={unlockedOrder}
          onSelect={onMapSelect}
        />
        <p className="rooms-studio__map-note">
          <DoorOpenIcon size={13} aria-hidden="true" />
          <span>
            {isQuest ? 'Open doors in route order.' : 'Rooms follow the original walking route.'}
          </span>
        </p>
      </div>
    </aside>
  );
}
