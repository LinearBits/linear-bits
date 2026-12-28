import { Loader2Icon, SaveIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { Field, inputCls, primaryBtnCls, UnsavedPill } from '@admin/shell/forms/adminFormUi';
import type { AdminEventType, AdminEventTypeInput } from './schedulingApi';
import { OWNER_LIST_ID, ReadOnlyNote, ownerOptions } from './schedulingShared';
import { NUMBER_BOUNDS, TIMEZONE_LIST_ID, numberError, type NumberKey } from './eventTypesHelpers';

export function EventTypeFormPane({
  hasTarget,
  canManage,
  creating,
  locked,
  saving,
  dirty,
  numbersInvalid,
  draft,
  rows,
  timeZones,
  onSet,
  onSave,
}: {
  hasTarget: boolean;
  canManage: boolean;
  creating: boolean;
  locked: boolean;
  saving: boolean;
  dirty: boolean;
  numbersInvalid: boolean;
  draft: AdminEventTypeInput;
  rows: readonly AdminEventType[];
  timeZones: readonly string[];
  onSet: <K extends keyof AdminEventTypeInput>(key: K, value: AdminEventTypeInput[K]) => void;
  onSave: () => void;
}) {
  // An empty field is NaN, not 0: Number('') would send 0 and the server would
  // quietly raise it to its minimum.
  const numberField = (label: string, key: NumberKey) => {
    const error = numberError(draft[key], key);
    return (
      <Field label={label} {...(error ? { error } : {})}>
        <input
          className={inputCls}
          type="number"
          min={NUMBER_BOUNDS[key].min}
          max={NUMBER_BOUNDS[key].max}
          step={1}
          value={Number.isFinite(draft[key]) ? draft[key] : ''}
          disabled={locked}
          onChange={(event) => {
            const raw = event.target.value.trim();
            onSet(key, raw === '' ? Number.NaN : Number(raw));
          }}
        />
      </Field>
    );
  };

  return (
    <section className="min-h-0 overflow-auto rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_30%,transparent)] p-3">
      {!hasTarget ? (
        <p className={consoleChrome.empty}>
          {canManage
            ? 'Select an event type, or create a new one.'
            : 'Select an event type to inspect it.'}
        </p>
      ) : (
        <>
          <p className="mb-2 text-sm font-semibold text-ink">
            {creating ? 'New event type' : draft.title || 'Event type'}
          </p>
          {!canManage ? (
            <div className="mb-2">
              <ReadOnlyNote>create or edit event types</ReadOnlyNote>
            </div>
          ) : null}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2">
            <Field
              label="Owner profile ID"
              required={creating}
              hint={creating ? 'Owns the public booking link.' : 'Ownership cannot be reassigned.'}
            >
              <input
                className={inputCls}
                value={draft.ownerProfileId ?? ''}
                disabled={!creating || locked}
                list={OWNER_LIST_ID}
                onChange={(event) => onSet('ownerProfileId', event.target.value)}
              />
              <datalist id={OWNER_LIST_ID}>{ownerOptions(rows)}</datalist>
            </Field>
            <Field label="Title" required>
              <input
                className={inputCls}
                value={draft.title}
                disabled={locked}
                maxLength={200}
                onChange={(event) => onSet('title', event.target.value)}
              />
            </Field>
            <Field label="Kind">
              <select
                className={inputCls}
                value={draft.kind}
                disabled={locked}
                onChange={(event) => onSet('kind', event.target.value as 'meeting' | 'interview')}
              >
                <option value="interview">interview</option>
                <option value="meeting">meeting</option>
              </select>
            </Field>
            {numberField('Duration (minutes)', 'durationMinutes')}
            <Field label="Timezone" required>
              <input
                className={inputCls}
                value={draft.timezone}
                disabled={locked}
                placeholder="America/Chicago"
                list={TIMEZONE_LIST_ID}
                onChange={(event) => onSet('timezone', event.target.value)}
              />
              <datalist id={TIMEZONE_LIST_ID}>
                {timeZones.map((zone) => (
                  <option key={zone} value={zone} />
                ))}
              </datalist>
            </Field>
            <Field label="Location">
              <input
                className={inputCls}
                value={draft.location}
                disabled={locked}
                maxLength={500}
                onChange={(event) => onSet('location', event.target.value)}
              />
            </Field>
            {numberField('Buffer before', 'bufferBeforeMin')}
            {numberField('Buffer after', 'bufferAfterMin')}
            {numberField('Minimum notice', 'minNoticeMin')}
            {numberField('Advance window (days)', 'maxAdvanceDays')}
            <Field label="Status">
              <select
                className={inputCls}
                value={draft.status}
                disabled={locked}
                onChange={(event) => onSet('status', event.target.value as 'active' | 'archived')}
              >
                <option value="active">active</option>
                <option value="archived">archived</option>
              </select>
            </Field>
            <div className="flex items-end">
              <label className="flex items-center gap-2 pb-1.5 text-xs text-ink2">
                <input
                  type="checkbox"
                  checked={draft.linkEnabled}
                  disabled={locked}
                  onChange={(event) => onSet('linkEnabled', event.target.checked)}
                />
                Public booking link enabled
              </label>
            </div>
            <Field label="Description" className="col-span-full">
              <textarea
                className={cn(inputCls, 'min-h-16')}
                value={draft.description}
                disabled={locked}
                maxLength={5000}
                onChange={(event) => onSet('description', event.target.value)}
              />
            </Field>
            <Field
              label="Operator reason"
              className="col-span-full"
              required
              hint="Stored with the change in operation history."
            >
              <textarea
                className={cn(inputCls, 'min-h-12')}
                value={draft.reason}
                disabled={locked}
                maxLength={500}
                onChange={(event) => onSet('reason', event.target.value)}
              />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              tabIndex={saving || !dirty || !canManage || numbersInvalid ? -1 : 0}
              type="button"
              className={primaryBtnCls}
              disabled={saving || !dirty || !canManage || numbersInvalid}
              onClick={onSave}
            >
              {saving ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <SaveIcon className="h-3.5 w-3.5" />
              )}
              {creating ? 'Create event type' : 'Save event type'}
            </button>
            {dirty ? <UnsavedPill /> : null}
          </div>
        </>
      )}
    </section>
  );
}
