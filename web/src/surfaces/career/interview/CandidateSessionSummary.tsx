import { useState } from 'react';
import {
  BriefcaseBusinessIcon,
  CheckCircle2Icon,
  Clock3Icon,
  DownloadIcon,
  FileJsonIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { ConsoleDialog } from './console/overlays';
import { SaveDebriefToJobDialog } from './console/SaveDebriefToJobDialog';
import { QuickLogMistakeButton } from '@/components/shared/QuickLogMistakeButton';
import { createMistakeJournalEntry } from '@/platform/api/learningMistakeApi';
import { useBoardExport } from './console/useBoardExport';
import { formatSessionDuration } from './console/logic/candidateSession';
import { useCandidateSessionEnd } from './useCandidateSessionEnd';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  clearGuestSessionContext,
  useGuestSessionContext,
} from '@/store/session/guestSessionStore';

const ACTION_BTN =
  'inline-flex h-8 items-center gap-1.5 rounded-theme border border-border bg-secondary px-3 font-semibold text-secondary-foreground transition-colors hover:bg-muted hover:text-ink';

/**
 * Candidate end-of-session overlay — when the interviewer ends the live room,
 * the guest gets a graceful wrap-up (session, duration, board export) instead
 * of a silent lock. Dismissible; renders nothing for hosts or mid-session.
 */
export function CandidateSessionSummary() {
  const runtime = useAppRuntime();
  const state = useCandidateSessionEnd();
  const { title } = useGuestSessionContext();
  const { hasBoard, status, doExport } = useBoardExport({ roomOnly: true, hideHints: true });
  const [dismissedAt, setDismissedAt] = useState<number | null>(null);
  const [syncDialogOpen, setSyncDialogOpen] = useState(false);

  if (state.phase !== 'ended') return null;
  if (dismissedAt === state.endedAt) return null;

  const duration = formatSessionDuration(state.endedAt - state.joinedAt);
  const close = () => {
    setDismissedAt(state.endedAt);
    clearGuestSessionContext(runtime);
  };

  return (
    <ConsoleDialog
      open
      onClose={close}
      icon={CheckCircle2Icon}
      title="Interview complete"
      description={title ?? 'Your interviewer has ended the session'}
      footer={
        <button
          tabIndex={0}
          type="button"
          onClick={close}
          className={cn(
            'inline-flex h-8 items-center rounded-theme bg-primary px-3.5 font-semibold text-primary-foreground shadow-theme-sm transition-opacity hover:opacity-90',
            chromeText.xs,
          )}
        >
          Done
        </button>
      }
    >
      <div className="flex flex-col gap-3" data-testid="candidate-session-summary">
        {/* The copy offer is only true when there IS a board to export —
            `hasBoard` gates the export control directly below. */}
        <p className={cn('text-ink2', chromeText.sm)}>
          Thanks for taking the time — nice work in there.
          {hasBoard ? ' You can keep a copy of everything on the board.' : ''}
        </p>
        <div
          className={cn(
            'flex items-center gap-2 rounded-theme border border-border bg-muted/40 px-2.5 py-2 text-muted-foreground',
            chromeText.xs,
          )}
        >
          <Clock3Icon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--good)' }} />
          <span>
            Time in session: <span className="font-semibold text-ink">{duration}</span>
          </span>
        </div>
        {hasBoard ? (
          <div className="flex flex-col gap-1.5">
            <span className={cn('font-semibold text-ink', chromeText.xs)}>Export my work</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                tabIndex={0}
                type="button"
                onClick={() => doExport('md')}
                className={cn(ACTION_BTN, chromeText.xs)}
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                Board notes (Markdown)
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => doExport('json')}
                className={cn(ACTION_BTN, chromeText.xs)}
              >
                <FileJsonIcon className="h-3.5 w-3.5" />
                Board data (JSON)
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setSyncDialogOpen(true)}
                className={cn(ACTION_BTN, chromeText.xs)}
              >
                <BriefcaseBusinessIcon className="h-3.5 w-3.5" />
                Save to Job Tracker
              </button>
              <QuickLogMistakeButton
                sourceKind="mock_interview"
                defaultTitle={title ?? 'Interview session'}
                defaultRootCause="communication"
                className={cn(ACTION_BTN, chromeText.xs)}
                label="Log mistake"
                onSubmit={createMistakeJournalEntry}
              />
            </div>
            {status ? (
              <p role="status" className={cn('text-muted-foreground', chromeText['2xs'])}>
                {status}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setSyncDialogOpen(true)}
              className={cn(ACTION_BTN, chromeText.xs)}
            >
              <BriefcaseBusinessIcon className="h-3.5 w-3.5" />
              Save to Job Tracker
            </button>
            <QuickLogMistakeButton
              sourceKind="mock_interview"
              defaultTitle={title ?? 'Interview session'}
              defaultRootCause="communication"
              className={cn(ACTION_BTN, chromeText.xs)}
              label="Log mistake"
              onSubmit={createMistakeJournalEntry}
            />
          </div>
        )}
      </div>
      <SaveDebriefToJobDialog
        open={syncDialogOpen}
        onClose={() => setSyncDialogOpen(false)}
        defaultTopic={title ?? 'Mock interview'}
        defaultDurationMinutes={Math.max(1, Math.round((state.endedAt - state.joinedAt) / 60_000))}
      />
    </ConsoleDialog>
  );
}
