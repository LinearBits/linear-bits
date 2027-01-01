/**
 * Prep · Launch — the readiness detail, room access switches and the Start
 * action, shown INSIDE the Session channel before the room exists (one green
 * track carries prep → live). The header CTA mirrors Start; this panel is the
 * detailed view.
 */
import { useEffect, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CheckIcon,
  ChevronRightIcon,
  GaugeIcon,
  GraduationCapIcon,
  Loader2Icon,
  PlayIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useWorkspaceCanvasInterview } from '@/store/workspace';
import {
  GO_LIVE_SIGN_IN_HINT,
  GO_LIVE_SIGN_IN_LABEL,
  openGoLiveSignIn,
  useIsAnonymousHost,
} from '@/hooks/anonymousHost';
import { useInterviewBoardLimitPrompt } from '@/hooks/useInterviewBoardLimitPrompt';
import {
  computePrepReadiness,
  getPrepConfig,
  resetPrepDraft,
  usePrepConfig,
  usePrepDraft,
} from '@/store/interview/prepDraftStore';
import { countLabel } from '@/lib/utils/plural';
import { useFeatureEnabled } from '../../consoleConfig';
import { startPractice } from '../../studioStore';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { RoomAccessFields, prepDefaultsSafe } from './PrepDefaultsPanel';

/** Ask CanvasStage to reveal + focus a prep section card. */
export function requestPrepSectionFocus(kind: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('studio-focus-prep', { detail: { kind } }));
}

export function usePrepStart(): {
  starting: boolean;
  error: string | null;
  /** The room is a database row: an anonymous host is offered sign-in instead. */
  signInRequired: boolean;
  start: () => Promise<void>;
} {
  const runtime = useAppRuntime();
  const canvasInterview = useWorkspaceCanvasInterview();
  const signInRequired = useIsAnonymousHost();
  const { promptUpgrade } = useInterviewBoardLimitPrompt('prep-launch-board-limit');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    if (signInRequired) {
      openGoLiveSignIn();
      return;
    }
    if (!canvasInterview || starting) return;
    setStarting(true);
    setError(null);
    try {
      await canvasInterview.start(getPrepConfig(runtime));
    } catch (err) {
      // Matched by name so this panel does not pull the session module in.
      const isLimit = err instanceof Error && err.name === 'InterviewBoardLimitError';
      const isConflict = err instanceof Error && err.name === 'InterviewRoomConflictError';
      const message =
        isLimit || isConflict
          ? err.message
          : 'The room could not start. Check the connection and try again.';
      setError(message);
      if (isLimit) promptUpgrade(message);
    } finally {
      setStarting(false);
    }
  };

  return { starting, error, signInRequired, start };
}

export function PrepLaunchBody() {
  const draft = usePrepDraft();
  const config = usePrepConfig();
  const { starting, error, signInRequired, start } = usePrepStart();
  const runtime = useAppRuntime();
  const practiceEnabled = useFeatureEnabled('practiceMode');
  const readiness = computePrepReadiness(draft, config);
  const readyCount = readiness.filter((item) => item.done).length;
  const safeDefaults = prepDefaultsSafe(draft);
  const [accessOpen, setAccessOpen] = useState(false);
  // Reset sits beside Start and wipes the whole brief: a second click confirms.
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    if (!confirmReset) return;
    const id = window.setTimeout(() => setConfirmReset(false), 4000);
    return () => window.clearTimeout(id);
  }, [confirmReset]);

  // The readiness chip for candidate-safe defaults deep-links here.
  useEffect(() => {
    const onFocus = (event: Event) => {
      if ((event as CustomEvent<{ kind?: string }>).detail?.kind === 'prep-defaults') {
        setAccessOpen(true);
      }
    };
    window.addEventListener('studio-focus-prep', onFocus);
    return () => window.removeEventListener('studio-focus-prep', onFocus);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-2">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <StudioMetaLabel>Ready room</StudioMetaLabel>
          <p className={cn('truncate font-semibold text-ink', chromeText.sm)}>{config.title}</p>
          <p className={cn('truncate text-muted-foreground', chromeText['2xs'])}>
            {config.durationMinutes}m · {countLabel(config.questions.length, 'question')} ·{' '}
            {countLabel(config.rubric.length, 'criterion', 'criteria')}
          </p>
        </div>
        <span
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full border-2 font-bold',
            readyCount === readiness.length
              ? 'border-good bg-goodbg text-good'
              : 'border-border-brand bg-accentbg studio-accent-ink',
            chromeText.xs,
          )}
        >
          {readyCount}/{readiness.length}
        </span>
      </div>

      <div className="nowheel min-h-0 flex-1 overflow-y-auto">
        <ul className="flex flex-col gap-0.5">
          {readiness.map((item) => (
            <li key={item.id}>
              <button
                tabIndex={0}
                type="button"
                onClick={() => requestPrepSectionFocus(item.panelKind)}
                aria-label={
                  item.done ? `${item.label} — ${item.detail}` : `Open the card: ${item.detail}`
                }
                className="flex w-full items-center gap-2 rounded-theme px-1.5 py-1 text-left transition-colors hover:bg-muted"
              >
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full',
                    item.done ? 'bg-goodbg text-good' : 'bg-warnbg text-warn',
                  )}
                >
                  {item.done ? (
                    <CheckIcon className="h-3 w-3" />
                  ) : (
                    <GaugeIcon className="h-3 w-3" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className={cn('block font-medium text-ink', chromeText.xs)}>
                    {item.label}
                  </span>
                  <span className={cn('block truncate text-muted-foreground', chromeText['2xs'])}>
                    {item.detail}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <section
        data-prep-section="prep-defaults"
        aria-label="Room access"
        className="prep-access shrink-0 rounded-theme border border-border"
      >
        <button
          tabIndex={0}
          type="button"
          aria-expanded={accessOpen}
          onClick={() => setAccessOpen((open) => !open)}
          className="flex w-full items-center gap-2 rounded-theme px-2 py-1.5 text-left transition-colors hover:bg-muted"
        >
          <span
            className={cn(
              'grid size-5 shrink-0 place-items-center rounded-md',
              safeDefaults ? 'bg-goodbg text-good' : 'bg-warnbg text-warn',
            )}
          >
            <ShieldCheckIcon className="h-3 w-3" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className={cn('block font-semibold text-ink', chromeText.xs)}>Room access</span>
            <span className={cn('block truncate text-muted-foreground', chromeText['2xs'])}>
              {safeDefaults ? 'Hints private' : 'Hints visible'} ·{' '}
              {draft.autoRecord ? 'recording on' : 'recording off'} · candidate{' '}
              {draft.settings.guestCanEditCode ? 'edits code' : 'views code'}
            </span>
          </span>
          <ChevronRightIcon
            aria-hidden
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
              accessOpen && 'rotate-90',
            )}
          />
        </button>
        {accessOpen ? (
          <div className="border-t border-border px-2 pb-1.5 pt-1">
            <RoomAccessFields />
          </div>
        ) : null}
      </section>

      {error ? (
        <p role="alert" className={cn('rounded-theme bg-badbg px-2 py-1 text-bad', chromeText.xs)}>
          {error}
        </p>
      ) : null}

      {/* Wraps rather than overflows: in a narrow Launch cell (docked console at
          ~1024px) Reset + Practice + Start do not fit on one line, and the
          non-wrapping row pushed the primary button past the card's own edge
          with its label broken across three lines. Start keeps a legible floor
          and drops to its own full-width row when the three cannot share one. */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <Tooltip
          label={
            confirmReset
              ? 'Click again to clear the brief, questions and agenda'
              : 'Reset every prep field to its default'
          }
        >
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                return;
              }
              setConfirmReset(false);
              resetPrepDraft({ keepBoard: true }, runtime);
            }}
            aria-label={
              confirmReset
                ? 'Confirm reset — clears the brief, questions and agenda'
                : 'Reset every prep field to its default'
            }
            className={cn(
              'inline-flex h-8 items-center gap-1 rounded-theme border px-2 font-medium transition-colors',
              confirmReset
                ? 'border-bad/40 bg-badbg text-bad'
                : 'border-border bg-secondary text-muted-foreground hover:bg-muted hover:text-ink',
              chromeText.xs,
            )}
          >
            <RotateCcwIcon className="h-3 w-3" /> {confirmReset ? 'Reset all?' : 'Reset'}
          </button>
        </Tooltip>
        {practiceEnabled ? (
          <Tooltip label="Solo run-through from the candidate’s seat — no room, no relay">
            <button
              tabIndex={0}
              type="button"
              onClick={() => startPractice(config, runtime)}
              aria-label="Practice — solo run-through from the candidate’s seat, no room, no relay"
              data-testid="prep-launch-practice"
              className={cn(
                'inline-flex h-8 items-center gap-1 rounded-theme border border-border bg-secondary px-2 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-ink',
                chromeText.xs,
              )}
            >
              <GraduationCapIcon className="h-3.5 w-3.5" /> Practice
            </button>
          </Tooltip>
        ) : null}
        <button
          tabIndex={starting ? -1 : 0}
          type="button"
          onClick={() => void start()}
          disabled={starting}
          data-testid="prep-launch-start"
          className={cn(
            'inline-flex h-8 min-w-[8.5rem] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-theme bg-primary font-semibold text-primary-foreground shadow-theme-sm transition-opacity hover:opacity-90 disabled:opacity-60',
            chromeText.sm,
          )}
        >
          {starting ? (
            <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <PlayIcon className="h-3.5 w-3.5" fill="currentColor" />
          )}
          {starting ? 'Opening room…' : signInRequired ? GO_LIVE_SIGN_IN_LABEL : 'Start live room'}
        </button>
        {signInRequired ? (
          <p className={cn('w-full text-muted-foreground', chromeText.xs)}>
            {GO_LIVE_SIGN_IN_HINT}
          </p>
        ) : null}
      </div>
    </div>
  );
}
