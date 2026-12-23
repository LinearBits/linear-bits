import { useMemo } from 'react';
import type { Palace, Room } from '@linearbits/rooms-3d/rooms';
import { ArchetypeGlyph } from './studioGlyphs';
import { roomAccess, roomCue, roomNumber, roomStyle } from './studioRoute';

export function FloorTabs({
  palace,
  floorId,
  label,
  onChange,
}: {
  readonly palace: Palace;
  readonly floorId: string;
  readonly label: string;
  readonly onChange: (floorId: string) => void;
}) {
  return (
    <div className="rooms-studio__floor-tabs" role="group" aria-label={label}>
      {palace.floors.map((floor) => (
        <button
          tabIndex={0}
          key={floor.id}
          type="button"
          aria-pressed={floor.id === floorId}
          onClick={() => onChange(floor.id)}
        >
          {floor.name}
        </button>
      ))}
    </div>
  );
}

export function RouteStrip({
  palace,
  room,
  unlockedOrder,
  completedCount,
  onSelect,
}: {
  readonly palace: Palace;
  readonly room: Room;
  readonly unlockedOrder: number;
  readonly completedCount: number;
  readonly onSelect: (room: Room) => void;
}) {
  return (
    <div className="rooms-studio__route" role="group" aria-label="Route through the world">
      {palace.rooms.map((item) => {
        const locked = roomAccess(palace, item, unlockedOrder) === 'locked';
        const state =
          item.id === room.id
            ? 'current'
            : item.order <= completedCount
              ? 'done'
              : locked
                ? 'locked'
                : 'open';
        return (
          <button
            tabIndex={locked ? -1 : 0}
            key={item.id}
            type="button"
            className="rooms-studio__route-step"
            data-state={state}
            style={roomStyle(item)}
            aria-label={`Go to room ${item.order}: ${item.room}`}
            aria-current={item.id === room.id ? 'step' : undefined}
            title={`${roomNumber(item.order)} ${item.room} — ${roomCue(palace, item, unlockedOrder)}`}
            disabled={locked}
            onClick={() => onSelect(item)}
          />
        );
      })}
    </div>
  );
}

export function FloorMap({
  palace,
  floorId,
  room,
  unlockedOrder,
  onSelect,
  compact = false,
}: {
  readonly palace: Palace;
  readonly floorId: string;
  readonly room: Room;
  readonly unlockedOrder: number;
  readonly onSelect: (room: Room) => void;
  readonly compact?: boolean;
}) {
  const layout = useMemo(() => {
    const floor = palace.floors.find((entry) => entry.id === floorId);
    if (!floor) return null;
    const columns = Math.max(...floor.rooms.map((entry) => entry.column), 0) + 1;
    const rows = Math.max(...floor.rooms.map((entry) => entry.row), 0) + 1;
    const roomsById = new Map(palace.rooms.map((entry) => [entry.id, entry]));
    const locusAt = new Map(
      floor.rooms.map((entry) => [`${entry.column},${entry.row}`, entry.locusId]),
    );
    const cells = Array.from({ length: columns * rows }, (_, index) => {
      const locusId = locusAt.get(`${index % columns},${Math.floor(index / columns)}`);
      return { index, target: locusId ? roomsById.get(locusId) : undefined };
    });
    return { floor, columns, cells };
  }, [palace, floorId]);

  if (!layout) return null;

  return (
    <div
      className="rooms-studio__map"
      role="group"
      aria-label={`${layout.floor.name} floor plan${compact ? ' on the stage' : ''}`}
      style={{ gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))` }}
    >
      {layout.cells.map(({ index, target }) => {
        if (!target) return <span key={index} className="rooms-studio__map-empty" />;
        const label = `${target.room}: ${roomCue(palace, target, unlockedOrder)}`;
        return (
          <button
            tabIndex={0}
            key={index}
            type="button"
            className="rooms-studio__map-room"
            style={roomStyle(target)}
            aria-label={compact ? `Go to ${target.room}` : label}
            aria-current={target.id === room.id ? 'location' : undefined}
            title={label}
            disabled={target.order > unlockedOrder}
            onClick={() => onSelect(target)}
          >
            <ArchetypeGlyph archetype={target.archetype} size={13} />
            <span>{roomNumber(target.order)}</span>
          </button>
        );
      })}
    </div>
  );
}
