import { useMemo, useRef, useState } from 'react';
import { CopyIcon, PlusIcon, SparklesIcon, TriangleAlertIcon, Trash2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@linearbits/shared/ui/formControls';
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
  TextInput,
  dateInputOffset,
  hhmmToMinutes,
  minutesToHHMM,
} from './calendlyUi';
import { WeeklyTimelineHeatmap } from './WeeklyTimelineHeatmap';
import { AvailabilityDateOverridesSection } from './AvailabilityDateOverridesSection';
import {
  DEFAULT_RANGE,
  NO_OVERRIDES,
  SCHEDULE_PRESETS,
  byDate,
  dayRangeProblem,
  daysFromRules,
  defaultDays,
  nextRangeAfter,
  ruleInputs,
  weeklyTotalLabel,
  type DayRow,
  type SchedulePreset,
} from './availabilityScheduleModel';

export { daysUntilNextMonday, nextRangeAfter, type DayRow } from './availabilityScheduleModel';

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
    if (mutationRef.current) return;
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
        icon={<TriangleAlertIcon />}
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

        {canWrite ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-theme border border-edge bg-panel px-3 py-2 text-xs">
            <span className="flex items-center gap-1 font-semibold studio-accent-ink">
              <SparklesIcon className="h-3.5 w-3.5" /> Schedule presets:
            </span>
            {SCHEDULE_PRESETS.map((preset) => (
              <button
                tabIndex={0}
                key={preset.id}
                type="button"
                disabled={!canWrite || mutating}
                onClick={() => applyPreset(preset)}
                title={preset.description}
                className="rounded-md border border-edge bg-bg px-2.5 py-1 text-xs font-medium text-ink2 transition hover:border-accent hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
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
                          <Trash2Icon className="h-3.5 w-3.5" />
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
                            <PlusIcon className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="quiet"
                            size="icon"
                            onClick={() => copyToOtherDays(d)}
                            disabled={mutating}
                            aria-label={`Copy ${DAY_NAMES[d]} hours to the other enabled days`}
                          >
                            <CopyIcon className="h-3.5 w-3.5" />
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

      <AvailabilityDateOverridesSection
        overrides={overrides}
        canWrite={canWrite}
        mutating={mutating}
        isMutatingRef={() => mutationRef.current}
        ovDate={ovDate}
        ovBlocked={ovBlocked}
        ovStart={ovStart}
        ovEnd={ovEnd}
        ovSaving={ovSaving}
        ovError={ovError}
        ovStatus={ovStatus}
        setOvDate={setOvDate}
        setOvBlocked={setOvBlocked}
        setOvStart={setOvStart}
        setOvEnd={setOvEnd}
        clearFeedback={() => {
          setOvError(null);
          setOvStatus(null);
        }}
        onAdd={() => void addOverride()}
        onRemove={(o) => void removeOverride(o)}
      />
    </div>
  );
}
