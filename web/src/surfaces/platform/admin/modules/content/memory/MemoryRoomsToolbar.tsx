import { DoorOpenIcon, RefreshCwIcon, SearchIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { ContentEditorToolbar } from '../contentEditorChrome';
import { ProblemMemoryRoomsBookDownload } from './ProblemMemoryRoomsBookDownload';
import {
  MEMORY_ROOM_PUBLISH_STATUSES,
  MEMORY_ROOM_STATUS_LABEL,
  type MemoryRoomPublishStatus,
} from './memoryRoomsApi';
import { STATUS_TONE } from './memoryRoomDraft';

export function MemoryRoomsToolbar({
  error,
  query,
  onQueryChange,
  topic,
  onTopicChange,
  topics,
  refreshing,
  onRefresh,
  status,
  onToggleStatus,
  statusTotals,
  canEdit,
}: {
  error: string;
  query: string;
  onQueryChange: (value: string) => void;
  topic: string;
  onTopicChange: (value: string) => void;
  topics: readonly (readonly [string, string])[];
  refreshing: boolean;
  onRefresh: () => void;
  status: MemoryRoomPublishStatus | '';
  onToggleStatus: (value: MemoryRoomPublishStatus) => void;
  statusTotals: Readonly<Record<MemoryRoomPublishStatus, number>>;
  canEdit: boolean;
}) {
  return (
    <ContentEditorToolbar error={error}>
      <ProblemMemoryRoomsBookDownload />
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_11rem_auto]">
        <label className="relative block">
          <span className="sr-only">Search memory rooms</span>
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
          <input
            type="search"
            className={cn(inputCls, 'pl-9')}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Problem id or title"
          />
        </label>
        <label>
          <span className="sr-only">Filter by topic</span>
          <select
            className={inputCls}
            value={topic}
            onChange={(event) => onTopicChange(event.target.value)}
          >
            <option value="">All topics</option>
            {topics.map(([id, title]) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <button
          tabIndex={refreshing ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={refreshing}
          onClick={onRefresh}
        >
          <RefreshCwIcon className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} /> Refresh
        </button>
      </div>
      <div
        className="flex flex-wrap items-center gap-2 text-[11px] text-ink3"
        role="group"
        aria-label="Filter by publication status"
      >
        <InfoButton
          label="About memory room status"
          icon={DoorOpenIcon}
          className="-my-1"
          info={{
            title: 'Memory room status',
            summary: 'Published by default; review or unpublish withholds a room from learners.',
            points: [
              'Click a status to show only rooms in it; click it again to clear the filter.',
              'Edit a room’s overrides or place its dots, then save or discard the problem’s draft.',
              'Reset returns a problem’s rooms to their authored defaults.',
            ],
            note: 'Every change is audited. Room edits need Content Studio edit.',
          }}
        />
        <span>Status</span>
        {MEMORY_ROOM_PUBLISH_STATUSES.map((value) => (
          <button
            tabIndex={0}
            key={value}
            type="button"
            aria-pressed={status === value}
            className={cn(
              'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
              status === value ? STATUS_TONE[value] : 'border-edge text-ink3',
            )}
            onClick={() => onToggleStatus(value)}
          >
            {MEMORY_ROOM_STATUS_LABEL[value]} {statusTotals[value]}
          </button>
        ))}
      </div>
      {!canEdit ? (
        <p className="text-[11px] text-ink3">
          Content edit access is required to change memory rooms.
        </p>
      ) : null}
    </ContentEditorToolbar>
  );
}
