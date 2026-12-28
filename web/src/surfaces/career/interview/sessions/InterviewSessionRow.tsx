import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowUpRightIcon,
  LayoutGridIcon,
  Trash2Icon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@linearbits/shared/ui/formControls';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import { PhaseChip } from './InterviewPhaseChip';
import { candidateInitials, phaseOf, rowAction } from './InterviewSessionTypes';

export interface InterviewSessionRowProps {
  session: InterviewSummary;
  confirming: boolean;
  deleting: boolean;
  deletingAny: boolean;
  onOpen: (session: InterviewSummary) => void;
  onStartDelete: (id: string) => void;
  onConfirmDelete: (session: InterviewSummary) => void;
  onCancelDelete: () => void;
  /** Archive a working-list row, or restore an archived one. */
  onToggleArchive?: ((session: InterviewSummary) => void) | undefined;
  archiving?: boolean | undefined;
}

export function InterviewSessionRow({
  session,
  confirming,
  deleting,
  deletingAny,
  onOpen,
  onStartDelete,
  onConfirmDelete,
  onCancelDelete,
  onToggleArchive,
  archiving = false,
}: InterviewSessionRowProps) {
  const phase = phaseOf(session);
  const isStudy = session.purpose === 'study';
  const candidate = session.brief?.candidate?.trim() || session.title;
  const role = session.brief?.role?.trim();
  const company = session.brief?.company?.trim();
  // An interview draft opens its prep (launching it opens this board); a study
  // draft has no prep, so it only goes.
  const canOpen = phase !== 'draft' || !isStudy;
  // Drafts and finished rooms can go; a live room is ended first.
  const canDelete = phase !== 'live';
  const action = rowAction(phase, isStudy, candidate);
  const archived = Boolean(session.archivedAt);
  const subtitle = isStudy
    ? 'Shared problems · Memory cards · Discussion'
    : [role, company].filter(Boolean).join(' · ') ||
      (phase !== 'draft' ? 'Role not set' : 'Not started');
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
  }, [confirming]);
  // Archiving a live room only hides it: guests can still join and it keeps
  // its board slot. Say so before it leaves the working list.
  const [confirmingArchive, setConfirmingArchive] = useState(false);
  const archiveConfirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmingArchive) archiveConfirmRef.current?.focus();
  }, [confirmingArchive]);

  return (
    <li
      className={cn(
        'relative flex items-center gap-3 px-3 py-2.5 transition sm:px-4',
        canOpen && 'hover:bg-panel2',
      )}
    >
      <span
        aria-hidden
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-panel2 text-xs font-bold text-ink2"
      >
        {isStudy ? <LayoutGridIcon className="h-4 w-4" /> : candidateInitials(candidate)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate text-sm font-semibold text-ink">{candidate}</span>
          {isStudy ? (
            <span className="rounded-full bg-[color-mix(in_srgb,var(--accent)_13%,transparent)] px-2 py-0.5 text-xs font-semibold text-ink2">
              Study board
            </span>
          ) : null}
          <PhaseChip phase={phase} study={isStudy} />
          {archived ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-panel2 px-2 py-0.5 text-xs font-medium text-ink3">
              <ArchiveIcon aria-hidden className="h-3 w-3" />
              Archived
            </span>
          ) : null}
        </div>
        <p className="truncate text-xs text-ink3">
          {subtitle}
          <span className="sm:hidden"> · {relativeTime(session.updatedAt)}</span>
        </p>
      </div>
      <span className="hidden shrink-0 text-xs tabular-nums text-ink3 sm:block">
        {relativeTime(session.updatedAt)}
      </span>
      {canOpen && !confirming ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onOpen(session)}
          aria-label={action.ariaLabel}
          // Stretched hit area: the whole row opens the room.
          className="shrink-0 after:absolute after:inset-0 after:content-['']"
        >
          {action.label}
          <ArrowUpRightIcon className="h-3.5 w-3.5" />
        </Button>
      ) : null}
      {onToggleArchive && !confirming && confirmingArchive ? (
        <span
          className="relative z-10 flex shrink-0 items-center gap-1"
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            setConfirmingArchive(false);
          }}
        >
          <span className="text-xs text-ink3">Still live — guests can join. Archive?</span>
          <Button
            ref={archiveConfirmRef}
            variant="ghost"
            size="sm"
            onClick={() => {
              setConfirmingArchive(false);
              onToggleArchive(session);
            }}
            aria-label={`Confirm archive ${candidate}`}
          >
            Archive
          </Button>
          <Button
            variant="quiet"
            size="sm"
            onClick={() => setConfirmingArchive(false)}
            aria-label={`Keep ${candidate} in the list`}
          >
            Cancel
          </Button>
        </span>
      ) : null}
      {onToggleArchive && !confirming && !confirmingArchive ? (
        // Above the stretched open target, or the row swallows the click.
        <span className="relative z-10 shrink-0">
          <Tooltip label={archived ? 'Restore from the archive' : 'Archive for reference'}>
            <Button
              variant="quiet"
              size="icon"
              loading={archiving}
              disabled={deletingAny}
              onClick={() =>
                phase === 'live' && !archived
                  ? setConfirmingArchive(true)
                  : onToggleArchive(session)
              }
              aria-label={`${archived ? 'Restore' : 'Archive'} ${candidate}`}
            >
              {archiving ? null : archived ? (
                <ArchiveRestoreIcon className="h-4 w-4" />
              ) : (
                <ArchiveIcon className="h-4 w-4" />
              )}
            </Button>
          </Tooltip>
        </span>
      ) : null}
      {canDelete ? (
        // Above the stretched open target, or the row swallows the click.
        <span
          className="relative z-10 flex shrink-0 items-center gap-1"
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || deleting) return;
            event.preventDefault();
            onCancelDelete();
          }}
        >
          {confirming ? (
            <>
              <span className="text-xs text-ink3">Delete?</span>
              <Button
                ref={confirmRef}
                variant="danger"
                size="sm"
                loading={deleting}
                onClick={() => onConfirmDelete(session)}
                aria-label={`Confirm delete ${candidate}`}
              >
                Confirm
              </Button>
              <Button
                variant="quiet"
                size="sm"
                disabled={deleting}
                onClick={onCancelDelete}
                aria-label={`Keep ${candidate}`}
              >
                Cancel
              </Button>
            </>
          ) : (
            <Tooltip label="Delete">
              <Button
                variant="quiet"
                size="icon"
                disabled={deletingAny}
                onClick={() => onStartDelete(session.id)}
                aria-label={`Delete ${candidate}`}
              >
                <Trash2Icon className="h-4 w-4" />
              </Button>
            </Tooltip>
          )}
        </span>
      ) : null}
    </li>
  );
}
