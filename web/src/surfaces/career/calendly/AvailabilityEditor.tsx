import { useMemo, useRef, useState } from 'react';
import { Copy, Plus, Sparkles, TriangleAlert, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/components/shared/formControls';
import {
  AvailabilityRulesChangedError,
  replaceRules,
  upsertOverride,
  deleteOverride,
  type CalendlyOverride,
  type CalendlyRuleInput,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  invalidateAccountQueries,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import {
  calendarConnectionsQuery,
  calendlyAvailabilityQuery,
  isAwaitingRead,
} from '@/platform/api/queries/calendlyQueries';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import {
  CalBar,
  CalCard,
  CalChip,
  CalEmpty,
  CalLoading,
  DAY_NAMES,
  Field,
  Select,
  TextInput,
  dateInputOffset,
  formatDateKey,
  hhmmToMinutes,
  minutesToHHMM,
} from './calendlyUi';
import { WeeklyTimelineHeatmap } from './WeeklyTimelineHeatmap';

export interface DayRange {
  start: number;
  end: number;
}

export interface DayRow {
  enabled: boolean;
  ranges: DayRange[];
}

const DEFAULT_RANGE: DayRange = { start: 540, end: 1020 };

function defaultDays(): DayRow[] {
  // Mon–Fri 09:00–17:00 on by default; weekends off.
  return Array.from({ length: 7 }, (_, d) => ({
    enabled: d >= 1 && d <= 5,
    ranges: [{ ...DEFAULT_RANGE }],
  }));
}

interface SchedulePreset {
  id: string;
  label: string;
  description: string;
  createDays: () => DayRow[];
}

const SCHEDULE_PRESETS: readonly SchedulePreset[] = [
  {
    id: 'standard-9-5',
    label: 'Standard 9–5',
    description: 'Mon–Fri 09:00–17:00, weekends off',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d >= 1 && d <= 5,
        ranges: [{ start: 540, end: 1020 }],
      })),
  },
  {
    id: 'afternoon-1-5',
    label: 'Afternoon Focus 1–5pm',
    description: 'Mon–Fri 13:00–17:00 (mornings protected for deep work)',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d >= 1 && d <= 5,
        ranges: [{ start: 780, end: 1020 }],
      })),
  },
  {
    id: 'evening-mentorship',
    label: 'Evening Mentorship',
    description: 'Mon–Thu 17:00–21:00 + Sat 10:00–16:00',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => {
        if (d >= 1 && d <= 4) {
          return { enabled: true, ranges: [{ start: 1020, end: 1260 }] };
        }
        if (d === 6) {
          return { enabled: true, ranges: [{ start: 600, end: 960 }] };
        }
        return { enabled: false, ranges: [{ start: 540, end: 1020 }] };
      }),
  },
  {
    id: 'weekend-clinic',
    label: 'Weekend Focus',
    description: 'Sat–Sun 10:00–16:00, weekdays off',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d === 0 || d === 6,
        ranges: [{ start: 600, end: 960 }],
      })),
  },
  {
    id: 'open-schedule',
    label: 'Extended 8am–6pm',
    description: 'Mon–Fri 08:00–18:00, maximum booking slots',
    createDays: () =>
      Array.from({ length: 7 }, (_, d) => ({
        enabled: d >= 1 && d <= 5,
        ranges: [{ start: 480, end: 1080 }],
      })),
  },
];

/** First problem with a day's ranges, or null when they are valid. */
function dayRangeProblem(day: string, ranges: DayRange[]): string | null {
  const len = ranges.length;
  if (len === 0) return null;
  if (len === 1) {
    const r = ranges[0]!;
    return r.end <= r.start ? `${day}: end time must be after start time.` : null;
  }
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  for (let i = 0; i < len; i += 1) {
    if (sorted[i]!.end <= sorted[i]!.start) return `${day}: end time must be after start time.`;
  }
  for (let i = 1; i < len; i += 1) {
    if (sorted[i]!.start < sorted[i - 1]!.end)
      return `${day}: hours overlap — merge or adjust them.`;
  }
  return null;
}

/**
 * The block "Add hours" appends: an hour, an hour after the day's latest end.
 * Clamping the start to 23:00 put it before a block ending at 23:30, which the
 * save check then rejected as an overlap. Null when the day ends at midnight.
 */
export function nextRangeAfter(ranges: readonly DayRange[]): DayRange | null {
  if (ranges.length === 0) return { ...DEFAULT_RANGE };
  let latestEnd = ranges[0]!.end;
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i]!.end > latestEnd) latestEnd = ranges[i]!.end;
  }
  if (latestEnd >= 1440) return null;
  const start = Math.min(latestEnd + 60, Math.max(latestEnd, 1380));
  return { start, end: Math.min(start + 60, 1440) };
}

/** Days from today to the coming Monday (a week out when today is Monday). */
export function daysUntilNextMonday(today: Date = new Date()): number {
  return (8 - today.getDay()) % 7 || 7;
}

/** "18½ hr/week" style total across enabled days. */
function weeklyTotalLabel(days: DayRow[]): string | null {
  let minutes = 0;
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (d?.enabled) {
      for (let j = 0; j < d.ranges.length; j++) {
        const r = d.ranges[j];
        if (r && r.end > r.start) {
          minutes += r.end - r.start;
        }
      }
    }
  }
  if (minutes <= 0) return null;
  const hours = minutes / 60;
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)} hr/week`;
}

function ruleInputs(rules: readonly CalendlyRuleInput[]): CalendlyRuleInput[] {
  return rules.map(({ dayOfWeek, startMinute, endMinute }) => ({
    dayOfWeek,
    startMinute,
    endMinute,
  }));
}

/** A brand-new owner keeps the Mon–Fri default; saved rules load exactly as stored, every
 * range per day, so a split schedule survives the next save intact. */
function daysFromRules(rules: readonly CalendlyRuleInput[]): DayRow[] {
  if (rules.length === 0) return defaultDays();
  return defaultDays().map((row, d) => {
    const ranges = rules
      .filter((r) => r.dayOfWeek === d)
      .sort((a, b) => a.startMinute - b.startMinute)
      .map((r) => ({ start: r.startMinute, end: r.endMinute }));
    return ranges.length > 0 ? { enabled: true, ranges } : { ...row, enabled: false };
  });
}

const byDate = (a: CalendlyOverride, b: CalendlyOverride) => a.onDate.localeCompare(b.onDate);

const NO_OVERRIDES: CalendlyOverride[] = [];

export function AvailabilityEditor({ canWrite }: { canWrite: boolean }) {
  const identity = useAccountIdentity();
  // Owner-only endpoint. Guests can see the panel (with writes disabled), but
  // reading it only produced a 401 and a spurious "couldn't load" error.
  const availability = useAccountQuery(canWrite ? calendlyAvailabilityQuery : null);
  const loaded = canWrite ? availability.data : undefined;
  const loading = canWrite && isAwaitingRead(availability);
  const loadError = canWrite && availability.isError;
  const overrides = loaded?.overrides ?? NO_OVERRIDES;
  const [days, setDays] = useState<DayRow[]>(defaultDays);
  const [mutation, setMutation] = useState<'save' | 'add' | 'remove' | null>(null);
  const mutationRef = useRef(false);
  const mutating = mutation !== null;
  const saving = mutation === 'save';
  const [status, setStatus] = useState<string | null>(null);
  const [starterHoursDraft, setStarterHoursDraft] = useState(false);
  // The rules the draft started from (first load for this account, or last save): a save
  // names them so the server refuses to overwrite hours changed elsewhere. Re-reads leave it.
  const [baseline, setBaseline] = useState<{ identity: string; rules: CalendlyRuleInput[] }>();
  if (loaded && baseline?.identity !== identity) {
    setBaseline({ identity, rules: ruleInputs(loaded.rules) });
    setDays(daysFromRules(loaded.rules));
    setStarterHoursDraft(loaded.rules.length === 0);
  }

  const [ovDate, setOvDate] = useState(dateInputOffset(1));
  const [ovBlocked, setOvBlocked] = useState(true);
  const [ovStart, setOvStart] = useState('09:00');
  const [ovEnd, setOvEnd] = useState('17:00');
  const ovSaving = mutation === 'add';
  const [ovError, setOvError] = useState<string | null>(null);
  const [ovStatus, setOvStatus] = useState<string | null>(null);

  const beginMutation = (kind: 'save' | 'add' | 'remove') => {
    if (!canWrite || mutationRef.current) return false;
    mutationRef.current = true;
    setMutation(kind);
    return true;
  };

  const endMutation = () => {
    mutationRef.current = false;
    setMutation(null);
    // The change is on its way to connected calendars; Calendars shows when it lands.
    void invalidateAccountQueries(calendarConnectionsQuery.key);
  };

  const setOverrides = (update: (list: CalendlyOverride[]) => CalendlyOverride[]) =>
    setAccountQueryData(identity, calendlyAvailabilityQuery, (current) => ({
      rules: current?.rules ?? [],
      overrides: update(current?.overrides ?? []),
    }));
  const supersedeRead = () => void cancelAccountQuery(identity, calendlyAvailabilityQuery);

  const patchDay = (index: number, patch: (row: DayRow) => DayRow) => {
    if (mutationRef.current) return;
    setStatus(null);
    setDays((prev) => prev.map((row, i) => (i === index ? patch(row) : row)));
  };

  const toggleDay = (index: number) => {
    patchDay(index, (row) => ({
      enabled: !row.enabled,
      // Leaving enabled false with an empty array would turn into an empty rule
      // list when saved, so keep at least one default range around for next time.
      ranges: row.ranges.length === 0 ? [{ ...DEFAULT_RANGE }] : row.ranges,
    }));
  };

  const updateRange = (dayIndex: number, rangeIndex: number, start: number, end: number) => {
    patchDay(dayIndex, (row) => ({
      ...row,
      ranges: row.ranges.map((r, i) => (i === rangeIndex ? { start, end } : r)),
    }));
  };

  const addRange = (dayIndex: number) => {
    patchDay(dayIndex, (row) => {
      const next = nextRangeAfter(row.ranges);
      return next ? { ...row, ranges: [...row.ranges, next] } : row;
    });
  };

  const removeRange = (dayIndex: number, rangeIndex: number) => {
    patchDay(dayIndex, (row) => {
      const remaining = row.ranges.filter((_, i) => i !== rangeIndex);
      return remaining.length === 0
        ? { enabled: false, ranges: [{ ...DEFAULT_RANGE }] }
        : { ...row, ranges: remaining };
    });
  };

  const copyToOtherDays = (sourceIndex: number) => {
    const sourceRanges = days[sourceIndex]!.ranges.map((r) => ({ ...r }));
    setDays((prev) =>
      prev.map((row, i) =>
        i === sourceIndex || !row.enabled ? row : { ...row, ranges: sourceRanges },
      ),
    );
    setStatus(`${DAY_NAMES[sourceIndex]} hours copied to the other enabled days.`);
  };

  const applyPreset = (preset: SchedulePreset) => {
    setDays(preset.createDays());
    setStatus(`Applied "${preset.label}" schedule preset. Click "Save weekly hours" to publish.`);
  };

  const rangeProblem = useMemo(() => {
    for (let d = 0; d < days.length; d += 1) {
      const row = days[d]!;
      if (!row.enabled) continue;
      const problem = dayRangeProblem(DAY_NAMES[d]!, row.ranges);
      if (problem) return problem;
    }
    return null;
  }, [days]);

  const weeklyTotal = useMemo(() => weeklyTotalLabel(days), [days]);

  const save = async () => {
    // Disabled buttons stop clicks, not programmatic calls or a re-render race
    // where `canWrite` flips while a handler is already queued.
    if (!canWrite || saving) return;
    if (rangeProblem) {
      setStatus(rangeProblem);
      return;
    }
    if (!beginMutation('save')) return;
    setStatus(null);
    const rules: CalendlyRuleInput[] = days.flatMap((row, dayOfWeek) =>
      row.enabled
        ? row.ranges.map((r) => ({ dayOfWeek, startMinute: r.start, endMinute: r.end }))
        : [],
    );
    supersedeRead();
    try {
      const av = await replaceRules(rules, baseline?.rules);
      if (!av) {
        setStatus('Couldn’t save your weekly hours. Please try again.');
        return;
      }
      setBaseline({ identity, rules: ruleInputs(av.rules) });
      setAccountQueryData(identity, calendlyAvailabilityQuery, av);
      setStarterHoursDraft(false);
      setStatus(starterHoursDraft ? 'Weekly hours published.' : 'Weekly hours saved.');
    } catch (err) {
      setStatus(
        err instanceof AvailabilityRulesChangedError
          ? 'Your weekly hours were changed in another tab or by an admin. Reload this page to see them before saving.'
          : 'Couldn’t save your weekly hours. Please try again.',
      );
    } finally {
      endMutation();
    }
  };

  const addOverride = async () => {
    if (!canWrite || ovSaving) return;
    if (!ovDate) {
      setOvError('Pick a date for the override.');
      return;
    }
    if (ovDate < dateInputOffset(0)) {
      setOvError('Choose today or a future date.');
      return;
    }
    if (!ovBlocked && hhmmToMinutes(ovEnd) <= hhmmToMinutes(ovStart)) {
      setOvError('End time must be after start time.');
      return;
    }
    if (!beginMutation('add')) return;
    setOvError(null);
    setOvStatus(null);
    supersedeRead();
    try {
      const created = await upsertOverride({
        onDate: ovDate,
        available: !ovBlocked,
        ...(ovBlocked
          ? { startMinute: null, endMinute: null }
          : { startMinute: hhmmToMinutes(ovStart), endMinute: hhmmToMinutes(ovEnd) }),
      });
      if (!created) {
        setOvError('Couldn’t save that date override. Please try again.');
        return;
      }
      setOverrides((prev) =>
        [...prev.filter((o) => o.onDate !== created.onDate), created].sort(byDate),
      );
      setOvDate(dateInputOffset(1));
      setOvBlocked(true);
      setOvStart('09:00');
      setOvEnd('17:00');
      setOvStatus(`Override for ${created.onDate} saved.`);
    } catch {
      setOvError('Couldn’t save that date override. Please try again.');
    } finally {
      endMutation();
    }
  };

  const removeOverride = async (o: CalendlyOverride) => {
    if (!beginMutation('remove')) return;
    setOvError(null);
    setOvStatus(null);
    const removeOverrideRow = () => setOverrides((prev) => prev.filter((x) => x.id !== o.id));
    supersedeRead();
    removeOverrideRow();
    const restore = () => {
      setOverrides((prev) => (prev.some((x) => x.id === o.id) ? prev : [...prev, o].sort(byDate)));
      setOvError('Couldn’t remove that date override. Please try again.');
    };
    try {
      // Removed again on success: a read cancelled above may have put it back.
      if (await deleteOverride(o.id)) {
        removeOverrideRow();
        setOvStatus(`Override for ${o.onDate} removed.`);
      } else restore();
    } catch {
      restore();
    } finally {
      endMutation();
    }
  };

  if (loading) return <CalLoading />;

  if (loadError) {
    return (
      <CalEmpty
        icon={<TriangleAlert />}
        title="Couldn’t load your availability"
        body="Something went wrong loading your schedule. Check your connection and try again."
        action={
          <Button variant="ghost" size="sm" onClick={() => void availability.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Visual 24-hour weekly timeline heatmap */}
      <WeeklyTimelineHeatmap days={days} weeklyTotal={weeklyTotal} />

      <section aria-label="Weekly hours" className="flex flex-col gap-2">
        <CalBar
          title="Weekly hours"
          meta={
            weeklyTotal
              ? `${weeklyTotal} · applied in each event type’s timezone`
              : 'Applied in each event type’s timezone'
          }
        >
          {!canWrite ? (
            <span className="text-xs text-ink3">Sign in free to save your availability.</span>
          ) : status ? (
            <span role="status" className="text-xs text-ink3">
              {status}
            </span>
          ) : null}
          <Button
            variant="primary"
            size="sm"
            onClick={() => void save()}
            loading={saving}
            disabled={!canWrite || mutating}
            className="shrink-0 whitespace-nowrap"
          >
            {starterHoursDraft ? 'Publish weekly hours' : 'Save weekly hours'}
          </Button>
        </CalBar>

        {/* Schedule Presets Bar */}
        {canWrite ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-theme border border-edge bg-panel px-3 py-2 text-xs">
            <span className="flex items-center gap-1 font-semibold studio-accent-ink">
              <Sparkles className="h-3.5 w-3.5" /> Schedule presets:
            </span>
            {SCHEDULE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                title={preset.description}
                className="rounded-md border border-edge bg-bg px-2.5 py-1 text-xs font-medium text-ink2 transition hover:border-accent hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
              >
                {preset.label}
              </button>
            ))}
          </div>
        ) : null}

        {starterHoursDraft && canWrite ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-theme border border-edge bg-accentbg px-3 py-2 text-xs"
          >
            <CalChip tone="accent">Draft</CalChip>
            <span className="font-semibold text-ink">Starter hours are a draft</span>
            <span className="text-ink3">
              — Monday–Friday, 09:00–17:00 isn’t published until you save.
            </span>
          </div>
        ) : null}

        <CalCard flush className="divide-y divide-edge">
          {days.map((row, d) => (
            <div
              key={d}
              className="flex flex-col gap-1.5 px-3 py-2 sm:flex-row sm:items-start sm:gap-3"
            >
              <label className="flex w-full shrink-0 cursor-pointer items-center gap-2 pt-1 sm:w-20">
                <input
                  type="checkbox"
                  checked={row.enabled}
                  onChange={() => toggleDay(d)}
                  disabled={!canWrite || mutating}
                  className="rounded border-edge"
                />
                <span className={cn('text-sm font-medium', row.enabled ? 'text-ink' : 'text-ink3')}>
                  {DAY_NAMES[d]}
                </span>
              </label>

              {row.enabled ? (
                <div className="flex flex-1 flex-col gap-1.5">
                  {row.ranges.map((r, rIdx) => (
                    <div key={rIdx} className="flex flex-wrap items-center gap-2">
                      <TextInput
                        type="time"
                        value={minutesToHHMM(r.start)}
                        disabled={!canWrite || mutating}
                        aria-label={`${DAY_NAMES[d]} start time ${rIdx + 1}`}
                        onChange={(e) => updateRange(d, rIdx, hhmmToMinutes(e.target.value), r.end)}
                        className="w-28 text-xs tabular-nums"
                      />
                      <span className="text-xs text-ink3" aria-hidden>
                        –
                      </span>
                      <TextInput
                        type="time"
                        value={minutesToHHMM(r.end)}
                        disabled={!canWrite || mutating}
                        aria-label={`${DAY_NAMES[d]} end time ${rIdx + 1}`}
                        onChange={(e) =>
                          updateRange(d, rIdx, r.start, hhmmToMinutes(e.target.value))
                        }
                        className="w-28 text-xs tabular-nums"
                      />
                      {row.ranges.length > 1 ? (
                        <Button
                          variant="quiet"
                          size="icon"
                          onClick={() => removeRange(d, rIdx)}
                          disabled={mutating}
                          aria-label={`Remove hours ${rIdx + 1} from ${DAY_NAMES[d]}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                      {rIdx === 0 ? (
                        <>
                          <Button
                            variant="quiet"
                            size="icon"
                            onClick={() => addRange(d)}
                            disabled={mutating || nextRangeAfter(row.ranges) === null}
                            aria-label={`Add hours to ${DAY_NAMES[d]}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="quiet"
                            size="icon"
                            onClick={() => copyToOtherDays(d)}
                            disabled={mutating}
                            aria-label={`Copy ${DAY_NAMES[d]} hours to the other enabled days`}
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                  ))}
                </div>
              ) : (
                <span className="pt-1 text-sm text-ink3">Unavailable</span>
              )}
            </div>
          ))}
        </CalCard>
      </section>

      <section aria-label="Date overrides" className="flex flex-col gap-2">
        <CalBar title="Date overrides" meta="Block a date or set special hours for it." />
        <CalCard className="flex flex-col gap-3">
          {/* Quick Date Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink3">
            <span className="font-medium text-ink2">Quick dates:</span>
            {[
              { label: 'Tomorrow', offset: () => 1 },
              { label: 'In 3 days', offset: () => 3 },
              { label: 'Next Monday', offset: daysUntilNextMonday },
            ].map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => {
                  setOvDate(dateInputOffset(chip.offset()));
                  setOvError(null);
                  setOvStatus(null);
                }}
                className="rounded-md border border-edge bg-panel2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink2 transition hover:border-accent hover:text-ink"
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-2.5">
            <Field label="Date">
              <TextInput
                type="date"
                value={ovDate}
                min={dateInputOffset(0)}
                onChange={(e) => {
                  if (mutationRef.current) return;
                  setOvDate(e.target.value);
                  setOvError(null);
                  setOvStatus(null);
                }}
                disabled={mutating}
                className="w-40"
              />
            </Field>
            <Field label="Type">
              <Select
                value={ovBlocked ? 'blocked' : 'custom'}
                onChange={(e) => {
                  if (mutationRef.current) return;
                  setOvBlocked(e.target.value === 'blocked');
                  setOvError(null);
                  setOvStatus(null);
                }}
                disabled={mutating}
              >
                <option value="blocked">Block the day</option>
                <option value="custom">Custom hours</option>
              </Select>
            </Field>
            {!ovBlocked ? (
              <>
                <Field label="From">
                  <TextInput
                    type="time"
                    value={ovStart}
                    onChange={(e) => {
                      if (mutationRef.current) return;
                      setOvStart(e.target.value);
                      setOvError(null);
                      setOvStatus(null);
                    }}
                    disabled={mutating}
                    className="w-28"
                  />
                </Field>
                <Field label="To">
                  <TextInput
                    type="time"
                    value={ovEnd}
                    onChange={(e) => {
                      if (mutationRef.current) return;
                      setOvEnd(e.target.value);
                      setOvError(null);
                      setOvStatus(null);
                    }}
                    disabled={mutating}
                    className="w-28"
                  />
                </Field>
              </>
            ) : null}
            <Button
              variant="ghost"
              size="md"
              onClick={() => void addOverride()}
              loading={ovSaving}
              disabled={!canWrite || mutating}
            >
              {!ovSaving ? <Plus className="h-3.5 w-3.5" /> : null} Add
            </Button>
          </div>
          {ovError ? (
            <p role="alert" className="text-sm text-bad">
              {ovError}
            </p>
          ) : ovStatus ? (
            <p role="status" className="text-sm text-good">
              {ovStatus}
            </p>
          ) : null}

          {overrides.length > 0 ? (
            <ul className="-mx-1 flex flex-col divide-y divide-edge border-t border-edge">
              {overrides.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 px-1 py-1.5">
                  <span className="min-w-0 truncate text-sm text-ink">
                    <span className="font-medium">{formatDateKey(o.onDate)}</span>
                    <span className="ml-2 text-ink3">
                      {o.available && o.startMinute != null && o.endMinute != null
                        ? `${minutesToHHMM(o.startMinute)}–${minutesToHHMM(o.endMinute)}`
                        : 'Blocked'}
                    </span>
                  </span>
                  <Button
                    variant="quiet"
                    size="icon"
                    onClick={() => void removeOverride(o)}
                    disabled={!canWrite || mutating}
                    aria-label={`Remove override for ${o.onDate}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </CalCard>
      </section>
    </div>
  );
}
