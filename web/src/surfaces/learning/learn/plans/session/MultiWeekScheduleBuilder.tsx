import { countLabel } from '@/lib/utils/plural';
import { useMemo, useState } from 'react';
import {
  CalendarRangeIcon,
  ChevronDownIcon,
  Loader2Icon,
  PlayIcon,
  SaveIcon,
  SparklesIcon,
} from 'lucide-react';
import { useCatalog } from '@/content/catalogLive';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import { browseBreadcrumbForItem } from '@/content/browse';
import { getProblemCompanyBreadth } from '@/content/companyFrequency';
import type { Difficulty } from '@/content/types';
import {
  buildMultiWeekGenerationParams,
  generateMultiWeekSchedule,
  weeksUntilDate,
  type MultiWeekScheduleCandidate,
} from '@/domain/learn/multiWeekSchedule';
import type { ScheduleGroupBy } from '@/domain/learn/multiWeekParams';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { studioChrome } from '@/shell/studioChrome';
import { useLearningStateResolver } from '@/store/study';
import { useOptionalPlan } from '../PlanContext';
import type { PrepPlan } from '../data/prepPlansApi';
import type { GenerateSessionParams } from '../data/sessionApi';

const WEEK_PRESETS = [2, 4, 8, 12] as const;
const DIFF_OPTIONS: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];

export interface MultiWeekScheduleBuilderProps {
  onPlanCreated: (plan: PrepPlan) => void | Promise<void>;
  onStartRun: (plan: PrepPlan) => void | Promise<void>;
  verdictFor: (itemId: string) => CatalogAccessVerdict;
}

/**
 * Grind-75-style Multi-Week Interview Schedule Generator.
 * Translates `(weeks, hours/week, target date, difficulty mix, grouping)` into
 * a time-budgeted, week-bucketed `prep_plan` persisted via `origin: 'generated'`.
 */
export function MultiWeekScheduleBuilder({
  onPlanCreated,
  onStartRun,
  verdictFor,
}: MultiWeekScheduleBuilderProps) {
  const { catalog } = useCatalog();
  const learningStateFor = useLearningStateResolver();
  const planCtx = useOptionalPlan();
  const repo = planCtx?.repo ?? null;
  const catalogItems = useMemo(
    () => (Array.isArray(catalog?.items) ? catalog.items : []),
    [catalog],
  );

  const [weeks, setWeeks] = useState(8);
  const [hoursPerWeek, setHoursPerWeek] = useState(8);
  const [targetDate, setTargetDate] = useState('');
  const [difficulties, setDifficulties] = useState<Difficulty[]>(['Easy', 'Medium', 'Hard']);
  const [groupBy, setGroupBy] = useState<ScheduleGroupBy>('week');
  const [skipSolved, setSkipSolved] = useState(true);
  const hasLockedCatalogItems = useMemo(
    () => catalogItems.some((item) => item.kind === 'problem' && verdictFor(item.id).locked),
    [catalogItems, verdictFor],
  );
  const [onlyUnlocked, setOnlyUnlocked] = useState(true);
  const effectiveOnlyUnlocked = onlyUnlocked || hasLockedCatalogItems;
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = useMemo<MultiWeekScheduleCandidate[]>(() => {
    const out: MultiWeekScheduleCandidate[] = [];
    for (const item of catalogItems) {
      if (item.kind !== 'problem') continue;
      const crumb = browseBreadcrumbForItem(item.id, catalog);
      const st = learningStateFor(item);
      const freq = getProblemCompanyBreadth(item);
      out.push({
        id: item.id,
        title: item.title,
        difficulty: item.difficulty ?? 'Medium',
        categoryId: crumb.category?.id ?? item.courseId ?? 'general',
        estimatedMinutes: item.estimatedMinutes ?? 0,
        companyCount: freq.companyCount,
        solved: st.completed || st.mastered,
        locked: verdictFor(item.id).locked,
      });
    }
    return out;
  }, [catalog, catalogItems, learningStateFor, verdictFor]);

  const schedule = useMemo(
    () =>
      generateMultiWeekSchedule(candidates, {
        weeks,
        hoursPerWeek,
        difficulties,
        focusCategories: [],
        groupBy,
        skipSolved,
        onlyUnlocked: effectiveOnlyUnlocked,
        ...(targetDate ? { targetDate } : {}),
      }),
    [
      candidates,
      difficulties,
      effectiveOnlyUnlocked,
      groupBy,
      hoursPerWeek,
      skipSolved,
      targetDate,
      weeks,
    ],
  );

  const toggleDifficulty = (d: Difficulty) => {
    setDifficulties((prev) => {
      if (prev.includes(d)) {
        return prev.length > 1 ? prev.filter((x) => x !== d) : prev;
      }
      return [...prev, d];
    });
  };

  const handleDateChange = (nextDate: string) => {
    setTargetDate(nextDate);
    const derived = weeksUntilDate(nextDate);
    if (derived !== null) setWeeks(derived);
  };

  const persistSchedule = async (startImmediately: boolean) => {
    if (!repo || schedule.itemIds.length === 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      const title = `${schedule.config.weeks}-Week Interview Schedule (${countLabel(schedule.totalProblems, 'problem')})`;
      const plan = await repo.create(title, [...schedule.itemIds], {
        origin: 'generated',
        generationParams: {
          budgetMinutes: schedule.totalMinutes,
          seed: `multi-week:${schedule.config.weeks}w:${schedule.config.hoursPerWeek}h`,
          ...buildMultiWeekGenerationParams(schedule),
        } as GenerateSessionParams,
      });
      if (startImmediately) await onStartRun(plan);
      else await onPlanCreated(plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save schedule.');
    } finally {
      setSaving(false);
    }
  };

  const totalHours = Math.max(1, Math.round(schedule.totalMinutes / 60));

  return (
    <section
      data-testid="multi-week-schedule-builder"
      className="studio-surface-card"
      aria-labelledby="multi-week-schedule-title"
    >
      <div className="studio-surface-card__head">
        <div>
          <span className={studioChrome.metaLabel}>grind 75 style planner</span>
          <h2 id="multi-week-schedule-title">Multi-week interview schedule</h2>
        </div>
        <CalendarRangeIcon className="h-4 w-4 text-accent" aria-hidden="true" />
      </div>

      <div className="studio-surface-card__body space-y-4">
        <p className={cn('m-0 text-ink3', chromeText.sm)}>
          Set your interview timeline and weekly hours — we&rsquo;ll build a balanced week-by-week
          roadmap prioritizing Core 75 &amp; high-frequency problems.
        </p>

        {/* Controls Grid */}
        <div className="grid gap-3 sm:grid-cols-2">
          {/* Weeks */}
          <div className="space-y-1.5 rounded-lg border border-edge bg-panel2/60 p-3">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mw-weeks-slider" className="font-medium text-ink">
                Timeline
              </label>
              <span className="font-mono font-semibold tabular-nums text-accent">
                {weeks} {weeks === 1 ? 'week' : 'weeks'}
              </span>
            </div>
            <input
              id="mw-weeks-slider"
              type="range"
              min={1}
              max={16}
              value={weeks}
              onChange={(e) => setWeeks(Number(e.target.value))}
              className="w-full accent-accent"
            />
            <div className="flex flex-wrap gap-1">
              {WEEK_PRESETS.map((preset) => (
                <button
                  tabIndex={0}
                  key={preset}
                  type="button"
                  aria-pressed={weeks === preset}
                  aria-label={`${preset} weeks`}
                  onClick={() => setWeeks(preset)}
                  className={cn(
                    'rounded border px-2 py-0.5 font-mono text-[11px] transition',
                    weeks === preset
                      ? 'border-accent bg-accent/15 font-semibold text-ink'
                      : 'border-edge bg-panel text-ink3 hover:text-ink',
                  )}
                >
                  {preset}w
                </button>
              ))}
            </div>
          </div>

          {/* Hours per week */}
          <div className="space-y-1.5 rounded-lg border border-edge bg-panel2/60 p-3">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="mw-hours-slider" className="font-medium text-ink">
                Weekly pace
              </label>
              <span className="font-mono font-semibold tabular-nums text-accent">
                {hoursPerWeek} hrs / wk
              </span>
            </div>
            <input
              id="mw-hours-slider"
              type="range"
              min={2}
              max={30}
              value={hoursPerWeek}
              onChange={(e) => setHoursPerWeek(Number(e.target.value))}
              className="w-full accent-accent"
            />
            <div className="flex flex-col gap-1 text-[11px] text-ink3">
              <label htmlFor="mw-target-date" className="whitespace-nowrap">
                Target date (optional)
              </label>
              <input
                id="mw-target-date"
                type="date"
                value={targetDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full rounded border border-edge bg-panel px-2 py-1 font-mono text-[11px] text-ink outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        {/* Difficulty + Grouping + Checkboxes */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div
            className="flex items-center gap-1"
            role="group"
            aria-label="Schedule difficulty mix"
          >
            <span className="mr-1 text-ink3">Difficulty:</span>
            {DIFF_OPTIONS.map((d) => {
              const active = difficulties.includes(d);
              return (
                <button
                  tabIndex={0}
                  key={d}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleDifficulty(d)}
                  className={cn(
                    'rounded-md border px-2 py-1 font-medium transition',
                    active
                      ? 'border-accent bg-accent/12 text-ink'
                      : 'border-edge bg-panel text-ink3 hover:text-ink',
                  )}
                >
                  {d}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Schedule grouping">
            <span className="mr-1 text-ink3">Order:</span>
            {(
              [
                { id: 'week', label: 'Balanced spiral' },
                { id: 'topic', label: 'By topic' },
              ] as const
            ).map((opt) => (
              <button
                tabIndex={0}
                key={opt.id}
                type="button"
                aria-pressed={groupBy === opt.id}
                onClick={() => setGroupBy(opt.id)}
                className={cn(
                  'rounded-md border px-2 py-1 font-medium transition',
                  groupBy === opt.id
                    ? 'border-accent bg-accent/12 text-ink'
                    : 'border-edge bg-panel text-ink3 hover:text-ink',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label
            htmlFor="mw-skip-solved"
            className="inline-flex cursor-pointer items-center gap-1.5 text-ink2"
          >
            <input
              id="mw-skip-solved"
              name="mw-skip-solved"
              type="checkbox"
              checked={skipSolved}
              onChange={(e) => setSkipSolved(e.target.checked)}
              className="rounded accent-accent"
            />
            Skip solved
          </label>
          <label
            htmlFor="mw-only-unlocked"
            className="inline-flex cursor-pointer items-center gap-1.5 text-ink2"
          >
            <input
              id="mw-only-unlocked"
              name="mw-only-unlocked"
              type="checkbox"
              checked={effectiveOnlyUnlocked}
              disabled={hasLockedCatalogItems}
              title={
                hasLockedCatalogItems
                  ? 'Your plan cannot open every problem, so locked ones are always left out.'
                  : undefined
              }
              onChange={(e) => setOnlyUnlocked(e.target.checked)}
              className="rounded accent-accent"
            />
            Only open problems
          </label>
        </div>

        {/* Live Schedule Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/30 bg-accent/6 px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 font-semibold text-ink">
              <SparklesIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              {schedule.totalProblems === 0
                ? 'No problems match. Add a difficulty or turn off Skip solved.'
                : `${countLabel(schedule.totalProblems, 'problem')} across ${countLabel(schedule.weekBuckets.length, 'week')}`}
            </span>
            {schedule.totalProblems > 0 ? (
              <span className="font-mono text-ink2">~{totalHours} hrs total</span>
            ) : null}
            <span className="font-mono text-ink3">
              <span className="text-good">{schedule.difficultyCounts.Easy}E</span> ·{' '}
              <span className="text-warn">{schedule.difficultyCounts.Medium}M</span> ·{' '}
              <span className="text-bad">{schedule.difficultyCounts.Hard}H</span>
            </span>
          </div>
          <button
            tabIndex={0}
            type="button"
            aria-expanded={previewExpanded}
            onClick={() => setPreviewExpanded((v) => !v)}
            className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
          >
            <span>{previewExpanded ? 'Hide breakdown' : 'Preview weeks'}</span>
            <ChevronDownIcon
              className={cn('h-3.5 w-3.5 transition-transform', previewExpanded && 'rotate-180')}
              aria-hidden="true"
            />
          </button>
        </div>

        {/* Collapsible Week Breakdown */}
        {previewExpanded && schedule.weekBuckets.length > 0 ? (
          <div className="grid max-h-60 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {schedule.weekBuckets.map((bucket) => (
              <div
                key={bucket.week}
                className="rounded-lg border border-edge bg-panel px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between font-semibold text-ink">
                  <span>{bucket.label}</span>
                  <span className="font-mono text-[11px] font-normal text-ink3">
                    {countLabel(bucket.itemIds.length, 'problem')} · ~
                    {Math.round((bucket.totalMinutes / 60) * 10) / 10}h
                  </span>
                </div>
                <div className="mt-1 truncate text-[11px] text-ink3">
                  {bucket.itemIds
                    .slice(0, 3)
                    .map((id) => catalog.getItem(id)?.title ?? id)
                    .join(' · ')}
                  {bucket.itemIds.length > 3 ? ` +${bucket.itemIds.length - 3} more` : ''}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="m-0 text-xs text-bad">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            disabled={schedule.totalProblems === 0 || saving}
            onClick={() => void persistSchedule(true)}
            data-testid="multi-week-start-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-accent-contrast transition hover:opacity-90 disabled:opacity-40"
          >
            {saving ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <PlayIcon className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Create &amp; Start Week 1
          </button>
          <button
            tabIndex={0}
            type="button"
            disabled={schedule.totalProblems === 0 || saving}
            onClick={() => void persistSchedule(false)}
            data-testid="multi-week-save-btn"
            className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-panel2 px-3 py-2 text-xs font-medium text-ink transition hover:border-accent/50 disabled:opacity-40"
          >
            <SaveIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Save schedule
          </button>
        </div>
      </div>
    </section>
  );
}
