import { Suspense, lazy, useId, useMemo, useRef, useState } from 'react';
import { BookmarkPlusIcon, ChevronDownIcon, LayoutTemplateIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@linearbits/shared/ui/formControls';
import type {
  CalendlyEventKind,
  CalendlyEventType,
  CalendlyEventTypeInput,
} from '@/platform/api/calendlyApi';
import {
  CalCard,
  Field,
  Segmented,
  TextInput,
  browserTimezone,
  isValidIanaTimezone,
} from './calendlyUi';
import { EventTypePresetChips } from './EventTypePresetChips';
import { openBlanks } from './openBlanks';
import { DURATION_OPTIONS, KIND_OPTIONS, TIMEZONE_SUGGESTIONS } from './eventTypePanelOptions';
import { BOOKING_RULES_PRESETS, matchesRules, placeChoices } from './eventTypePresets';
import { spanText } from './templates/eventTypeText';

const SaveEventTypeTemplate = lazy(() =>
  import('./templates/SaveEventTypeTemplate').then((module) => ({
    default: module.SaveEventTypeTemplate,
  })),
);

const NO_PLACES: readonly string[] = [];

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

/** A number box can be empty for a moment; say nothing until it holds a real amount. */
const hintProps = (minutes: number, none: string): { hint?: string } =>
  Number.isInteger(minutes) && minutes >= 0 ? { hint: minutes ? spanText(minutes) : none } : {};

export function EventTypeForm({
  initial,
  places = NO_PLACES,
  onCancel,
  onSubmit,
  onOpenTemplates,
  onDraftChange,
}: {
  initial?: CalendlyEventType | CalendlyEventTypeInput | undefined;
  onCancel: () => void;
  /** Resolves true when the save landed; false keeps the form open with an error. */
  onSubmit: (input: CalendlyEventTypeInput) => Promise<boolean>;
  onOpenTemplates?: () => void;
  /** Places the owner's other event types use. */
  places?: readonly string[];
  /** Every edit, so the owner can go back to it after a template replaces the form. */
  onDraftChange?: (input: CalendlyEventTypeInput) => void;
}) {
  const [form, setForm] = useState<FormState>(() => formFrom(initial));
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  // The form has no color control, and a duplicate must not lose the color it had.
  const color = initial?.color && !('id' in initial) ? { color: initial.color } : {};
  const change = (patch: Partial<FormState>) => {
    const next = { ...form, ...patch };
    setForm(next);
    onDraftChange?.({ ...next, ...color });
  };
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    change({ [key]: value } as Pick<FormState, K>);

  const choices = placeChoices(places);
  // Never offered over an address or a link somebody typed.
  const offerPlaces = form.location.trim() === '' || choices.includes(form.location);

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
    const [blank] = openBlanks([title, form.location, form.description]);
    if (blank) {
      setError(`Replace [[${blank}]] or take it out. Guests would see it as it is.`);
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
        ...color,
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
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-theme border border-edge bg-panel2 px-3 py-2">
          <span className="text-[13px] text-ink2">
            Start from a ready event type, or fill in the form.
          </span>
          <Button variant="quiet" size="sm" onClick={onOpenTemplates} className="gap-1.5">
            <LayoutTemplateIcon aria-hidden className="h-3.5 w-3.5" /> Browse templates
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
          <span className="text-[12px] text-ink3">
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

        <div className="flex min-w-0 flex-col gap-1.5 sm:col-span-2">
          <Field label="Location / meeting link">
            <TextInput
              value={form.location}
              onChange={(e) => set('location', e.target.value)}
              placeholder={
                form.kind === 'interview'
                  ? 'Leave empty to meet in the interview room'
                  : 'https://meet.google.com/abc-defg-hij'
              }
              maxLength={500}
            />
          </Field>
          {offerPlaces ? (
            <EventTypePresetChips
              label="Ready places"
              chips={choices.map((place) => ({
                id: place,
                label: place,
                selected: place === form.location,
              }))}
              onPick={(place) => set('location', place === form.location ? '' : place)}
            />
          ) : null}
        </div>

        <Field label="Description" className="sm:col-span-2">
          <textarea
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            rows={3}
            maxLength={5000}
            placeholder="What you will cover, what guests should bring, and what happens after."
            className="w-full rounded-theme border border-edge bg-bg px-3 py-2 text-sm text-ink outline-none placeholder:text-muted-foreground focus:border-edge2 focus:ring-1 focus:ring-accent"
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
        <Field
          label="Timezone"
          hint="IANA name, e.g. America/New_York"
          className="col-span-2 sm:col-span-4"
        >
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
        <div className="col-span-2 flex min-w-0 flex-col gap-1.5 sm:col-span-4">
          <span className="text-xs font-medium text-ink2">Gaps and notice</span>
          <EventTypePresetChips
            label="Ready gaps and notice"
            chips={BOOKING_RULES_PRESETS.map((preset) => ({
              ...preset,
              selected: matchesRules(form, preset.rules),
            }))}
            onPick={(id) => {
              const preset = BOOKING_RULES_PRESETS.find((item) => item.id === id);
              if (preset) change(preset.rules);
            }}
          />
          <span className="text-[12px] text-ink3">
            {BOOKING_RULES_PRESETS.find((preset) => matchesRules(form, preset.rules))?.hint ??
              'Pick one to fill the four boxes below, or set your own.'}
          </span>
        </div>
        <Field label="Buffer before (min)" {...hintProps(form.bufferBeforeMin, 'No gap')}>
          <TextInput
            type="number"
            min={0}
            max={1440}
            step={1}
            value={form.bufferBeforeMin}
            onChange={(e) => set('bufferBeforeMin', Number(e.target.value))}
          />
        </Field>
        <Field label="Buffer after (min)" {...hintProps(form.bufferAfterMin, 'No gap')}>
          <TextInput
            type="number"
            min={0}
            max={1440}
            step={1}
            value={form.bufferAfterMin}
            onChange={(e) => set('bufferAfterMin', Number(e.target.value))}
          />
        </Field>
        <Field
          label="Minimum notice (min)"
          {...hintProps(form.minNoticeMin, 'Up to the last minute')}
        >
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
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => void submit()} loading={saving}>
          {initial && 'id' in initial ? 'Save changes' : 'Create event type'}
        </Button>
        <Button variant="quiet" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button
          variant="quiet"
          size="sm"
          className="ms-auto gap-1.5"
          onClick={() => setSavingTemplate(true)}
          disabled={saving}
        >
          <BookmarkPlusIcon aria-hidden className="h-3.5 w-3.5" /> Save as template
        </Button>
      </div>
      {savingTemplate ? (
        <Suspense fallback={null}>
          <SaveEventTypeTemplate input={form} onClose={() => setSavingTemplate(false)} />
        </Suspense>
      ) : null}
    </CalCard>
  );
}
