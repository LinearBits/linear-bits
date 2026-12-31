import { useEffect, useRef, useState } from 'react';
import { Loader2Icon, SaveIcon, SearchIcon } from 'lucide-react';
import { PageContainer } from '@linearbits/sdk/ui';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  Field,
  inputCls,
  primaryBtnCls,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import {
  listAdminEventTypes,
  getAdminAvailability,
  replaceAdminAvailability,
  upsertAdminAvailabilityOverride,
  deleteAdminAvailabilityOverride,
  type AdminAvailability,
  type AdminEventType,
} from './schedulingApi';
import {
  OWNER_LIST_ID,
  ReadOnlyNote,
  ownerOptions,
  timeToMinute,
  type DirtyPanelProps,
} from './schedulingShared';
import { daysToRules, rulesToDays, type DayDraft, type RangeDraft } from './availabilityDraft';
import { AvailabilityWeeklyHours } from './AvailabilityWeeklyHours';
import { AvailabilityOverridesSection } from './AvailabilityOverridesSection';

const EMPTY_OWNERS: AdminEventType[] = [];

export function AvailabilityPanel({ onDirtyChange }: DirtyPanelProps) {
  const { toast } = useToast();
  const canManage = useAdminModulePermission('interview', 'manage');
  const [ownerId, setOwnerId] = useState('');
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
  const ownersQuery = useAccountQuery(
    accountQuery(
      ['admin', 'interview', 'known-owners'],
      async () => {
        try {
          const result = await listAdminEventTypes({ start: 0, end: 100, status: 'active' });
          return result.rows;
        } catch {
          return EMPTY_OWNERS;
        }
      },
      { staleTime: 0 },
    ),
  );
  const knownOwners = ownersQuery.data ?? EMPTY_OWNERS;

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
    if (saving) return;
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
      <PageContainer size="small" className="space-y-3 px-0 sm:px-0">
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
          <button
            tabIndex={loading || saving ? -1 : 0}
            type="submit"
            className={btnCls}
            disabled={loading || saving}
          >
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
            <AvailabilityWeeklyHours
              days={days}
              locked={locked}
              onUpdateDay={updateDay}
              onUpdateRange={updateRange}
            />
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
            <AvailabilityOverridesSection
              overrides={overrides}
              overrideDate={overrideDate}
              overrideAvailable={overrideAvailable}
              overrideStart={overrideStart}
              overrideEnd={overrideEnd}
              locked={locked}
              onDateChange={setOverrideDate}
              onAvailableChange={setOverrideAvailable}
              onStartChange={setOverrideStart}
              onEndChange={setOverrideEnd}
              onSaveOverride={() => void saveOverride()}
              onRequestDelete={(override) => {
                if (reason.trim().length < 3) {
                  toast(
                    'Add a reason of at least 3 characters before deleting an override.',
                    'bad',
                  );
                  return;
                }
                setPendingDelete({ id: override.id, date: override.onDate });
              }}
            />
          </>
        )}
      </PageContainer>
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
