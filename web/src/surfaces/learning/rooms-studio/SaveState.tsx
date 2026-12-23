import { SaveToAccountNotice } from '@/components/shared/SaveToAccountNotice';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import type { useRoomsStudioAccountState } from '@/surfaces/learning/rooms-studio/useRoomsStudioAccountState';

type SaveStatus = ReturnType<typeof useRoomsStudioAccountState>['status'];

const QUEST_SAVE_TEXT: Record<SaveStatus, string> = {
  temporary: 'Progress lasts for this visit.',
  local: 'Progress is saved in this browser.',
  loading: 'Loading your saved Pro progress…',
  saved: 'Progress saved to your Pro account.',
  saving: 'Saving progress to your Pro account…',
  'load-error': 'Your Pro progress could not be synced.',
  'save-error': 'Your Pro progress could not be synced.',
};

function isSaveError(status: SaveStatus): boolean {
  return status === 'load-error' || status === 'save-error';
}

function SaveStatusLine({
  isQuest,
  completedCount,
  roomCount,
  status,
  onRetry,
}: {
  readonly isQuest: boolean;
  readonly completedCount: number;
  readonly roomCount: number;
  readonly status: SaveStatus;
  readonly onRetry: () => void;
}) {
  if (!isQuest && !isSaveError(status)) return null;
  return (
    <p className="rooms-studio__quest-progress" role="status">
      {isQuest ? (
        <>
          <strong className="rooms-studio__num">
            {completedCount} / {roomCount} doors opened.
          </strong>{' '}
          {QUEST_SAVE_TEXT[status]}
        </>
      ) : (
        'Your saved room could not be synced.'
      )}
      {isSaveError(status) ? (
        <>
          {' '}
          <button tabIndex={0} type="button" className="rooms-studio__save-cta" onClick={onRetry}>
            Try again
          </button>
        </>
      ) : null}
    </p>
  );
}

function RoomsStudioSaveNotice({ isQuest }: { readonly isQuest: boolean }) {
  const access = usePersonalizationAccess({
    source: 'rooms-studio',
    title: 'Keep your 3D Rooms Studio progress with Pro',
    lede: 'Pro saves your Algorithms Quest doors and the room you were exploring across visits and devices.',
  });
  return (
    <SaveToAccountNotice access={access} what={isQuest ? 'your Quest progress' : 'your room'} />
  );
}

/**
 * Where Quest doors and the last room are kept, a retry when syncing failed, and the
 * Pro offer while they stay in this browser. Shown in the room index, or above the
 * guide while the index is hidden.
 */
export function StudioSaveState({
  isQuest,
  completedCount,
  roomCount,
  status,
  onRetry,
}: {
  readonly isQuest: boolean;
  readonly completedCount: number;
  readonly roomCount: number;
  readonly status: SaveStatus;
  readonly onRetry: () => void;
}) {
  return (
    <>
      <SaveStatusLine
        isQuest={isQuest}
        completedCount={completedCount}
        roomCount={roomCount}
        status={status}
        onRetry={onRetry}
      />
      {status === 'local' ? <RoomsStudioSaveNotice isQuest={isQuest} /> : null}
    </>
  );
}
