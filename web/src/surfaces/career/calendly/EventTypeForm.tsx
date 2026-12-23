import { useId, useMemo, useRef, useState } from 'react';
import { ChevronDownIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Button } from '@/components/shared/formControls';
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
import { DURATION_OPTIONS, KIND_OPTIONS, TIMEZONE_SUGGESTIONS } from './eventTypePanelOptions';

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

export function EventTypeForm({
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
