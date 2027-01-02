import { useEffect, useId, useMemo, useState } from 'react';
import {
  CheckCircle2Icon,
  ClipboardCheckIcon,
  CopyIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  TimerIcon,
} from 'lucide-react';
import { SidePanel } from '@linearbits/design/ui/SectionedDialog';
import { Tooltip } from '@linearbits/design/components';
import {
  computeInterviewPhaseState,
  evaluateInterviewRubric,
  formatInterviewDebriefMarkdown,
  formatTimerClock,
  INTERVIEW_PRESETS,
  INTERVIEW_RUBRIC_AXES,
  type InterviewPresetId,
  type RubricAxisId,
  type RubricScores,
} from '@/domain/learn/interviewMode';
import { inferPatternDefenseKit } from '@/domain/learn/edgeCaseChecklist';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { cn } from '@/lib/utils/cn';

type InterviewTab = 'clarify' | 'edges' | 'rubric';

const DEFAULT_RUBRIC: RubricScores = {
  problemSolving: 3,
  coding: 3,
  edgeCases: 3,
  communication: 3,
};

const URGENCY_CHIP = {
  calm: 'border-accent/35 bg-accent-bg text-accent',
  warning: 'border-warn/40 bg-warnbg text-warn',
  critical: 'border-bad/40 bg-badbg text-bad',
  overtime: 'border-bad/50 bg-badbg text-bad',
} as const;

const VERDICT_TONE = {
  good: 'border-good/35 bg-goodbg text-good',
  accent: 'border-accent/35 bg-accent-bg text-accent',
  warn: 'border-warn/35 bg-warnbg text-warn',
  bad: 'border-bad/35 bg-badbg text-bad',
} as const;

export interface InterviewModeTriggerProps {
  readonly problemId: string;
  readonly problemTitle: string;
  readonly patternHints: readonly (string | undefined)[];
}

/**
 * Studio Interview Mode: live 4-phase countdown timer (Clarify -> Approach -> Code -> Verify),
 * tailored Clarifying Questions, Pre-Submit Edge-Case Defense Checklist, and 4-Axis Self-Rubric.
 */
export function InterviewModeTrigger({
  problemId,
  problemTitle,
  patternHints,
}: InterviewModeTriggerProps) {
  const [open, setOpen] = useState(false);
  const [presetId, setPresetId] = useState<InterviewPresetId>('standard-45');
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [tab, setTab] = useState<InterviewTab>('clarify');
  const [checkedClarify, setCheckedClarify] = useState<ReadonlySet<string>>(() => new Set());
  const [checkedEdges, setCheckedEdges] = useState<ReadonlySet<string>>(() => new Set());
  const [scores, setScores] = useState<RubricScores>(DEFAULT_RUBRIC);
  const [debriefNotes, setDebriefNotes] = useState('');
  const tabsId = useId();
  const { copied, copy } = useCopyFeedback(1800);

  // Reset per-problem session cleanly when switching problems.
  useEffect(() => {
    setRunning(false);
    setElapsedSec(0);
    setCheckedClarify(new Set());
    setCheckedEdges(new Set());
    setScores(DEFAULT_RUBRIC);
    setDebriefNotes('');
  }, [problemId]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const preset = INTERVIEW_PRESETS.find((item) => item.id === presetId) ?? INTERVIEW_PRESETS[2]!;
  const phaseState = useMemo(
    () => computeInterviewPhaseState(preset.durationMinutes, elapsedSec),
    [preset.durationMinutes, elapsedSec],
  );
  const kit = useMemo(() => inferPatternDefenseKit(patternHints), [patternHints]);
  const verdict = useMemo(() => evaluateInterviewRubric(scores), [scores]);

  const toggleItem = (
    setter: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>,
    id: string,
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const setAxisScore = (axis: RubricAxisId, value: 1 | 2 | 3 | 4) => {
    setScores((prev) => ({ ...prev, [axis]: value }));
  };

  const resetTimer = () => {
    setRunning(false);
    setElapsedSec(0);
  };

  const startOrOpen = () => {
    if (!open && elapsedSec === 0) setRunning(true);
    setOpen(true);
  };

  const debriefMarkdown = useMemo(
    () =>
      formatInterviewDebriefMarkdown({
        problemTitle,
        presetLabel: preset.label,
        elapsedSec,
        scores,
        clarifyingChecked: checkedClarify.size,
        clarifyingTotal: kit.clarifyingQuestions.length,
        edgeCasesChecked: checkedEdges.size,
        edgeCasesTotal: kit.edgeCases.length,
        notes: debriefNotes,
      }),
    [
      checkedClarify.size,
      checkedEdges.size,
      debriefNotes,
      elapsedSec,
      kit.clarifyingQuestions.length,
      kit.edgeCases.length,
      preset.label,
      problemTitle,
      scores,
    ],
  );

  const activeSession = running || elapsedSec > 0;

  return (
    <>
      <Tooltip
        label={
          activeSession
            ? `Interview Mode · ${phaseState.current.spec.shortLabel} (${formatTimerClock(phaseState.remainingSec)} left)`
            : 'Open Interview Mode (timer, clarifying questions, edge cases & rubric)'
        }
        side="bottom"
      >
        <button
          tabIndex={0}
          type="button"
          data-testid="interview-mode-trigger"
          onClick={startOrOpen}
          className={cn(
            'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-[color,border-color,background-color,transform] duration-150 active:scale-[0.98]',
            activeSession
              ? URGENCY_CHIP[phaseState.urgency]
              : 'border-edge bg-panel2/70 text-ink2 hover:border-border-control-hover hover:text-ink',
          )}
        >
          <TimerIcon className="size-3.5" aria-hidden="true" />
          <span className="font-mono tabular-nums">
            {activeSession ? formatTimerClock(phaseState.remainingSec) : 'Interview'}
          </span>
          {activeSession ? (
            <span className="hidden text-xs sm:inline">· {phaseState.current.spec.shortLabel}</span>
          ) : null}
        </button>
      </Tooltip>

      <SidePanel
        open={open}
        onClose={() => setOpen(false)}
        size="large"
        title={`Interview Mode · ${problemTitle}`}
        bodyClassName="space-y-4"
      >
        {/* Live Countdown & Phase Pacer */}
        <section
          aria-label="Interview timer and phase pacer"
          className="space-y-3 rounded-lg border border-border-default bg-surface-100 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Round duration"
            >
              {INTERVIEW_PRESETS.map((item) => {
                const selected = item.id === presetId;
                return (
                  <button
                    key={item.id}
                    tabIndex={0}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setPresetId(item.id);
                      setElapsedSec(0);
                      setRunning(false);
                    }}
                    className={cn(
                      'rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                      selected
                        ? 'border-accent bg-accent-bg text-accent'
                        : 'border-edge bg-bg text-ink2 hover:text-ink',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                tabIndex={0}
                type="button"
                data-testid="interview-timer-toggle"
                onClick={() => setRunning((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-md bg-primary-solid px-2.5 py-1.5 text-xs font-semibold text-primary-solid-foreground transition-[background-color,transform] duration-150 hover:bg-primary-solid-hover active:scale-[0.98]"
              >
                {running ? (
                  <>
                    <PauseIcon className="size-3.5" aria-hidden="true" /> Pause
                  </>
                ) : (
                  <>
                    <PlayIcon className="size-3.5" aria-hidden="true" />{' '}
                    {elapsedSec > 0 ? 'Resume' : 'Start'}
                  </>
                )}
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={resetTimer}
                aria-label="Reset interview timer"
                className="inline-flex items-center gap-1 rounded-md border border-edge bg-bg px-2 py-1.5 text-xs font-medium text-ink2 hover:text-ink"
              >
                <RotateCcwIcon className="size-3.5" aria-hidden="true" /> Reset
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-baseline gap-2.5">
              <span
                data-testid="interview-clock-readout"
                className="font-mono text-2xl font-semibold tabular-nums text-ink"
              >
                {phaseState.isOvertime ? '00:00' : formatTimerClock(phaseState.remainingSec)}
              </span>
              <span className="text-xs text-ink2">
                {phaseState.isOvertime
                  ? 'Overtime — wrap up and explain complexity.'
                  : `Phase: ${phaseState.current.spec.label} (${formatTimerClock(phaseState.phaseRemainingSec)} left)`}
              </span>
            </div>
            <span className="rounded-md border border-edge bg-panel2 px-2 py-0.5 text-xs font-medium text-ink2">
              {kit.patternLabel} kit
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1.5" role="list" aria-label="Interview phases">
            {phaseState.timeline.map((entry, idx) => {
              const active = idx === phaseState.currentIndex && !phaseState.isOvertime;
              const done = idx < phaseState.currentIndex || phaseState.isOvertime;
              return (
                <div
                  key={entry.spec.id}
                  role="listitem"
                  className={cn(
                    'rounded-md border px-2 py-1.5 text-xs',
                    active
                      ? 'border-accent bg-accent-bg text-ink'
                      : done
                        ? 'border-good/30 bg-goodbg text-good'
                        : 'border-edge bg-bg text-ink3',
                  )}
                >
                  <span className="block font-semibold">{entry.spec.shortLabel}</span>
                  <span className="font-mono text-xs tabular-nums">
                    {Math.round(entry.durationSec / 60)}m
                  </span>
                </div>
              );
            })}
          </div>
          <p className="m-0 text-xs text-ink2">{phaseState.current.spec.guidance}</p>
        </section>

        {/* Sub-Tabs: Clarify / Edge Cases / Self-Rubric */}
        <div
          role="tablist"
          aria-label="Interview checklist sections"
          className="inline-flex w-full items-center gap-1 rounded-lg border border-edge bg-panel2/60 p-1"
        >
          {(
            [
              {
                id: 'clarify',
                label: `Clarify (${checkedClarify.size}/${kit.clarifyingQuestions.length})`,
                icon: ClipboardCheckIcon,
              },
              {
                id: 'edges',
                label: `Edge Cases (${checkedEdges.size}/${kit.edgeCases.length})`,
                icon: ShieldCheckIcon,
              },
              {
                id: 'rubric',
                label: `Self-Rubric (${verdict.average}/4)`,
                icon: CheckCircle2Icon,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                id={`${tabsId}-${item.id}`}
                role="tab"
                type="button"
                tabIndex={active ? 0 : -1}
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={cn(
                  'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  active ? 'bg-panel text-ink shadow-xs' : 'text-ink3 hover:text-ink',
                )}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'clarify' ? (
          <div className="space-y-2" role="tabpanel" aria-labelledby={`${tabsId}-clarify`}>
            <p className="m-0 text-xs text-ink2">
              Ask these before typing code — strong candidates lock down constraints in the first 3
              minutes.
            </p>
            <ul className="space-y-1.5">
              {kit.clarifyingQuestions.map((item) => {
                const checked = checkedClarify.has(item.id);
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-edge bg-surface-100 p-2.5 hover:border-border-control-hover">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(setCheckedClarify, item.id)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0">
                        <span
                          className={cn(
                            'block text-xs font-medium',
                            checked ? 'text-ink3 line-through' : 'text-ink',
                          )}
                        >
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink3">{item.why}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {tab === 'edges' ? (
          <div className="space-y-2" role="tabpanel" aria-labelledby={`${tabsId}-edges`}>
            <p className="m-0 text-xs text-ink2">
              Dry-run your code mentally against each case before pressing Submit.
            </p>
            <ul className="space-y-1.5">
              {kit.edgeCases.map((item) => {
                const checked = checkedEdges.has(item.id);
                return (
                  <li key={item.id}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-edge bg-surface-100 p-2.5 hover:border-border-control-hover">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleItem(setCheckedEdges, item.id)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0">
                        <span
                          className={cn(
                            'block text-xs font-medium',
                            checked ? 'text-ink3 line-through' : 'text-ink',
                          )}
                        >
                          {item.label}
                        </span>
                        <span className="mt-0.5 block text-xs text-ink3">{item.why}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {tab === 'rubric' ? (
          <div className="space-y-3" role="tabpanel" aria-labelledby={`${tabsId}-rubric`}>
            <div
              className={cn(
                'flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3',
                VERDICT_TONE[verdict.tone],
              )}
            >
              <div>
                <span className="block text-xs font-semibold">
                  Self-Signal: {verdict.signal} ({verdict.average}/4)
                </span>
                <span className="mt-0.5 block text-xs opacity-90">{verdict.summary}</span>
              </div>
              <button
                tabIndex={0}
                type="button"
                onClick={() => void copy(debriefMarkdown)}
                className="inline-flex items-center gap-1.5 rounded-md border border-current/25 bg-panel px-2.5 py-1.5 text-xs font-semibold text-ink transition-transform active:scale-[0.98]"
              >
                <CopyIcon className="size-3.5" aria-hidden="true" />
                <span>{copied ? 'Copied debrief' : 'Copy debrief (.md)'}</span>
              </button>
            </div>

            <div className="space-y-2">
              {INTERVIEW_RUBRIC_AXES.map((axis) => (
                <div key={axis.id} className="rounded-lg border border-edge bg-surface-100 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">{axis.label}</span>
                    <div
                      className="inline-flex items-center gap-1"
                      role="group"
                      aria-label={axis.label}
                    >
                      {([1, 2, 3, 4] as const).map((val) => {
                        const active = scores[axis.id] === val;
                        return (
                          <button
                            key={val}
                            tabIndex={0}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setAxisScore(axis.id, val)}
                            className={cn(
                              'size-7 rounded-md border font-mono text-xs font-semibold transition-colors',
                              active
                                ? 'border-accent bg-accent-bg text-accent'
                                : 'border-edge bg-bg text-ink2 hover:text-ink',
                            )}
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <p className="m-0 mt-1 text-xs text-ink3">{axis.prompt}</p>
                </div>
              ))}
            </div>

            <label className="block">
              <span className="mb-1 block text-xs font-medium text-ink2">
                Post-round takeaway note
              </span>
              <textarea
                rows={2}
                value={debriefNotes}
                onChange={(event) => setDebriefNotes(event.target.value)}
                placeholder="What would make this 2× faster or cleaner next time?"
                className="w-full rounded-md border border-edge bg-bg p-2.5 text-xs text-ink placeholder:text-ink3 focus-visible:outline-2 focus-visible:outline-accent"
              />
            </label>
          </div>
        ) : null}
      </SidePanel>
    </>
  );
}
