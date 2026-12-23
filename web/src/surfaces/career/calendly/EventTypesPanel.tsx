import { useId, useMemo, useRef, useState } from 'react';
import {
  ArchiveIcon,
  CalendarClockIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  CopyPlusIcon,
  ExternalLinkIcon,
  Link2Icon,
  MessagesSquareIcon,
  MoreHorizontalIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Share2Icon,
  SparklesIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { Button } from '@/components/shared/formControls';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  BookingLinkLimitError,
  createEventType,
  deleteEventType,
  getAvailability,
  rotateEventTypeToken,
  updateEventType,
  type CalendlyEventKind,
  type CalendlyEventType,
  type CalendlyEventTypeInput,
} from '@/platform/api/calendlyApi';
import {
  cancelAccountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { calendlyEventTypesQuery, isAwaitingRead } from '@/platform/api/queries/calendlyQueries';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { planDisplayName, type BillingPlan } from '@/platform/api/billingApi';
import { resolvePlanAllowance } from '@/lib/billing/planAllowances';
import {
  CalBar,
  CalCard,
  CalChip,
  CalEmpty,
  CalList,
  CalLoading,
  Field,
  InterviewBadge,
  Segmented,
  TextInput,
  browserTimezone,
  durationLabel,
  isValidIanaTimezone,
  publicBookingUrl,
  CALENDLY_COPY_FEEDBACK_MS,
} from './calendlyUi';
import { EventTypeTemplateGalleryModal } from './templates/EventTypeTemplateGalleryModal';
import { templateToInput, type EventTypeTemplate } from './templates/eventTypeTemplates';
import { ShareEventModal } from './ShareEventModal';

import {
  DURATION_OPTIONS,
  KIND_OPTIONS,
  NO_EVENT_TYPES,
  TIMEZONE_SUGGESTIONS,
} from './eventTypePanelOptions';

interface FormState {
  title: string;
  durationMinutes: number;
  timezone: string;
  location: string;
  description: string;
  kind: CalendlyEventKind;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  minNoticeMin: number;
  maxAdvanceDays: number;
}

function formFrom(et?: CalendlyEventType | CalendlyEventTypeInput): FormState {
  return {
    title: et?.title ?? 'Intro call',
    durationMinutes: et?.durationMinutes ?? 30,
    timezone: et?.timezone ?? browserTimezone(),
    location: et?.location ?? '',
    description: et?.description ?? '',
    kind: et?.kind ?? 'meeting',
    bufferBeforeMin: et?.bufferBeforeMin ?? 0,
    bufferAfterMin: et?.bufferAfterMin ?? 0,
    minNoticeMin: et?.minNoticeMin ?? 240,
    maxAdvanceDays: et?.maxAdvanceDays ?? 60,
  };
}

/** Fields that live behind "More options" — a failed check there must reopen it. */
const ADVANCED_FIELD_LABELS = new Set([
  'Buffer before',
  'Buffer after',
  'Minimum notice',
  'Booking window',
]);

function EventTypeForm({
  initial,
  onCancel,
  onSubmit,
  onOpenTemplates,
}: {
  initial?: CalendlyEventType | CalendlyEventTypeInput | undefined;
  onCancel: () => void;
  /** Resolves true when the save landed; false keeps the form open with an error. */
  onSubmit: (input: CalendlyEventTypeInput) => Promise<boolean>;
  onOpenTemplates?: () => void;
}) {
  const [form, setForm] = useState<FormState>(() => formFrom(initial));
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  // A saved duration outside the presets (e.g. 25 min) stays selectable.
  const durationOptionItems = useMemo(() => {
    const rawOptions = DURATION_OPTIONS.includes(form.durationMinutes)
      ? DURATION_OPTIONS
      : [...DURATION_OPTIONS, form.durationMinutes].sort((a, b) => a - b);
    return rawOptions.map((d) => ({
      value: d,
      label: d >= 60 && d % 60 === 0 ? `${d / 60}h` : `${d}m`,
    }));
  }, [form.durationMinutes]);

  const submit = async () => {
    if (savingRef.current) return;
    setError(null);
    const title = form.title.trim();
    if (!title) {
      setError('Give this event type a title.');
      return;
    }
    if (!isValidIanaTimezone(form.timezone)) {
      setMoreOpen(true);
      setError('Enter a valid IANA timezone, e.g. America/New_York.');
      return;
    }
    const wholeNumberFields: Array<[string, number, number, number]> = [
      ['Buffer before', form.bufferBeforeMin, 0, 1440],
      ['Buffer after', form.bufferAfterMin, 0, 1440],
      ['Minimum notice', form.minNoticeMin, 0, 100000],
      ['Booking window', form.maxAdvanceDays, 1, 365],
    ];
    for (const [label, value, min, max] of wholeNumberFields) {
      if (!Number.isInteger(value) || value < min || value > max) {
        if (ADVANCED_FIELD_LABELS.has(label)) setMoreOpen(true);
        setError(`${label} must be a whole number from ${min} to ${max}.`);
        return;
      }
    }
    savingRef.current = true;
    setSaving(true);
    let ok = false;
    // An unexpected throw from the save used to leave the button spinning for
    // good, with an unhandled rejection as the only trace.
    try {
      ok = await onSubmit({
        title,
        durationMinutes: form.durationMinutes,
        timezone: form.timezone.trim(),
        location: form.location,
        description: form.description,
        kind: form.kind,
        bufferBeforeMin: form.bufferBeforeMin,
        bufferAfterMin: form.bufferAfterMin,
        minNoticeMin: form.minNoticeMin,
        maxAdvanceDays: form.maxAdvanceDays,
      });
    } catch {
      ok = false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
    if (!ok) setError('Couldn’t save this event type. Please try again.');
  };

  return (
    <CalCard className="border-edge2">
      {onOpenTemplates ? (
        <div className="mb-3 flex items-center justify-between rounded-lg border border-edge bg-panel2/60 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 text-ink2">
            <SparklesIcon className="h-3.5 w-3.5 text-accent" />
            Want pre-tuned buffers, durations, and descriptions?
          </span>
          <Button
            variant="ghost"
            size="xs"
            onClick={onOpenTemplates}
            className="text-xs font-semibold studio-accent-ink"
          >
            Browse templates &rarr;
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          <TextInput
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="Intro call"
            maxLength={200}
            required
          />
        </Field>

        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-ink2">Type</span>
          <Segmented
            label="Type"
            value={form.kind}
            options={KIND_OPTIONS}
            onChange={(kind) => set('kind', kind)}
            className="self-start"
          />
          <span className="text-[0.6875rem] text-ink3">
            {form.kind === 'interview'
              ? 'Booking auto-creates a linked interview session.'
              : 'A plain booking link.'}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-ink2">Duration</span>
          <Segmented
            label="Duration"
            value={form.durationMinutes}
            options={durationOptionItems}
            onChange={(minutes) => set('durationMinutes', minutes)}
            className="self-start"
          />
        </div>

        <Field label="Location / meeting link" className="sm:col-span-2">
          <TextInput
            value={form.location}
            onChange={(e) => set('location', e.target.value)}
            placeholder="Google Meet, Zoom link, phone…"
            maxLength={500}
          />
        </Field>
      </div>

      <button
        tabIndex={0}
        type="button"
        onClick={() => setMoreOpen((open) => !open)}
        aria-expanded={moreOpen}
        aria-controls={moreId}
        className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-ink3 transition hover:text-ink"
      >
        <ChevronDownIcon
          aria-hidden
          className={cn('h-3.5 w-3.5 transition-transform', moreOpen && 'rotate-180')}
        />
        More options
      </button>
      <div id={moreId} hidden={!moreOpen} className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Timezone" hint="IANA name, e.g. America/New_York" className="col-span-2">
          <TextInput
            value={form.timezone}
            onChange={(e) => set('timezone', e.target.value)}
            list="calendly-timezone-suggestions"
            autoComplete="off"
          />
          <datalist id="calendly-timezone-suggestions">
            {TIMEZONE_SUGGESTIONS.map((timezone) => (
              <option key={timezone} value={timezone} />
            ))}
          </datalist>
        </Field>
        <Field label="Description" className="col-span-2">
          <textarea
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            rows={2}
            maxLength={5000}
            className="w-full rounded-theme border border-edge bg-bg px-3 py-2 text-sm text-ink outline-none focus:border-edge2 focus:ring-1 focus:ring-accent"
          />
        </Field>
        <Field label="Buffer before (min)">
          <TextInput
            type="number"
            min={0}
            max={1440}
            step={1}
            value={form.bufferBeforeMin}
            onChange={(e) => set('bufferBeforeMin', Number(e.target.value))}
          />
        </Field>
        <Field label="Buffer after (min)">
          <TextInput
            type="number"
            min={0}
            max={1440}
            step={1}
            value={form.bufferAfterMin}
            onChange={(e) => set('bufferAfterMin', Number(e.target.value))}
          />
        </Field>
        <Field label="Minimum notice (min)">
          <TextInput
            type="number"
            min={0}
            max={100000}
            step={1}
            value={form.minNoticeMin}
            onChange={(e) => set('minNoticeMin', Number(e.target.value))}
          />
        </Field>
        <Field label="Booking window (days)">
          <TextInput
            type="number"
            min={1}
            max={365}
            step={1}
            value={form.maxAdvanceDays}
            onChange={(e) => set('maxAdvanceDays', Number(e.target.value))}
          />
        </Field>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => void submit()} loading={saving}>
          {initial && 'id' in initial ? 'Save changes' : 'Create event type'}
        </Button>
        <Button variant="quiet" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>
    </CalCard>
  );
}

export function EventTypesPanel({
  canWrite,
  onOpenAvailability,
}: {
  canWrite: boolean;
  onOpenAvailability?: () => void;
}) {
  const identity = useAccountIdentity();
  // Owner-only endpoint — see AvailabilityEditor. A guest gets a 401 here, not data.
  const eventTypesRead = useAccountQuery(canWrite ? calendlyEventTypesQuery : null);
  const eventTypes = eventTypesRead.data ?? NO_EVENT_TYPES;
  const loading = canWrite && isAwaitingRead(eventTypesRead);
  const loadError = canWrite && eventTypesRead.isError;
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [draftInput, setDraftInput] = useState<CalendlyEventTypeInput | null>(null);
  // The create form reads its seed once; a new seed (template, duplicate, blank)
  // has to remount it or picking one while the form is open changes nothing.
  const [draftSeq, setDraftSeq] = useState(0);
  const [templateGalleryOpen, setTemplateGalleryOpen] = useState(false);
  const [sharingEventType, setSharingEventType] = useState<CalendlyEventType | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'interview' | 'meeting'>('all');
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const { copiedKey: copiedId, copy: copyBookingLink } =
    useKeyedCopyFeedback<string>(CALENDLY_COPY_FEEDBACK_MS);
  const [moreId, setMoreId] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [confirmingRotateId, setConfirmingRotateId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<{
    id: string;
    kind: 'rotate' | 'toggle' | 'delete';
  } | null>(null);
  const busyActionRef = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const catalog = useOptionalEntitlements()?.catalog as BillingPlan[] | undefined;

  const { liveCount, interviewCount, meetingCount } = useMemo(() => {
    let live = 0;
    let interview = 0;
    let meeting = 0;
    for (let i = 0; i < eventTypes.length; i++) {
      const e = eventTypes[i]!;
      if (e.linkEnabled) live++;
      if (e.kind === 'interview') interview++;
      else if (e.kind === 'meeting') meeting++;
    }
    return { liveCount: live, interviewCount: interview, meetingCount: meeting };
  }, [eventTypes]);

  const filteredEventTypes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return eventTypes.filter((et) => {
      if (kindFilter !== 'all' && et.kind !== kindFilter) return false;
      if (!query) return true;
      return (
        et.title.toLowerCase().includes(query) ||
        et.description.toLowerCase().includes(query) ||
        et.location.toLowerCase().includes(query)
      );
    });
  }, [eventTypes, kindFilter, searchQuery]);

  // A write caches its effect for the account that made it (every reader of the
  // list sees it), after cancelling a read in flight that would paint it back.
  const setEventTypes = (update: (list: CalendlyEventType[]) => CalendlyEventType[]) =>
    setAccountQueryData(identity, calendlyEventTypesQuery, (current) => update(current ?? []));
  const supersedeRead = () => void cancelAccountQuery(identity, calendlyEventTypesQuery);

  const onCreate = async (input: CalendlyEventTypeInput): Promise<boolean> => {
    if (!canWrite) return false;
    let created: CalendlyEventType | null;
    supersedeRead();
    try {
      created = await createEventType(input);
    } catch (err) {
      if (!(err instanceof BookingLinkLimitError)) throw err;
      setEditing(null);
      setDraftInput(null);
      setActionError(err.message);
      if (!err.denial.minPlan) return false;
      const proLinks = resolvePlanAllowance(catalog, 'pro', 'booking_links');
      const proName = planDisplayName('pro', catalog);
      premiumUpgrade?.open({
        source: 'scheduling-link-limit',
        planId: 'pro',
        title: 'Publish more booking links',
        lede: `${err.message} ${
          proLinks && proLinks.limit > 0
            ? `${proName} keeps up to ${proLinks.limit} links live at once.`
            : `${proName} keeps more links live at once.`
        }`,
      });
      return false;
    }
    if (!created) return false;
    setEventTypes((prev) => [created, ...prev]);
    setEditing(null);
    setDraftInput(null);
    return true;
  };

  const startCreate = async () => {
    if (!canWrite || checkingAvailability) return;
    setCheckingAvailability(true);
    setActionError(null);
    const availability = await getAvailability();
    setCheckingAvailability(false);
    if (!availability) {
      setActionError('Couldn’t check your availability. Please try again.');
      return;
    }
    if (availability.rules.length === 0) {
      setActionError('Publish your weekly availability before creating a shareable link.');
      onOpenAvailability?.();
      return;
    }
    setDraftInput(null);
    setEditing('new');
  };

  const openTemplateGallery = async () => {
    if (!canWrite || checkingAvailability) return;
    setCheckingAvailability(true);
    setActionError(null);
    const availability = await getAvailability();
    setCheckingAvailability(false);
    if (!availability) {
      setActionError('Couldn’t check your availability. Please try again.');
      return;
    }
    if (availability.rules.length === 0) {
      setActionError('Publish your weekly availability before creating a shareable link.');
      onOpenAvailability?.();
      return;
    }
    setTemplateGalleryOpen(true);
  };

  const onSelectTemplate = (template: EventTypeTemplate) => {
    setTemplateGalleryOpen(false);
    setDraftInput(templateToInput(template, browserTimezone()));
    setDraftSeq((seq) => seq + 1);
    setEditing('new');
  };

  const onDuplicate = (et: CalendlyEventType) => {
    setDraftInput({
      title: `${et.title} (Copy)`,
      durationMinutes: et.durationMinutes,
      timezone: et.timezone,
      location: et.location,
      description: et.description,
      kind: et.kind,
      bufferBeforeMin: et.bufferBeforeMin,
      bufferAfterMin: et.bufferAfterMin,
      minNoticeMin: et.minNoticeMin,
      maxAdvanceDays: et.maxAdvanceDays,
      color: et.color,
    });
    setDraftSeq((seq) => seq + 1);
    setEditing('new');
  };

  const onUpdate =
    (id: string) =>
    async (input: CalendlyEventTypeInput): Promise<boolean> => {
      if (!canWrite) return false;
      supersedeRead();
      const updated = await updateEventType(id, input);
      if (!updated) return false;
      setEventTypes((prev) => prev.map((e) => (e.id === id ? updated : e)));
      setEditing(null);
      return true;
    };

  const onCopy = (et: CalendlyEventType) =>
    copyBookingLink(et.id, publicBookingUrl(et.publicToken));

  const onRotate = async (et: CalendlyEventType) => {
    if (!canWrite || busyActionRef.current) return;
    busyActionRef.current = true;
    setConfirmingRotateId(null);
    setActionError(null);
    setBusyAction({ id: et.id, kind: 'rotate' });
    supersedeRead();
    try {
      const updated = await rotateEventTypeToken(et.id);
      if (updated) setEventTypes((prev) => prev.map((e) => (e.id === et.id ? updated : e)));
      else setActionError('Couldn’t rotate that link. Please try again.');
    } catch {
      setActionError('Couldn’t rotate that link. Please try again.');
    } finally {
      busyActionRef.current = false;
      setBusyAction(null);
    }
  };

  const onToggleLink = async (et: CalendlyEventType) => {
    if (!canWrite || busyActionRef.current) return;
    busyActionRef.current = true;
    setActionError(null);
    setBusyAction({ id: et.id, kind: 'toggle' });
    supersedeRead();
    try {
      const updated = await updateEventType(et.id, { linkEnabled: !et.linkEnabled });
      if (updated) setEventTypes((prev) => prev.map((e) => (e.id === et.id ? updated : e)));
      else setActionError('Couldn’t update that link. Please try again.');
    } catch {
      setActionError('Couldn’t update that link. Please try again.');
    } finally {
      busyActionRef.current = false;
      setBusyAction(null);
    }
  };

  const onDelete = async (et: CalendlyEventType) => {
    if (!canWrite || busyActionRef.current) return;
    busyActionRef.current = true;
    setConfirmingDeleteId(null);
    setActionError(null);
    // Remember where the row sat so a failed delete can restore it in place.
    const index = eventTypes.findIndex((e) => e.id === et.id);
    const removeRow = () => setEventTypes((prev) => prev.filter((e) => e.id !== et.id));
    supersedeRead();
    removeRow();
    setBusyAction({ id: et.id, kind: 'delete' });
    const restore = () => {
      setActionError('Couldn’t archive that event type. Please try again.');
      setEventTypes((prev) => {
        if (prev.some((e) => e.id === et.id)) return prev;
        const next = [...prev];
        next.splice(index < 0 ? prev.length : index, 0, et);
        return next;
      });
    };
    try {
      // Removed again on success: a read cancelled above may have put it back.
      if (await deleteEventType(et.id)) removeRow();
      else restore();
    } catch {
      restore();
    } finally {
      busyActionRef.current = false;
      setBusyAction(null);
    }
  };

  const toggleMore = (id: string) => {
    setConfirmingDeleteId(null);
    setConfirmingRotateId(null);
    setMoreId((current) => (current === id ? null : id));
  };

  if (loading) return <CalLoading />;

  if (loadError) {
    return (
      <CalEmpty
        icon={<TriangleAlertIcon />}
        title="Couldn’t load your event types"
        body="Something went wrong loading your event types. Check your connection and try again."
        action={
          <Button variant="ghost" size="sm" onClick={() => void eventTypesRead.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {actionError ? (
        <p
          role="alert"
          className="rounded-theme border border-edge bg-badbg px-3 py-2 text-sm text-bad"
        >
          {actionError}
        </p>
      ) : null}

      {editing !== 'new' ? (
        <CalBar
          meta={
            eventTypes.length > 0
              ? `${countLabel(eventTypes.length, 'event type')} · ${liveCount} live`
              : !canWrite
                ? 'Sign in free to create and share bookable event links.'
                : undefined
          }
        >
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void openTemplateGallery()}
              disabled={!canWrite || checkingAvailability}
              className="gap-1.5"
            >
              <SparklesIcon className="h-3.5 w-3.5 text-accent" /> Templates
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void startCreate()}
              loading={checkingAvailability}
              disabled={!canWrite}
            >
              {!checkingAvailability ? <PlusIcon className="h-3.5 w-3.5" /> : null} New event type
            </Button>
          </div>
        </CalBar>
      ) : (
        <EventTypeForm
          key={draftSeq}
          initial={draftInput ?? undefined}
          onCancel={() => {
            setEditing(null);
            setDraftInput(null);
          }}
          onSubmit={onCreate}
          onOpenTemplates={() => setTemplateGalleryOpen(true)}
        />
      )}

      {/* Filter and Search Bar */}
      {eventTypes.length > 0 && editing !== 'new' ? (
        <div className="flex flex-col gap-2 rounded-theme border border-edge bg-panel p-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <SearchIcon className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search event types..."
              aria-label="Search event types"
              className="w-full rounded-md border border-edge bg-bg py-1.5 pl-8 pr-7 text-xs text-ink placeholder:text-ink3 outline-none focus:border-accent"
            />
            {searchQuery ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-ink3 hover:text-ink"
                aria-label="Clear search"
              >
                <XIcon className="h-3 w-3" />
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-1 self-start sm:self-auto">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setKindFilter('all')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition',
                kindFilter === 'all'
                  ? 'bg-accent text-[var(--accent-contrast)]'
                  : 'bg-panel2 text-ink3 hover:text-ink',
              )}
            >
              All ({eventTypes.length})
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setKindFilter('interview')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition',
                kindFilter === 'interview'
                  ? 'bg-accent text-[var(--accent-contrast)]'
                  : 'bg-panel2 text-ink3 hover:text-ink',
              )}
            >
              Interviews ({interviewCount})
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => setKindFilter('meeting')}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition',
                kindFilter === 'meeting'
                  ? 'bg-accent text-[var(--accent-contrast)]'
                  : 'bg-panel2 text-ink3 hover:text-ink',
              )}
            >
              Meetings ({meetingCount})
            </button>
          </div>
        </div>
      ) : null}

      {eventTypes.length === 0 && editing !== 'new' ? (
        <>
          <CalEmpty
            icon={<Link2Icon />}
            title="No event types yet"
            body="Publish your weekly availability, then choose from interview templates or create a custom booking link."
            action={
              canWrite ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="primary" size="sm" onClick={() => void openTemplateGallery()}>
                    <SparklesIcon className="h-3.5 w-3.5" /> Browse templates
                  </Button>
                  {onOpenAvailability ? (
                    <Button variant="ghost" size="sm" onClick={onOpenAvailability}>
                      Set availability
                    </Button>
                  ) : null}
                </div>
              ) : undefined
            }
          />
          {!canWrite ? (
            <div
              aria-hidden="true"
              className="flex flex-col gap-3 rounded-theme border border-edge bg-panel p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink2">
                  Sample event types preview
                </span>
                <span className="rounded-full bg-panel2 px-2 py-0.5 text-[0.6875rem] font-medium text-ink3">
                  Illustrative templates
                </span>
              </div>
              <div className="divide-y divide-edge overflow-hidden rounded-lg border border-edge bg-bg">
                {[
                  {
                    title: 'Technical Screen — DSA & Live Code',
                    kind: 'interview' as const,
                    meta: '45 min · 15m buffer · Auto-creates live interview room',
                    path: '/book/tech-screen-45m',
                  },
                  {
                    title: 'System Design Architecture Loop',
                    kind: 'interview' as const,
                    meta: '60 min · Whiteboard + rubric studio · 4h min notice',
                    path: '/book/system-design-60m',
                  },
                  {
                    title: 'Candidate Intro & Prep Call',
                    kind: 'meeting' as const,
                    meta: '30 min · Google Meet / Zoom · 60-day booking window',
                    path: '/book/intro-call-30m',
                  },
                ].map((sample) => (
                  <div
                    key={sample.path}
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-accentbg studio-accent-ink">
                        {sample.kind === 'interview' ? (
                          <MessagesSquareIcon className="h-3.5 w-3.5" />
                        ) : (
                          <CalendarClockIcon className="h-3.5 w-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-ink">{sample.title}</span>
                          {sample.kind === 'interview' ? <InterviewBadge /> : null}
                        </div>
                        <p className="mt-0.5 text-[0.6875rem] text-ink3">{sample.meta}</p>
                        <code className="mt-0.5 block text-[0.6875rem] text-ink3">
                          {sample.path}
                        </code>
                      </div>
                    </div>
                    <CalChip>Preview</CalChip>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      {filteredEventTypes.length > 0 ? (
        <CalList>
          {filteredEventTypes.map((et) =>
            editing === et.id ? (
              <li key={et.id} className="p-3">
                <EventTypeForm
                  initial={et}
                  onCancel={() => setEditing(null)}
                  onSubmit={onUpdate(et.id)}
                />
              </li>
            ) : (
              <li key={et.id} className="px-3 py-2.5 sm:px-4">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-accentbg studio-accent-ink"
                  >
                    {et.kind === 'interview' ? (
                      <MessagesSquareIcon className="h-4 w-4" />
                    ) : (
                      <CalendarClockIcon className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 sm:flex sm:items-start sm:gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="truncate text-sm font-semibold text-ink">{et.title}</h3>
                        {et.kind === 'interview' ? <InterviewBadge /> : null}
                        {!et.linkEnabled ? <CalChip>Link off</CalChip> : null}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-ink3">
                        {durationLabel(et.durationMinutes)} · {et.timezone}
                        {et.jobCompany ? ` · ${et.jobCompany}` : ''}
                        {et.bufferAfterMin > 0 ? ` · +${et.bufferAfterMin}m buffer` : ''}
                      </p>
                      <code
                        className={cn(
                          'mt-0.5 block truncate text-[0.6875rem] text-ink3',
                          !et.linkEnabled && 'line-through opacity-60',
                        )}
                      >
                        {publicBookingUrl(et.publicToken)}
                      </code>
                    </div>
                    <div className="-ml-1.5 mt-1.5 flex items-center gap-0.5 sm:ml-0 sm:mt-0 sm:shrink-0">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => void onCopy(et)}
                        className="mr-0.5"
                      >
                        {copiedId === et.id ? (
                          <CheckIcon className="h-3.5 w-3.5" />
                        ) : (
                          <CopyIcon className="h-3.5 w-3.5" />
                        )}
                        {copiedId === et.id ? 'Copied' : 'Copy link'}
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setSharingEventType(et)}
                        className="mr-0.5 hidden sm:inline-flex"
                        aria-label={`Share ${et.title}`}
                      >
                        <Share2Icon className="h-3.5 w-3.5" /> Share
                      </Button>
                      <Button variant="quiet" size="icon" asChild>
                        <a
                          href={publicBookingUrl(et.publicToken)}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${et.title} booking page`}
                        >
                          <ExternalLinkIcon className="h-4 w-4" />
                        </a>
                      </Button>
                      <Button
                        variant="quiet"
                        size="icon"
                        onClick={() => setEditing(et.id)}
                        aria-label={`Edit ${et.title}`}
                      >
                        <PencilIcon className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="quiet"
                        size="icon"
                        onClick={() => toggleMore(et.id)}
                        aria-expanded={moreId === et.id}
                        aria-label={`More actions for ${et.title}`}
                      >
                        <MoreHorizontalIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>

                {moreId === et.id ? (
                  <div className="mt-2 flex flex-wrap items-center gap-1 pl-11">
                    {confirmingRotateId === et.id ? (
                      <>
                        <span className="text-[0.6875rem] font-medium text-bad">
                          The current link stops working.
                        </span>
                        <Button
                          variant="quiet"
                          size="xs"
                          onClick={() => setConfirmingRotateId(null)}
                        >
                          Keep
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => void onRotate(et)}
                          disabled={busyAction !== null}
                          aria-label={`Confirm rotate link for ${et.title}`}
                        >
                          <RefreshCwIcon className="h-3.5 w-3.5" /> Rotate
                        </Button>
                      </>
                    ) : confirmingDeleteId === et.id ? (
                      <>
                        <span className="max-w-md text-[0.6875rem] font-medium text-bad">
                          Archive? New bookings and rescheduling stop. Upcoming invitees can still
                          cancel or download their calendar file.
                        </span>
                        <Button
                          variant="quiet"
                          size="xs"
                          onClick={() => setConfirmingDeleteId(null)}
                        >
                          Keep
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => void onDelete(et)}
                          disabled={busyAction !== null}
                          className="text-bad"
                          aria-label={`Confirm archive ${et.title}`}
                        >
                          <ArchiveIcon className="h-3.5 w-3.5" /> Archive
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          variant="quiet"
                          size="xs"
                          onClick={() => onDuplicate(et)}
                          disabled={busyAction !== null}
                          aria-label={`Duplicate ${et.title}`}
                        >
                          <CopyPlusIcon className="h-3.5 w-3.5" /> Duplicate
                        </Button>
                        <Button
                          variant="quiet"
                          size="xs"
                          onClick={() => setSharingEventType(et)}
                          className="sm:hidden"
                        >
                          <Share2Icon className="h-3.5 w-3.5" /> Share
                        </Button>
                        <Button
                          variant="quiet"
                          size="xs"
                          loading={busyAction?.id === et.id && busyAction.kind === 'rotate'}
                          onClick={() => setConfirmingRotateId(et.id)}
                          disabled={busyAction !== null}
                        >
                          {busyAction?.id === et.id && busyAction.kind === 'rotate' ? null : (
                            <RefreshCwIcon className="h-3.5 w-3.5" />
                          )}{' '}
                          Rotate link
                        </Button>
                        <Button
                          variant="quiet"
                          size="xs"
                          loading={busyAction?.id === et.id && busyAction.kind === 'toggle'}
                          onClick={() => void onToggleLink(et)}
                          disabled={busyAction !== null}
                        >
                          {et.linkEnabled ? 'Disable link' : 'Enable link'}
                        </Button>
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => setConfirmingDeleteId(et.id)}
                          disabled={busyAction !== null}
                          aria-label={`Archive ${et.title}`}
                        >
                          <ArchiveIcon className="h-3.5 w-3.5" /> Archive
                        </Button>
                      </>
                    )}
                  </div>
                ) : null}
              </li>
            ),
          )}
        </CalList>
      ) : eventTypes.length > 0 && filteredEventTypes.length === 0 ? (
        <CalEmpty
          icon={<SearchIcon />}
          title="No matching event types"
          body={`No event types found matching "${searchQuery}".`}
          action={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setKindFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : null}

      {/* Template Gallery Modal */}
      <EventTypeTemplateGalleryModal
        open={templateGalleryOpen}
        onClose={() => setTemplateGalleryOpen(false)}
        onSelectTemplate={onSelectTemplate}
        onStartBlank={() => {
          setTemplateGalleryOpen(false);
          setDraftInput(null);
          setDraftSeq((seq) => seq + 1);
          setEditing('new');
        }}
      />

      {/* Quick Share Modal */}
      {/* Keyed per event: one candidate's prefilled name and email must not
          carry into the link shared for the next event (or the next opening). */}
      <ShareEventModal
        key={sharingEventType?.id ?? 'closed'}
        open={Boolean(sharingEventType)}
        eventType={sharingEventType}
        onClose={() => setSharingEventType(null)}
      />
    </div>
  );
}
