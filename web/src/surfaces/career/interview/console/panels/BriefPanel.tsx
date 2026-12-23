import { useMemo } from 'react';
import { AlertTriangleIcon, Building2Icon, CheckIcon, Clock3Icon, TargetIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import {
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
  type InterviewBrief,
} from '@/lib/interview/interviewLaunch';
import { StudioStatusChip } from '@/shell/studioPrimitives';
import { studioChrome } from '@/shell/studioChrome';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { recordEvent } from '../sessionTimeline';
import { useStudioSessionData, useStudioSessionMeta } from '../StudioSessionProvider';
import { formatClock } from '../../clockFormat';
import { useClockTick } from '../TransportClock';
import { hostPanel } from '../hostPanel';
import { useFeatureEnabled } from '../consoleConfig';
import { planSections, sectionProgress } from '../logic/sectionTimer';
import { pickTimer, useSoloTimer } from '../soloTimerStore';

export function BriefBody() {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const { brief: sessionBrief } = useStudioSessionData();
  // Until the session is read back the brief shown is the default one, and an
  // edit would carry every default key over the session's real brief.
  const { patch, hydrated } = useStudioSessionMeta();
  const timeboxing = useFeatureEnabled('timeboxing');
  const fallback = useMemo(() => buildInterviewLaunchConfig(defaultInterviewPrepDraft()).brief, []);
  const brief: InterviewBrief = {
    ...fallback,
    ...sessionBrief,
    focus: Array.isArray(sessionBrief?.focus) ? sessionBrief.focus : fallback.focus,
    agenda: Array.isArray(sessionBrief?.agenda) ? sessionBrief.agenda : fallback.agenda,
  };
  // Practice runs have no room: their clock is the solo store.
  const timer = pickTimer(collab.session.interviewRuntime?.timer, useSoloTimer());
  useClockTick(!!timer?.running);
  const configuredDurationMs = brief.durationMinutes * 60_000;
  const hasRuntimeTimer = !!timer && timer.durationMs > 0;
  const durationMs = hasRuntimeTimer ? timer.durationMs : configuredDurationMs;
  const remainingMs = hasRuntimeTimer
    ? timer.running && timer.endsAt != null
      ? Math.max(0, timer.endsAt - Date.now())
      : timer.remainingMs
    : configuredDurationMs;
  const elapsedMs = Math.max(0, durationMs - remainingMs);

  const sections = useMemo(() => planSections(brief.agenda), [brief.agenda]);
  const prog = sectionProgress(sections, elapsedMs);
  const activeIndex = prog.index >= 0 ? prog.index : 0;
  const overBudget = timeboxing && hasRuntimeTimer && prog.remainingMs < 0;
  const progress =
    durationMs > 0 ? Math.min(100, ((durationMs - remainingMs) / durationMs) * 100) : 0;

  // Only the edited field joins the stored brief: the defaults filling the
  // view (a 45-minute agenda, focus, duration) were never the host's choice.
  const patchBrief = (partial: Partial<InterviewBrief>) => {
    if (!hydrated) return;
    patch({ brief: { ...sessionBrief, ...partial } as InterviewBrief });
  };

  return (
    <div className="interview-brief flex h-full min-h-0 flex-col gap-2 overflow-auto">
      <div className="rounded-xl border border-border bg-secondary/45 p-3">
        <div className="flex items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <TargetIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn('truncate font-semibold text-ink', chromeText.sm)}>
              {brief.candidate || 'Candidate not named'}
            </p>
            <p
              className={cn(
                'mt-0.5 flex items-center gap-1 truncate text-muted-foreground',
                chromeText.xs,
              )}
            >
              <Building2Icon className="h-3 w-3 shrink-0" />
              {[brief.role, brief.company].filter(Boolean).join(' · ') || 'Role context not set'}
            </p>
          </div>
          <StudioStatusChip label="TIME" value={`${brief.durationMinutes}m`} tone="accent" />
        </div>
        <label className="mt-3 grid gap-1">
          <span className={studioChrome.fieldLabel}>Decision objective</span>
          <textarea
            value={brief.objective}
            onChange={(event) => patchBrief({ objective: event.target.value })}
            disabled={!hydrated}
            rows={2}
            className={cn(
              'resize-none rounded-xl border border-border bg-card px-2.5 py-2 text-ink outline-none transition focus:border-primary/50',
              chromeText.xs,
            )}
          />
        </label>
      </div>

      <div className="rounded-xl border border-border bg-secondary/35 p-2.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className={studioChrome.sectionLabel}>
            <Clock3Icon className="h-3 w-3 text-primary" /> Run of show
          </span>
          {timeboxing && hasRuntimeTimer && prog.active ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 font-mono text-[length:var(--fs-tight)]',
                overBudget ? 'text-warn' : 'text-muted-foreground',
              )}
            >
              {overBudget ? <AlertTriangleIcon className="h-3 w-3" /> : null}
              {overBudget
                ? `Over by ${formatClock(-prog.remainingMs)}`
                : `${formatClock(prog.remainingMs)} left in ${prog.active.label}`}
            </span>
          ) : (
            <span className="font-mono text-[length:var(--fs-tight)] text-muted-foreground">
              {Math.round(progress)}% elapsed
            </span>
          )}
        </div>
        <div className="mb-2 h-1 shrink-0 overflow-hidden rounded-full bg-muted">
          <div
            className={cn(
              'h-full rounded-full transition-[width]',
              overBudget ? 'bg-warn' : 'bg-primary',
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="grid gap-1">
          {brief.agenda.map((item, index) => {
            const active = index === activeIndex;
            const done = index < activeIndex;
            return (
              <button
                tabIndex={0}
                key={item.id}
                type="button"
                onClick={() => recordEvent('marker', `Agenda · ${item.label}`, undefined, runtime)}
                className={cn(
                  'flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition',
                  active
                    ? overBudget
                      ? 'border-warn/40 bg-warn/10'
                      : 'border-primary/35 bg-primary/10'
                    : 'border-transparent hover:border-border hover:bg-muted/55',
                )}
              >
                <span
                  className={cn(
                    'grid size-5 shrink-0 place-items-center rounded-full font-mono text-[length:var(--fs-2xs)] font-semibold',
                    done
                      ? 'bg-good/12 text-good'
                      : active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted text-muted-foreground',
                  )}
                >
                  {done ? <CheckIcon className="h-3 w-3" /> : index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate font-semibold text-ink', chromeText.xs)}>
                    {item.label}
                  </span>
                  <span className="block truncate text-[length:var(--fs-tight)] text-muted-foreground">
                    {item.detail}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[length:var(--fs-tight)] text-muted-foreground">
                  {item.minutes}m
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export const InterviewBriefPanelBody = hostPanel('Brief', BriefBody);
