// A stable fallback, so a card without rooms does not defeat its memo.
export const NO_ROOMS: readonly ProblemMemoryRoom[] = [];

// dnd-kit memoizes a sensor on its options' identity, so inline literals
// handed every card a fresh `sensors` array per render.
const POINTER_SENSOR_OPTIONS = { activationConstraint: { distance: 6 } };
const KEYBOARD_SENSOR_OPTIONS = { coordinateGetter: sortableKeyboardCoordinates };

export function useRoomSensors() {
  return useSensors(
    useSensor(PointerSensor, POINTER_SENSOR_OPTIONS),
    useSensor(KeyboardSensor, KEYBOARD_SENSOR_OPTIONS),
  );
}

import { consoleChrome } from '@admin/shell/console';
import { memo } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  GripVerticalIcon,
  Loader2Icon,
  MapPinIcon,
  RotateCcwIcon,
  SaveIcon,
  StarIcon,
} from 'lucide-react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { stampedTime } from '@admin/lib/format';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { SortableGrip, SortableRow } from '@/lib/dnd';
import type { ProblemMemoryRoom } from '@/lib/memory/problemMemoryRoom';
import { memoryRoomPlateSrcAttrs } from '@/lib/memory/memoryRoomPlate';
import { AdminArtwork } from './AdminArtwork';
import { MemoryRoomOperatorInfo } from '@/surfaces/learning/learn/operator/MemoryRoomOperatorInfo';
import {
  MEMORY_ROOM_PUBLISH_STATUSES,
  MEMORY_ROOM_STATUS_ACTION,
  MEMORY_ROOM_STATUS_LABEL,
  memoryRoomHiddenFor,
  validateMemoryRoomReason,
  type MemoryRoomPublishStatus,
} from './memoryRoomsApi';
import {
  STATUS_ICON,
  STATUS_TONE,
  countByStatus,
  roomLabel,
  type AdminRoomProblem,
  type ProblemDraft,
  type RoomOverrideDraft,
} from './memoryRoomDraft';

export const ProblemRoomsCard = memo(function ProblemRoomsCard({
  problem,
  rooms,
  draft,
  dirty,
  canEdit,
  canDelete,
  saving,
  sensors,
  onStatusChange,
  onPlaceDots,
  onSetDefault,
  onMove,
  onDragEnd,
  onReasonChange,
  onSave,
  onDiscard,
  onResetRequest,
}: {
  problem: AdminRoomProblem;
  rooms: readonly ProblemMemoryRoom[];
  draft: ProblemDraft;
  dirty: boolean;
  canEdit: boolean;
  canDelete: boolean;
  saving: boolean;
  sensors: ReturnType<typeof useSensors>;
  onStatusChange: (
    problem: AdminRoomProblem,
    room: ProblemMemoryRoom,
    next: MemoryRoomPublishStatus,
  ) => void;
  onPlaceDots: (problem: AdminRoomProblem, room: ProblemMemoryRoom) => void;
  onSetDefault: (itemId: string, roomId: string) => void;
  onMove: (itemId: string, roomId: string, delta: number) => void;
  onDragEnd: (itemId: string, event: DragEndEvent) => void;
  onReasonChange: (itemId: string, value: string) => void;
  onSave: (problem: AdminRoomProblem) => Promise<void>;
  onDiscard: (itemId: string) => void;
  onResetRequest: (problem: AdminRoomProblem) => void;
}) {
  const byId = new Map(rooms.map((room) => [room.id, room]));
  const orderedRooms = draft.order
    .map((id) => byId.get(id))
    .filter((room): room is ProblemMemoryRoom => Boolean(room?.id));
  const saveDisabled =
    saving || !canEdit || !dirty || Boolean(validateMemoryRoomReason(draft.reason));
  const counts = countByStatus(draft);

  return (
    <section
      aria-label={problem.title}
      className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_35%,transparent)] p-3"
    >
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-accent">
            {problem.topicTitle}
          </p>
          <h3 className="truncate text-sm font-bold text-ink">{problem.title}</h3>
          <p className="truncate font-mono text-[10px] text-ink3">{problem.itemId}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-edge bg-panel px-2 py-1 text-[10px] font-semibold text-ink2">
            {orderedRooms.length} room{orderedRooms.length === 1 ? '' : 's'}
          </span>
          {MEMORY_ROOM_PUBLISH_STATUSES.filter((value) => counts[value] > 0).map((value) => (
            <span
              key={value}
              className={cn(
                'rounded-full border px-2 py-1 text-[10px] font-semibold',
                STATUS_TONE[value],
              )}
            >
              {counts[value]} {MEMORY_ROOM_STATUS_LABEL[value].toLowerCase()}
            </span>
          ))}
          {canDelete ? (
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving}
              aria-label={`Reset memory rooms for ${problem.title}`}
              onClick={() => onResetRequest(problem)}
            >
              <RotateCcwIcon className="h-3.5 w-3.5" /> Reset to defaults
            </button>
          ) : null}
        </div>
      </div>

      {orderedRooms.length === 0 ? (
        <p className="text-xs text-ink3">No memory rooms for this problem.</p>
      ) : (
        <DndContext
          sensors={canEdit ? sensors : []}
          collisionDetection={closestCenter}
          onDragEnd={(event) => {
            if (canEdit) onDragEnd(problem.itemId, event);
          }}
        >
          <SortableContext items={draft.order} strategy={verticalListSortingStrategy}>
            <div
              className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
              role="list"
              aria-label={`${problem.title} memory rooms`}
            >
              {orderedRooms.map((room, index) => {
                const roomDraft = draft.rooms[room.id];
                if (!roomDraft) return null;
                return (
                  <RoomCard
                    key={room.id}
                    problem={problem}
                    room={room}
                    draft={roomDraft}
                    index={index}
                    count={orderedRooms.length}
                    canEdit={canEdit}
                    saving={saving}
                    onStatusChange={(next) => onStatusChange(problem, room, next)}
                    onPlaceDots={() => onPlaceDots(problem, room)}
                    onSetDefault={() => onSetDefault(problem.itemId, room.id)}
                    onMove={(delta) => onMove(problem.itemId, room.id, delta)}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <Field label="Operation reason" hint="3-500 characters, required to save." required>
          <input
            className={inputCls}
            value={draft.reason}
            maxLength={500}
            placeholder="Why these memory-room changes are being made"
            disabled={saving || !canEdit}
            onChange={(event) => onReasonChange(problem.itemId, event.target.value)}
          />
        </Field>
        <div className="flex items-end gap-2">
          {dirty || draft.reason.trim() ? (
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving}
              aria-label={`Discard memory room edits for ${problem.title}`}
              onClick={() => onDiscard(problem.itemId)}
            >
              <RotateCcwIcon className="h-3.5 w-3.5" /> Discard edits
            </button>
          ) : null}
          <button
            tabIndex={saveDisabled ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={saveDisabled}
            aria-label={`Save memory rooms for ${problem.title}`}
            onClick={() => void onSave(problem)}
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SaveIcon className="h-3.5 w-3.5" />
            )}
            {dirty ? 'Save changes*' : 'Rooms saved'}
          </button>
        </div>
      </div>
    </section>
  );
});

// Cards are a fraction of the desk; the 800px plate covers them on 2x screens.
const CARD_ART_SIZES = '(min-width: 1024px) 25vw, 50vw';

function RoomArt({ src, label }: { src: string; label: string }) {
  return (
    <div className="relative aspect-[16/9] overflow-hidden bg-panel2">
      <AdminArtwork
        src={src}
        {...memoryRoomPlateSrcAttrs(src, CARD_ART_SIZES)}
        alt={label}
        className="absolute inset-0 h-full w-full object-cover"
        fallbackClassName="absolute inset-0 h-full w-full"
        fallbackLabel={label}
      />
    </div>
  );
}

function RoomCard({
  problem,
  room,
  draft,
  index,
  count,
  canEdit,
  saving,
  onStatusChange,
  onPlaceDots,
  onSetDefault,
  onMove,
}: {
  problem: AdminRoomProblem;
  room: ProblemMemoryRoom;
  draft: RoomOverrideDraft;
  index: number;
  count: number;
  canEdit: boolean;
  saving: boolean;
  onStatusChange: (next: MemoryRoomPublishStatus) => void;
  onPlaceDots: () => void;
  onSetDefault: () => void;
  onMove: (delta: number) => void;
}) {
  const label = roomLabel(room);
  const controlsDisabled = saving || !canEdit;
  const published = draft.publishStatus === 'published';
  // How long this room has been off the shelf, and who put it there — the two
  // facts a review desk works from. Suppressed while published: "live since"
  // is not a queue, and every untouched room would otherwise grow a line.
  const provenance = published
    ? ''
    : [draft.statusChangedAt ? stampedTime(draft.statusChangedAt) : '', draft.statusBy]
        .filter(Boolean)
        .join(' · ');

  return (
    <SortableRow
      id={room.id}
      handle
      className={cn(
        'overflow-hidden rounded-lg border border-edge bg-panel',
        memoryRoomHiddenFor(draft.publishStatus) && 'opacity-60',
      )}
    >
      <div className="flex items-center gap-1 border-b border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] px-1.5 py-1">
        {canEdit ? (
          <SortableGrip className="grid h-6 w-4 shrink-0 cursor-grab place-items-center text-ink3">
            <GripVerticalIcon className="h-3.5 w-3.5" />
          </SortableGrip>
        ) : null}
        <span className="w-4 shrink-0 text-center font-mono text-[10px] text-ink3">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-ink2">{label}</span>
        <button
          tabIndex={0}
          type="button"
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink3 hover:text-accent disabled:opacity-30"
          disabled={index === 0 || controlsDisabled}
          aria-label={`Move ${label} up`}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon className="h-3 w-3" />
        </button>
        <button
          tabIndex={0}
          type="button"
          className="grid h-5 w-5 shrink-0 place-items-center rounded text-ink3 hover:text-accent disabled:opacity-30"
          disabled={index === count - 1 || controlsDisabled}
          aria-label={`Move ${label} down`}
          onClick={() => onMove(1)}
        >
          <ArrowDownIcon className="h-3 w-3" />
        </button>
      </div>
      <RoomArt src={room.imageUrl} label={label} />
      <div className="flex items-center justify-between gap-2 p-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-ink">{room.name}</p>
          {room.variant ? <p className="truncate text-[10px] text-ink3">{room.variant}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <MemoryRoomOperatorInfo itemId={problem.itemId} room={room} />
          {/* The dots are the one part of a decode nobody can derive, so the
              tool that authors them opens straight off the plate it edits. */}
          <button
            tabIndex={saving ? -1 : 0}
            type="button"
            className="grid h-7 w-7 place-items-center rounded-lg border border-edge text-ink3 hover:border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] hover:text-accent disabled:opacity-30"
            disabled={saving}
            title="Place decode dots on this plate"
            aria-label={`Place dots on ${label} for ${problem.title}`}
            onClick={onPlaceDots}
          >
            <MapPinIcon className="h-3.5 w-3.5" />
          </button>
          <button
            tabIndex={controlsDisabled || !published ? -1 : 0}
            type="button"
            className={cn(
              'grid h-7 w-7 place-items-center rounded-lg border border-edge text-ink3 disabled:opacity-30',
              draft.isDefault &&
                'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent',
            )}
            disabled={controlsDisabled || !published}
            title={published ? 'Set as default' : 'Only a published room can be the default'}
            aria-label={`Set ${label} as default for ${problem.title}`}
            onClick={onSetDefault}
          >
            <StarIcon className={cn('h-3.5 w-3.5', draft.isDefault && 'fill-current')} />
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1 border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] px-2 py-1.5">
        <span className={cn(consoleChrome.badge, STATUS_TONE[draft.publishStatus])}>
          {MEMORY_ROOM_STATUS_LABEL[draft.publishStatus]}
        </span>
        <div
          className="ml-auto flex shrink-0 items-center gap-1"
          role="group"
          aria-label={`Publication status for ${label}`}
        >
          {MEMORY_ROOM_PUBLISH_STATUSES.map((value) => {
            const Icon = STATUS_ICON[value];
            const active = draft.publishStatus === value;
            return (
              <button
                tabIndex={controlsDisabled || active ? -1 : 0}
                key={value}
                type="button"
                aria-pressed={active}
                className={cn(
                  'grid h-6 w-6 place-items-center rounded-lg border border-edge text-ink3 disabled:opacity-30',
                  active && STATUS_TONE[value],
                )}
                disabled={controlsDisabled || active}
                title={MEMORY_ROOM_STATUS_ACTION[value]}
                aria-label={`${MEMORY_ROOM_STATUS_ACTION[value]} ${label} for ${problem.title}`}
                onClick={() => onStatusChange(value)}
              >
                <Icon className="h-3 w-3" />
              </button>
            );
          })}
        </div>
      </div>

      {provenance || draft.statusNote ? (
        <div className="space-y-0.5 border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] px-2 py-1 text-[10px] leading-snug text-ink3">
          {provenance ? <p>{provenance}</p> : null}
          {draft.statusNote ? <p className="text-ink2">{draft.statusNote}</p> : null}
        </div>
      ) : null}
    </SortableRow>
  );
}
