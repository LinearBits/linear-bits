import { useMemo } from 'react';
import { useLiveCatalog } from '@/content/catalogStore';
import { memoryRoomPlateSrcAttrs, memoryRoomPlateThumb } from '@/lib/memory/memoryRoomPlate';
import { useMemoryRoomOverlayVersion } from '@/lib/memory/memoryRoomOverlayStore';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { problemMemoryRoomsFromPublicArt } from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
import { useMemoryRoomChoices } from '@/store/persistence/memoryRoomChoices';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';

export interface RoomRow {
  itemId: string;
  title: string;
  roomName: string;
  /** What tells this painting from the problem's others. */
  detail: string;
  thumb: string | null;
  imageUrl: string;
}

/**
 * The memory rooms the learner set as their own, one row per problem.
 *
 * Only picks that still resolve to a published painting are listed: a pick for
 * a room that was unpublished shows the site default on the problem, so calling
 * it "yours" here would name a picture the learner no longer sees. Empty while
 * memory rooms are off or the account cannot keep personal picks.
 */
export function useScratchRoomRows(): readonly RoomRow[] {
  const enabled = useFeatureFlag('memory_rooms');
  const { canSave } = usePersonalizationAccess();
  const [choices] = useMemoryRoomChoices();
  const catalog = useLiveCatalog();
  const overlays = useMemoryRoomOverlayVersion();

  return useMemo((): RoomRow[] => {
    void overlays;
    if (!enabled || !canSave) return [];
    const list: RoomRow[] = [];
    for (const [itemId, roomId] of Object.entries(choices)) {
      const item = catalog.getItem(itemId);
      if (!item) continue;
      const title = item.title ?? item.id;
      const courseId = catalog.breadcrumb(itemId).course?.id;
      const rooms = problemMemoryRoomsFromPublicArt({
        itemId,
        label: title,
        pluginId: item.pluginId,
        ...(courseId ? { courseId } : {}),
      });
      const index = rooms.findIndex((option) => option.id === roomId);
      const room = rooms[index];
      if (!room) continue;
      // A problem's own paintings are all named after the problem, so the name
      // alone would just repeat the row's title.
      const named = room.name === title ? null : room.name;
      const detail =
        [named, room.variant].filter(Boolean).join(' · ') ||
        `Painting ${index + 1} of ${rooms.length}`;
      list.push({
        itemId,
        title,
        roomName: room.name,
        detail,
        thumb: memoryRoomPlateThumb(room.imageUrl),
        imageUrl: room.imageUrl,
      });
    }
    return list.sort((a, b) => a.title.localeCompare(b.title));
  }, [enabled, canSave, catalog, choices, overlays]);
}

/** The rooms list a Scratch library view shows. */
export function ScratchRoomsPanel({
  onOpenRoom,
  showEmpty = false,
}: Readonly<{
  onOpenRoom: (itemId: string) => void;
  /** A host that gives the list its own pane says why it is empty. */
  showEmpty?: boolean;
}>) {
  const enabled = useFeatureFlag('memory_rooms');
  const { canSave } = usePersonalizationAccess();
  const rows = useScratchRoomRows();

  if (!enabled) return null;
  if (rows.length === 0) {
    return showEmpty ? (
      <p className="scratch-page__empty">
        {canSave
          ? 'Set a painting as yours in a problem’s memory room and it collects here.'
          : 'Sign in to keep your memory room choices.'}
      </p>
    ) : null;
  }

  return (
    <ul className="scratch-page__rooms" aria-label="My memory rooms">
      {rows.map((row) => (
        <li key={row.itemId}>
          <button
            tabIndex={0}
            type="button"
            className="scratch-page__room"
            aria-label={`Open your memory room for ${row.title}: ${row.roomName}`}
            onClick={() => onOpenRoom(row.itemId)}
          >
            {row.thumb ? (
              <img
                src={row.thumb}
                alt=""
                loading="lazy"
                decoding="async"
                {...(memoryRoomPlateSrcAttrs(row.imageUrl, '72px') ?? {})}
              />
            ) : (
              <span className="scratch-page__room-blank" aria-hidden="true" />
            )}
            <span className="scratch-page__room-text">
              <strong>{row.title}</strong>
              <span>{row.detail}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
