import {
  ArchiveIcon,
  CalendarClockIcon,
  CheckIcon,
  CopyIcon,
  CopyPlusIcon,
  ExternalLinkIcon,
  MessagesSquareIcon,
  MoreHorizontalIcon,
  PencilIcon,
  RefreshCwIcon,
  Share2Icon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@linearbits/shared/ui/formControls';
import type { CalendlyEventType } from '@/platform/api/calendlyApi';
import { CalChip, InterviewBadge, durationLabel, publicBookingUrl } from './calendlyUi';

const SAMPLE_EVENT_TYPES = [
  {
    title: 'Technical Screen — DSA & Live Code',
    kind: 'interview' as const,
    meta: '45 min · 15m buffer · Auto-creates live interview room',
    path: '/book/tech-screen-45m',
  },
  {
    title: 'System Design Architecture Loop',
    kind: 'interview' as const,
    meta: '60 min · Whiteboard + rubric studio · 4h min notice',
    path: '/book/system-design-60m',
  },
  {
    title: 'Candidate Intro & Prep Call',
    kind: 'meeting' as const,
    meta: '30 min · Google Meet / Zoom · 60-day booking window',
    path: '/book/intro-call-30m',
  },
];

export function EventTypesGuestPreview() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-3 rounded-theme border border-edge bg-panel p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink2">
          Sample event types preview
        </span>
        <span className="rounded-full bg-panel2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink3">
          Illustrative templates
        </span>
      </div>
      <div className="divide-y divide-edge overflow-hidden rounded-lg border border-edge bg-bg">
        {SAMPLE_EVENT_TYPES.map((sample) => (
          <div key={sample.path} className="flex items-start justify-between gap-3 px-3.5 py-2.5">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-accentbg studio-accent-ink">
                {sample.kind === 'interview' ? (
                  <MessagesSquareIcon className="h-3.5 w-3.5" />
                ) : (
                  <CalendarClockIcon className="h-3.5 w-3.5" />
                )}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-semibold text-ink">{sample.title}</span>
                  {sample.kind === 'interview' ? <InterviewBadge /> : null}
                </div>
                <p className="mt-0.5 text-[0.6875rem] text-ink3">{sample.meta}</p>
                <code className="mt-0.5 block text-[0.6875rem] text-ink3">{sample.path}</code>
              </div>
            </div>
            <CalChip>Preview</CalChip>
          </div>
        ))}
      </div>
    </div>
  );
}

interface EventTypeRowProps {
  eventType: CalendlyEventType;
  copied: boolean;
  moreOpen: boolean;
  confirmingRotate: boolean;
  confirmingDelete: boolean;
  busyAction: { id: string; kind: 'rotate' | 'toggle' | 'delete' } | null;
  onCopy: () => void;
  onShare: () => void;
  onEdit: () => void;
  onToggleMore: () => void;
  onDuplicate: () => void;
  onRequestRotate: () => void;
  onCancelRotate: () => void;
  onConfirmRotate: () => void;
  onRequestDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onToggleLink: () => void;
}

export function EventTypeRow({
  eventType: et,
  copied,
  moreOpen,
  confirmingRotate,
  confirmingDelete,
  busyAction,
  onCopy,
  onShare,
  onEdit,
  onToggleMore,
  onDuplicate,
  onRequestRotate,
  onCancelRotate,
  onConfirmRotate,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
  onToggleLink,
}: EventTypeRowProps) {
  return (
    <li className="px-3 py-2.5 sm:px-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-accentbg studio-accent-ink"
        >
          {et.kind === 'interview' ? (
            <MessagesSquareIcon className="h-4 w-4" />
          ) : (
            <CalendarClockIcon className="h-4 w-4" />
          )}
        </span>
        <div className="min-w-0 flex-1 sm:flex sm:items-start sm:gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="truncate text-sm font-semibold text-ink">{et.title}</h3>
              {et.kind === 'interview' ? <InterviewBadge /> : null}
              {!et.linkEnabled ? <CalChip>Link off</CalChip> : null}
            </div>
            <p className="mt-0.5 truncate text-xs text-ink3">
              {durationLabel(et.durationMinutes)} · {et.timezone}
              {et.jobCompany ? ` · ${et.jobCompany}` : ''}
              {et.bufferAfterMin > 0 ? ` · +${et.bufferAfterMin}m buffer` : ''}
            </p>
            <code
              className={cn(
                'mt-0.5 block truncate text-[0.6875rem] text-ink3',
                !et.linkEnabled && 'line-through opacity-60',
              )}
            >
              {publicBookingUrl(et.publicToken)}
            </code>
          </div>
          <div className="-ml-1.5 mt-1.5 flex items-center gap-0.5 sm:ml-0 sm:mt-0 sm:shrink-0">
            <Button variant="ghost" size="xs" onClick={onCopy} className="mr-0.5">
              {copied ? (
                <CheckIcon className="h-3.5 w-3.5" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5" />
              )}
              {copied ? 'Copied' : 'Copy link'}
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={onShare}
              className="mr-0.5 hidden sm:inline-flex"
              aria-label={`Share ${et.title}`}
            >
              <Share2Icon className="h-3.5 w-3.5" /> Share
            </Button>
            <Button variant="quiet" size="icon" asChild>
              <a
                href={publicBookingUrl(et.publicToken)}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${et.title} booking page`}
              >
                <ExternalLinkIcon className="h-4 w-4" />
              </a>
            </Button>
            <Button variant="quiet" size="icon" onClick={onEdit} aria-label={`Edit ${et.title}`}>
              <PencilIcon className="h-4 w-4" />
            </Button>
            <Button
              variant="quiet"
              size="icon"
              onClick={onToggleMore}
              aria-expanded={moreOpen}
              aria-label={`More actions for ${et.title}`}
            >
              <MoreHorizontalIcon className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>

      {moreOpen ? (
        <div className="mt-2 flex flex-wrap items-center gap-1 pl-11">
          {confirmingRotate ? (
            <>
              <span className="text-[0.6875rem] font-medium text-bad">
                The current link stops working.
              </span>
              <Button variant="quiet" size="xs" onClick={onCancelRotate}>
                Keep
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={onConfirmRotate}
                disabled={busyAction !== null}
                aria-label={`Confirm rotate link for ${et.title}`}
              >
                <RefreshCwIcon className="h-3.5 w-3.5" /> Rotate
              </Button>
            </>
          ) : confirmingDelete ? (
            <>
              <span className="max-w-md text-[0.6875rem] font-medium text-bad">
                Archive? New bookings and rescheduling stop. Upcoming invitees can still cancel or
                download their calendar file.
              </span>
              <Button variant="quiet" size="xs" onClick={onCancelDelete}>
                Keep
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={onConfirmDelete}
                disabled={busyAction !== null}
                className="text-bad"
                aria-label={`Confirm archive ${et.title}`}
              >
                <ArchiveIcon className="h-3.5 w-3.5" /> Archive
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="quiet"
                size="xs"
                onClick={onDuplicate}
                disabled={busyAction !== null}
                aria-label={`Duplicate ${et.title}`}
              >
                <CopyPlusIcon className="h-3.5 w-3.5" /> Duplicate
              </Button>
              <Button variant="quiet" size="xs" onClick={onShare} className="sm:hidden">
                <Share2Icon className="h-3.5 w-3.5" /> Share
              </Button>
              <Button
                variant="quiet"
                size="xs"
                loading={busyAction?.id === et.id && busyAction.kind === 'rotate'}
                onClick={onRequestRotate}
                disabled={busyAction !== null}
              >
                {busyAction?.id === et.id && busyAction.kind === 'rotate' ? null : (
                  <RefreshCwIcon className="h-3.5 w-3.5" />
                )}{' '}
                Rotate link
              </Button>
              <Button
                variant="quiet"
                size="xs"
                loading={busyAction?.id === et.id && busyAction.kind === 'toggle'}
                onClick={onToggleLink}
                disabled={busyAction !== null}
              >
                {et.linkEnabled ? 'Disable link' : 'Enable link'}
              </Button>
              <Button
                variant="danger"
                size="xs"
                onClick={onRequestDelete}
                disabled={busyAction !== null}
                aria-label={`Archive ${et.title}`}
              >
                <ArchiveIcon className="h-3.5 w-3.5" /> Archive
              </Button>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}
