import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, BoxIcon, CompassIcon } from 'lucide-react';
import type { Palace, Room } from '@linearbits/rooms-3d/rooms';
import { ArchetypeGlyph } from './studioGlyphs';
import { FloorMap, FloorTabs, RouteStrip } from './StudioMaps';
import { roomNumber, roomStyle } from './studioRoute';

/** The current room: its title and route controls above the 3D viewport and its overlays. */
export function RoomStage({
  headingRef,
  viewportRef,
  palace,
  room,
  previous,
  next,
  nextOpen,
  hideAnswer,
  authored,
  unlockedOrder,
  completedCount,
  floorId,
  onFloorChange,
  onSelect,
  onStep,
  showSceneHelp,
  showStageMap,
  children,
}: {
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  readonly viewportRef: RefObject<HTMLDivElement | null>;
  readonly palace: Palace;
  readonly room: Room;
  readonly previous: Room | undefined;
  readonly next: Room | undefined;
  readonly nextOpen: boolean;
  readonly hideAnswer: boolean;
  readonly authored: boolean;
  readonly unlockedOrder: number;
  readonly completedCount: number;
  readonly floorId: string;
  readonly onFloorChange: (floorId: string) => void;
  readonly onSelect: (room: Room) => void;
  readonly onStep: (room: Room) => void;
  readonly showSceneHelp: boolean;
  readonly showStageMap: boolean;
  readonly children: ReactNode;
}) {
  const previousRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const previousButton = previousRef.current;
    const nextButton = nextRef.current;
    const stuck = [previousButton, nextButton].find(
      (button) => button?.disabled && button === document.activeElement,
    );
    if (!stuck) return;
    const other = stuck === previousButton ? nextButton : previousButton;
    (other && !other.disabled ? other : headingRef.current)?.focus();
  }, [headingRef, previous, nextOpen]);

  return (
    <section className="rooms-studio__stage" aria-label="Current room" style={roomStyle(room)}>
      <div className="rooms-studio__scene-head">
        <span className="rooms-studio__scene-mark">
          <ArchetypeGlyph archetype={room.archetype} size={22} />
        </span>
        <div className="rooms-studio__scene-title">
          <span className="rooms-studio__eyebrow rooms-studio__num">
            Room {roomNumber(room.order)} / {palace.rooms.length} · {room.floor}
          </span>
          <h2 ref={headingRef} tabIndex={-1}>
            {room.room}
          </h2>
          <p>{hideAnswer ? 'Name the pattern to open the next door.' : room.title}</p>
        </div>
        <span className="rooms-studio__scene-badge">
          <BoxIcon size={14} aria-hidden="true" />{' '}
          {authored ? 'Authored 3D room' : '3D room preview'}
        </span>
        <div className="rooms-studio__route-controls">
          <button
            tabIndex={!previous ? -1 : 0}
            ref={previousRef}
            type="button"
            aria-label="Previous room"
            aria-keyshortcuts="ArrowLeft"
            title={previous ? `Previous room: ${previous.room} (←)` : 'Start of the route'}
            disabled={!previous}
            onClick={() => previous && onStep(previous)}
          >
            <ArrowLeftIcon size={16} className="rooms-studio__flip" aria-hidden="true" />
            <span>
              <small>Previous</small>
              <strong>{previous ? previous.room : 'Route start'}</strong>
            </span>
          </button>
          <button
            tabIndex={!nextOpen ? -1 : 0}
            ref={nextRef}
            type="button"
            aria-label="Next room"
            aria-keyshortcuts="ArrowRight"
            title={
              next
                ? nextOpen
                  ? `Next room: ${next.room} (→)`
                  : `${next.room} is locked until you name this pattern`
                : 'End of the route'
            }
            disabled={!nextOpen}
            onClick={() => next && onStep(next)}
          >
            <span>
              <small>Next</small>
              <strong>{next ? next.room : 'Route end'}</strong>
            </span>
            <ArrowRightIcon size={16} className="rooms-studio__flip" aria-hidden="true" />
          </button>
        </div>
      </div>
      <RouteStrip
        palace={palace}
        room={room}
        unlockedOrder={unlockedOrder}
        completedCount={completedCount}
        onSelect={onSelect}
      />
      <div
        ref={viewportRef}
        className="rooms-studio__viewport"
        role="region"
        aria-label={`3D scene of ${room.room}`}
      >
        {children}
        {showSceneHelp ? (
          <div className="rooms-studio__scene-help">
            <CompassIcon size={14} aria-hidden="true" /> Drag or Shift+arrows to orbit · Scroll or
            +/− to zoom · ← → rooms
          </div>
        ) : null}
        {showStageMap ? (
          <div className="rooms-studio__stage-map" role="group" aria-label="Floor plan overlay">
            <FloorTabs
              palace={palace}
              floorId={floorId}
              label="Choose a floor on the stage"
              onChange={onFloorChange}
            />
            <FloorMap
              compact
              palace={palace}
              floorId={floorId}
              room={room}
              unlockedOrder={unlockedOrder}
              onSelect={onSelect}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
