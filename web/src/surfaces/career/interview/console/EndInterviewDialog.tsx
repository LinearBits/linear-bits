/**
 * End-of-interview confirmation — replaces the old double-click-to-confirm
 * button with a real dialog that shows a wrap-up checklist before handing the
 * session to debrief mode.
 */
import { useMemo, useState } from 'react';
import { recordEngagement } from '@/lib/analytics/engagement';
import { CheckIcon, CircleIcon, LogOutIcon } from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { ConsoleDialog } from './overlays';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { endInterviewToDebrief } from './endInterviewFlow';
import { computeCoverage } from './logic/questionCoverage';
import { useTimelineEventCount } from './sessionTimeline';
import { useRecorderStatus, useRecorderTake } from './recording/audioRecorder';
import { setStudioOverlay, useStudioField } from './studioStore';
import { useStudioSession } from './StudioSessionProvider';
import { parseNotes } from './logic/noteEntries';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';

function ChecklistRow({ done, label, detail }: { done: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-center gap-2.5 py-1">
      <span
        className={cn(
          'grid size-5 shrink-0 place-items-center rounded-full',
          done ? 'bg-good/15 text-good' : 'bg-muted text-muted-foreground',
        )}
      >
        {done ? <CheckIcon className="h-3 w-3" /> : <CircleIcon className="h-2 w-2" />}
      </span>
      <span className="min-w-0">
        <span className={cn('block font-medium text-ink', chromeText.sm)}>{label}</span>
        <span className={cn('block truncate text-muted-foreground', chromeText.xs)}>{detail}</span>
      </span>
    </li>
  );
}

/**
 * The wrap-up checklist. Its own component so its subscriptions (notes, which
 * change per Notes keystroke; timeline beats; recorder) exist only while the
 * dialog is open — the dialog itself is always mounted.
 */
function EndInterviewChecklist() {
  const session = useStudioSession();
  const recStatus = useRecorderStatus();
  const recTake = useRecorderTake();
  const eventCount = useTimelineEventCount();

  const coverage = useMemo(() => computeCoverage(session.questions), [session.questions]);
  const scored = useMemo(() => session.rubric.filter((c) => c.score > 0).length, [session.rubric]);
  const { entries, freeText } = useMemo(() => parseNotes(session.notes), [session.notes]);
  const hasNotes = entries.length > 0 || freeText.length > 0;
  const audioLive = recStatus === 'recording' || recStatus === 'paused';

  return (
    <ul className="divide-y divide-border-muted rounded-[var(--radius)] border border-border bg-surface-75 px-3">
      <ChecklistRow
        done={coverage.total > 0 && coverage.asked > 0}
        label="Questions"
        detail={
          coverage.total === 0
            ? 'No question bank for this session'
            : `${coverage.asked}/${coverage.total} asked · ${coverage.percent}% covered`
        }
      />
      <ChecklistRow
        done={scored > 0 && scored === session.rubric.length}
        label="Scorecard"
        detail={
          session.rubric.length === 0
            ? 'No rubric configured'
            : `${scored}/${session.rubric.length} criteria scored`
        }
      />
      <ChecklistRow
        done={hasNotes}
        label="Private notes"
        detail={
          hasNotes ? `${entries.length} timestamped entries captured` : 'Nothing captured yet'
        }
      />
      <ChecklistRow
        done={!audioLive && (recTake != null || eventCount > 0)}
        label="Recording"
        detail={
          audioLive
            ? 'Still recording — it stops and finalizes when you end'
            : recTake
              ? 'Audio take saved on this device'
              : eventCount > 0
                ? `${eventCount} timeline beats captured`
                : 'No recording this session'
        }
      />
    </ul>
  );
}

export function EndInterviewDialog() {
  const runtime = useAppRuntime();
  const overlay = useStudioField('overlay');
  const collab = useCanvasCollab();
  const open = overlay === 'end';
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (ending) return;
    setError(null);
    setStudioOverlay(null, runtime);
  };

  const confirm = () => {
    if (ending) return;
    setError(null);
    setEnding(true);
    void endInterviewToDebrief(collab, runtime)
      .then((result) => {
        setEnding(false);
        if (!result.ok) {
          setError(humanizeRequestError(result, 'Could not end the interview.'));
          return;
        }
        recordEngagement('interview_completed', { section: 'interview', feature: 'interview' });
        setStudioOverlay(null, runtime);
      })
      .catch(() => {
        // A throw after the room closed (stopping the take, the end beat) must
        // not leave the dialog stuck on "Ending…" with no way to close it.
        setEnding(false);
        setError('Something went wrong finishing the interview. Close this and check the debrief.');
      });
  };
  const unsaved = collab.session.sessionId == null;

  return (
    <ConsoleDialog
      open={open}
      onClose={close}
      icon={LogOutIcon}
      title="End the interview?"
      description="The room closes for the candidate and the studio switches to debrief."
      initialFocusSelector="[data-autofocus]"
      footer={
        <>
          <button
            tabIndex={ending ? -1 : 0}
            type="button"
            onClick={close}
            disabled={ending}
            data-autofocus
            className={cn(
              'inline-flex h-8 items-center rounded-theme border border-border bg-secondary px-3 font-medium text-ink2 transition-colors hover:bg-muted hover:text-ink disabled:opacity-60',
              chromeText.sm,
            )}
          >
            Keep going
          </button>
          <button
            tabIndex={ending ? -1 : 0}
            type="button"
            onClick={confirm}
            disabled={ending}
            data-testid="studio-end-confirm"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-theme bg-bad px-3 font-semibold text-bad-foreground transition-opacity hover:opacity-90 disabled:opacity-60',
              chromeText.sm,
            )}
          >
            <LogOutIcon className="h-3.5 w-3.5" /> {ending ? 'Ending…' : 'End & debrief'}
          </button>
        </>
      }
    >
      {error ? (
        <Admonition
          type="destructive"
          layout="vertical"
          role="alert"
          className="mb-3"
          description={error}
        />
      ) : null}
      <EndInterviewChecklist />
      {unsaved ? (
        <Admonition
          type="warning"
          layout="vertical"
          role="note"
          className="mt-3"
          description="This interview isn’t saved to your account. Notes and scores stay in this tab only — download the recap from the debrief before you leave."
        />
      ) : (
        <p className={cn('mt-3 text-muted-foreground', chromeText.xs)}>
          You can reopen this interview later from the Past interviews list, and unfinished scores
          stay editable in debrief.
        </p>
      )}
    </ConsoleDialog>
  );
}
