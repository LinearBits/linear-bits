import { useEffect, useRef, useState } from 'react';
import { Loader2Icon, PlusIcon, SaveIcon, SearchIcon, Trash2Icon, XIcon } from 'lucide-react';
import { cn } from '@admin/lib/cn';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  deleteAdminAvailabilityOverride,
  getAdminAvailability,
  listAdminEventTypes,
  replaceAdminAvailability,
  upsertAdminAvailabilityOverride,
  type AdminAvailability,
  type AdminEventType,
  type AvailabilityRule,
} from './schedulingApi';
import {
  OWNER_LIST_ID,
  ReadOnlyNote,
  minuteToTime,
  ownerOptions,
  timeToMinute,
  type DirtyPanelProps,
} from './schedulingShared';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type RangeDraft = { start: string; end: string };
type DayDraft = { enabled: boolean; ranges: RangeDraft[] };

const DEFAULT_RANGE: RangeDraft = { start: '09:00', end: '17:00' };

const END_OF_DAY = '24:00';

/**
 * A stored end of 1440 (midnight) reads back as "24:00", which a time input
 * cannot hold: the browser blanked the field. It shows as 23:59, the last time
 * the input can draw, while the draft keeps "24:00" so an untouched day still
 * saves its full evening.
 */
function timeInputValue(value: string) {
  return value === END_OF_DAY ? '23:59' : value;
}

/**
 * Every stored rule, grouped by day. The owner's own editor saves split days
 * (09:00–12:00 and 13:00–17:00), and keeping only the first rule per day meant
 * the next console save silently deleted the afternoon.
 */
function rulesToDays(rules: readonly AvailabilityRule[]): DayDraft[] {
  return DAYS.map((_, day) => {
    const ranges = rules
      .filter((rule) => rule.dayOfWeek === day)
      .sort((a, b) => a.startMinute - b.startMinute)
      .map((rule) => ({
        start: minuteToTime(rule.startMinute),
        end: minuteToTime(rule.endMinute),
      }));
    return ranges.length ? { enabled: true, ranges } : { enabled: false, ranges: [DEFAULT_RANGE] };
  });
}

/** The PUT body for a week, or the first day whose hours cannot be saved. */
function daysToRules(days: readonly DayDraft[]): AvailabilityRule[] | { problem: string } {
  const rules: AvailabilityRule[] = [];
  for (let day = 0; day < days.length; day += 1) {
    const value = days[day]!;
    if (!value.enabled) continue;
    const ranges = value.ranges
      .map((range) => ({
        startMinute: timeToMinute(range.start),
        endMinute: timeToMinute(range.end),
      }))
      .sort((a, b) => a.startMinute - b.startMinute);
    for (let i = 0; i < ranges.length; i += 1) {
      const { startMinute, endMinute } = ranges[i]!;
      if (
        !Number.isFinite(startMinute) ||
        !Number.isFinite(endMinute) ||
        endMinute <= startMinute
      ) {
        return { problem: `${DAYS[day]} needs an end time after its start time.` };
      }
      if (i > 0 && startMinute < ranges[i - 1]!.endMinute) {
        return { problem: `${DAYS[day]} has overlapping hours.` };
      }
      rules.push({ dayOfWeek: day, startMinute, endMinute });
    }
  }
  return rules;
}

export function AvailabilityPanel({ onDirtyChange }: DirtyPanelProps) {
  const { toast } = useToast();
  const canManage = useAdminModulePermission('interview', 'manage');
  const [ownerId, setOwnerId] = useState('');
  const [knownOwners, setKnownOwners] = useState<AdminEventType[]>([]);
  const [loadedOwnerId, setLoadedOwnerId] = useState('');
  const [availability, setAvailability] = useState<AdminAvailability | null>(null);
  const [days, setDays] = useState<DayDraft[]>(() => rulesToDays([]));
  const [baseline, setBaseline] = useState<DayDraft[]>(() => rulesToDays([]));
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [overrideDate, setOverrideDate] = useState('');
  const [overrideAvailable, setOverrideAvailable] = useState(false);
  const [overrideStart, setOverrideStart] = useState('09:00');
  const [overrideEnd, setOverrideEnd] = useState('17:00');
  const [pendingDelete, setPendingDelete] = useState<{ id: string; date: string } | null>(null);
  const [pendingOwnerLoad, setPendingOwnerLoad] = useState<string | null>(null);
  const loadRequestRef = useRef(0);
  const dirty =
    JSON.stringify(days) !== JSON.stringify(baseline) ||
    Boolean(reason.trim()) ||
    Boolean(overrideDate);
  useUnsavedChangesWarning(dirty);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(
    () => () => {
      loadRequestRef.current += 1;
    },
    [],
  );
  const ownerMatchesLoaded = Boolean(loadedOwnerId && ownerId.trim() === loadedOwnerId);
  const canEdit = canManage && ownerMatchesLoaded;
  const locked = saving || loading || !canEdit;

  // Best effort: the owners behind the active event types, so the id can be
  // picked rather than pasted. A failed roster costs the datalist, nothing else.
  useEffect(() => {
    let live = true;
    listAdminEventTypes({ start: 0, end: 100, status: 'active' })
      .then((result) => {
        if (live) setKnownOwners(result.rows);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const load = async (id: string) => {
    if (!id) {
      toast('Enter an owner profile ID.', 'bad');
      return;
    }
    const request = ++loadRequestRef.current;
    setLoading(true);
    try {
      const result = await getAdminAvailability(id);
      if (request !== loadRequestRef.current) return;
      const next = rulesToDays(result.rules);
      setAvailability(result);
      setDays(next);
      setBaseline(next);
      setLoadedOwnerId(id);
      setReason('');
      setOverrideDate('');
    } catch (err) {
      if (request !== loadRequestRef.current) return;
      toast(err instanceof Error ? err.message : 'Availability load failed', 'bad');
    } finally {
      if (request === loadRequestRef.current) setLoading(false);
    }
  };

  const requestLoad = () => {
    const id = ownerId.trim();
    if (!id) {
      toast('Enter an owner profile ID.', 'bad');
      return;
    }
    if (dirty) {
      setPendingOwnerLoad(id);
      return;
    }
    void load(id);
  };

  /** The loaded owner and a reason, or a toast saying which one is missing. */
  const writeTarget = (what: string): string | null => {
    if (!canManage) return null;
    const targetOwnerId = ownerId.trim();
    if (!loadedOwnerId || targetOwnerId !== loadedOwnerId) {
      toast(`Load the owner ID shown before ${what}.`, 'bad');
      return null;
    }
    if (reason.trim().length < 3) {
      toast(`Add a reason of at least 3 characters before ${what}.`, 'bad');
      return null;
    }
    return targetOwnerId;
  };

  const save = async () => {
    const targetOwnerId = writeTarget('saving availability');
    if (!targetOwnerId) return;
    const rules = daysToRules(days);
    if ('problem' in rules) {
      toast(rules.problem, 'bad');
      return;
    }
    setSaving(true);
    try {
      const expected = availability?.rules.map(({ dayOfWeek, startMinute, endMinute }) => ({
        dayOfWeek,
        startMinute,
        endMinute,
      }));
      const result = await replaceAdminAvailability(targetOwnerId, rules, reason.trim(), expected);
      if (!result.ok) throw new Error(result.error);
      const next = rulesToDays(result.data.rules ?? []);
      setAvailability(result.data);
      setDays(next);
      setBaseline(next);
      setReason('');
      toast('Weekly availability updated.', 'good');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Availability save failed', 'bad');
    } finally {
      setSaving(false);
    }
  };

  /**
   * An override write answers with the owner's current weekly rules too. The
   * grid still shows the rules it loaded, and those are what a weekly save
   * must quote: adopting the fresh ones let that save overwrite hours the
   * owner changed meanwhile without the stale-rules refusal.
   */
  const keepLoadedRules = (next: AdminAvailability) =>
    setAvailability((current) => (current ? { ...next, rules: current.rules } : next));

  const saveOverride = async () => {
    if (!overrideDate) {
      toast('Choose a date for the override.', 'bad');
      return;
    }
    const targetOwnerId = writeTarget('saving an override');
    if (!targetOwnerId) return;
    const startMinute = timeToMinute(overrideStart);
    const endMinute = timeToMinute(overrideEnd);
    if (
      overrideAvailable &&
      (!Number.isFinite(startMinute) || !Number.isFinite(endMinute) || endMinute <= startMinute)
    ) {
      toast('The override end time must be after its start time.', 'bad');
      return;
    }
    setSaving(true);
    try {
      const result = await upsertAdminAvailabilityOverride(
        targetOwnerId,
        {
          onDate: overrideDate,
          available: overrideAvailable,
          ...(overrideAvailable ? { startMinute, endMinute } : {}),
        },
        reason.trim(),
      );
      if (!result.ok) throw new Error(result.error);
      keepLoadedRules(result.data);
      setReason('');
      setOverrideDate('');
      toast('Date override saved.', 'good');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Override save failed', 'bad');
    } finally {
      setSaving(false);
    }
  };

  const deleteOverride = async () => {
    if (!pendingDelete) return;
    const targetOwnerId = writeTarget('deleting an override');
    if (!targetOwnerId) return;
    setSaving(true);
    try {
      const result = await deleteAdminAvailabilityOverride(
        targetOwnerId,
        pendingDelete.id,
        reason.trim(),
      );
      if (!result.ok) throw new Error(result.error);
      keepLoadedRules(result.data);
      setReason('');
      setPendingDelete(null);
      toast('Date override deleted.', 'good');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Override delete failed', 'bad');
    } finally {
      setSaving(false);
    }
  };

  const updateDay = (index: number, patch: (day: DayDraft) => DayDraft) =>
    setDays((current) => current.map((day, i) => (i === index ? patch(day) : day)));
  const updateRange = (index: number, rangeIndex: number, patch: Partial<RangeDraft>) =>
    updateDay(index, (day) => ({
      ...day,
      ranges: day.ranges.map((range, i) => (i === rangeIndex ? { ...range, ...patch } : range)),
    }));

  const overrides = availability?.overrides ?? [];
  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="mx-auto max-w-3xl space-y-3">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            requestLoad();
          }}
        >
          <Field label="Owner profile ID" className="min-w-0 basis-64 flex-1" required>
            <input
              className={inputCls}
              value={ownerId}
              disabled={saving}
              onChange={(event) => {
                const next = event.target.value;
                setOwnerId(next);
                if (next.trim() !== loadedOwnerId) {
                  loadRequestRef.current += 1;
                  setLoading(false);
                }
              }}
              placeholder="UUID"
              list={OWNER_LIST_ID}
            />
            <datalist id={OWNER_LIST_ID}>{ownerOptions(knownOwners)}</datalist>
          </Field>
          <button tabIndex={loading ? -1 : 0} type="submit" className={btnCls} disabled={loading}>
            {loading ? (
              <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <SearchIcon className="h-3.5 w-3.5" />
            )}
            Load schedule
          </button>
        </form>
        {availability && !ownerMatchesLoaded ? (
          <p
            role="alert"
            className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-warn"
          >
            This schedule belongs to {loadedOwnerId}. Load the owner ID shown above before editing
            or saving.
          </p>
        ) : null}
        {availability && !canManage ? <ReadOnlyNote>change availability</ReadOnlyNote> : null}
        {!availability ? (
          <p className={consoleChrome.empty}>Load an owner to edit the weekly schedule.</p>
        ) : (
          <>
            <section className="space-y-1.5 rounded-xl border border-edge p-3">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h3 className="text-sm font-semibold text-ink">Weekly hours</h3>
                <span className="text-[11px] text-ink3">Applied in each event type’s timezone</span>
              </div>
              {days.map((day, index) => (
                <div
                  key={DAYS[index]}
                  className="flex flex-wrap items-start gap-2 border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] pt-1.5 first-of-type:border-t-0"
                >
                  <label className="flex min-h-8 w-28 shrink-0 items-center gap-2 text-xs text-ink2">
                    <input
                      type="checkbox"
                      checked={day.enabled}
                      disabled={locked}
                      onChange={(event) =>
                        updateDay(index, (current) => ({
                          enabled: event.target.checked,
                          ranges: current.ranges.length ? current.ranges : [DEFAULT_RANGE],
                        }))
                      }
                    />
                    {DAYS[index]}
                  </label>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {day.ranges.map((range, rangeIndex) => {
                      const suffix = rangeIndex === 0 ? '' : ` ${rangeIndex + 1}`;
                      return (
                        <div key={rangeIndex} className="flex items-center gap-1.5">
                          <input
                            aria-label={`${DAYS[index]} start${suffix}`}
                            className={cn(inputCls, 'w-28')}
                            type="time"
                            value={range.start}
                            disabled={!day.enabled || locked}
                            onChange={(event) =>
                              updateRange(index, rangeIndex, { start: event.target.value })
                            }
                          />
                          <span className="text-ink3">–</span>
                          <input
                            aria-label={`${DAYS[index]} end${suffix}`}
                            className={cn(inputCls, 'w-28')}
                            type="time"
                            value={timeInputValue(range.end)}
                            title={range.end === END_OF_DAY ? 'Until midnight' : undefined}
                            disabled={!day.enabled || locked}
                            onChange={(event) =>
                              updateRange(index, rangeIndex, { end: event.target.value })
                            }
                          />
                          {day.ranges.length > 1 ? (
                            <button
                              tabIndex={!day.enabled || locked ? -1 : 0}
                              type="button"
                              className={cn(btnCls, '!px-2')}
                              aria-label={`Remove ${DAYS[index]} hours${suffix || ' 1'}`}
                              disabled={!day.enabled || locked}
                              onClick={() =>
                                updateDay(index, (current) => ({
                                  ...current,
                                  ranges: current.ranges.filter((_, i) => i !== rangeIndex),
                                }))
                              }
                            >
                              <XIcon className="h-3 w-3" />
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  <button
                    tabIndex={!day.enabled || locked ? -1 : 0}
                    type="button"
                    className={cn(btnCls, '!px-2')}
                    aria-label={`Add ${DAYS[index]} hours`}
                    title="Add another block of hours"
                    disabled={!day.enabled || locked}
                    onClick={() =>
                      updateDay(index, (current) => {
                        const last = current.ranges[current.ranges.length - 1];
                        const start = Math.min(last ? timeToMinute(last.end) + 60 : 540, 1380);
                        const safeStart = Number.isFinite(start) ? start : 540;
                        return {
                          ...current,
                          ranges: [
                            ...current.ranges,
                            {
                              start: minuteToTime(safeStart),
                              end: minuteToTime(Math.min(safeStart + 60, 1439)),
                            },
                          ],
                        };
                      })
                    }
                  >
                    <PlusIcon className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </section>
            <Field
              label="Operator reason"
              required
              hint="The before/after schedule is kept in operation history."
            >
              <textarea
                className={cn(inputCls, 'min-h-12')}
                value={reason}
                maxLength={500}
                disabled={locked}
                onChange={(event) => setReason(event.target.value)}
              />
            </Field>
            <button
              tabIndex={locked || !dirty ? -1 : 0}
              type="button"
              className={primaryBtnCls}
              disabled={locked || !dirty}
              onClick={() => void save()}
            >
              {saving ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SaveIcon className="h-3.5 w-3.5" />
              )}
              Save weekly schedule
            </button>
            <section className="space-y-2 rounded-xl border border-edge p-3">
              <h3 className="text-sm font-semibold text-ink">Date overrides</h3>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] items-center gap-2">
                <input
                  aria-label="Override date"
                  className={inputCls}
                  type="date"
                  value={overrideDate}
                  disabled={locked}
                  onChange={(event) => setOverrideDate(event.target.value)}
                />
                <label className="flex items-center gap-2 text-xs text-ink2">
                  <input
                    type="checkbox"
                    checked={overrideAvailable}
                    disabled={locked}
                    onChange={(event) => setOverrideAvailable(event.target.checked)}
                  />
                  Available
                </label>
                <input
                  aria-label="Override start"
                  className={inputCls}
                  type="time"
                  value={overrideStart}
                  disabled={locked || !overrideAvailable}
                  onChange={(event) => setOverrideStart(event.target.value)}
                />
                <input
                  aria-label="Override end"
                  className={inputCls}
                  type="time"
                  value={overrideEnd}
                  disabled={locked || !overrideAvailable}
                  onChange={(event) => setOverrideEnd(event.target.value)}
                />
                <button
                  tabIndex={locked ? -1 : 0}
                  type="button"
                  className={btnCls}
                  disabled={locked}
                  onClick={() => void saveOverride()}
                >
                  Save override
                </button>
              </div>
              {overrides.length ? (
                <ul className="grid gap-1 sm:grid-cols-2">
                  {overrides.map((override) => (
                    <li
                      key={override.id}
                      className="flex items-center gap-2 rounded-lg border border-edge px-2 py-1 text-xs text-ink2"
                    >
                      <span className="min-w-0 flex-1 tabular-nums">
                        {override.onDate} ·{' '}
                        {override.available &&
                        override.startMinute != null &&
                        override.endMinute != null
                          ? `${minuteToTime(override.startMinute)}–${minuteToTime(override.endMinute)}`
                          : 'unavailable'}
                      </span>
                      <button
                        tabIndex={locked ? -1 : 0}
                        type="button"
                        className={cn(dangerCls, '!px-2')}
                        aria-label={`Delete override ${override.onDate}`}
                        disabled={locked}
                        onClick={() => {
                          if (reason.trim().length < 3) {
                            toast(
                              'Add a reason of at least 3 characters before deleting an override.',
                              'bad',
                            );
                            return;
                          }
                          setPendingDelete({ id: override.id, date: override.onDate });
                        }}
                      >
                        <Trash2Icon className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-ink3">No date-specific overrides.</p>
              )}
              <p className="text-[11px] text-ink3">
                Unavailable blocks the whole date; available replaces that date’s weekly hours.
              </p>
            </section>
          </>
        )}
      </div>
      <ConfirmDialog
        open={pendingOwnerLoad !== null}
        onClose={() => setPendingOwnerLoad(null)}
        title="Discard unsaved availability changes?"
        description="Loading another schedule replaces the weekly hours, operator reason, and date override draft currently on screen."
        confirmLabel="Discard and load"
        destructive
        onConfirm={() => (pendingOwnerLoad ? load(pendingOwnerLoad) : undefined)}
      />
      <ConfirmDialog
        open={pendingDelete !== null}
        onClose={() => setPendingDelete(null)}
        title="Delete date override?"
        description={`The ${pendingDelete?.date ?? ''} exception will be removed and weekly availability will apply again.`}
        confirmLabel="Delete override"
        destructive
        onConfirm={deleteOverride}
      />
    </div>
  );
}
