import { useCallback, useMemo, useState, type FormEvent, type RefObject } from 'react';
import { Btn, Field, TextArea, TextInput } from '@linearbits/design/ui/formControls';
import type { EntityApi, PlatformHost } from '../host';
import type { EntityRecord, EntitySurface } from '../module';
import { EntityRefPicker } from './EntityRefPicker';
import { rowsSpec } from './entityRows';
import { EntityRowsField, type SdkRowInputProps } from './EntityRowsField';
import { buildInitialDraft, parseFieldPayload } from './entityTableHelpers';
import { Select } from './primitives';
import { Sheet, SheetCancel } from './Sheet';

export function SdkFieldInput({
  host,
  field,
  value,
  onChange,
  disabled = false,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-required': ariaRequired,
  nested = false,
}: SdkRowInputProps & { readonly host: PlatformHost | null; readonly nested?: boolean }) {
  const NestedInput = useCallback(
    (props: SdkRowInputProps) => <SdkFieldInput {...props} host={host} nested />,
    [host],
  );

  if (field.type === 'boolean') {
    return (
      <label className="inline-flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={Boolean(value)}
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          aria-required={ariaRequired}
          onChange={(e) => onChange(e.target.checked)}
          className="accent-[var(--accent)]"
        />
        <span>{field.label}</span>
      </label>
    );
  }

  if (field.type === 'enum') {
    const options = [
      ...(field.required ? [] : [{ value: '', label: 'Select…' }]),
      ...(field.options ?? [])
        .filter((opt) => opt.selectable !== false || opt.value === value)
        .map((opt) => ({ value: opt.value, label: opt.label })),
    ];
    return (
      <Select
        options={options}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-required={ariaRequired}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  // Rows inside a row are edited as their JSON, which saves exactly what was
  // typed; the structured editor would hand its untyped drafts to the outer row.
  if (rowsSpec(field) && !nested) {
    return (
      <EntityRowsField
        field={field}
        value={typeof value === 'string' ? value : '[]'}
        disabled={disabled}
        Input={NestedInput}
        onChange={onChange}
      />
    );
  }

  if (field.type === 'ref' && field.refEntity && host) {
    return (
      <EntityRefPicker
        host={host}
        entity={field.refEntity}
        filter={field.refFilter}
        name={field.key}
        label={field.label}
        value={typeof value === 'string' ? value : ''}
        required={field.required === true}
        disabled={disabled}
        placeholder={field.placeholder}
        onChange={onChange}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        aria-required={ariaRequired}
      />
    );
  }

  if (field.type === 'longtext' || field.type === 'json') {
    return (
      <TextArea
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-required={ariaRequired}
        value={typeof value === 'string' ? value : ''}
        placeholder={field.placeholder}
        rows={field.type === 'json' ? 5 : 3}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  const inputType =
    field.type === 'number' ||
    field.type === 'integer' ||
    field.type === 'money' ||
    field.type === 'percent'
      ? 'number'
      : field.type === 'date'
        ? 'date'
        : field.type === 'datetime'
          ? 'datetime-local'
          : field.type === 'email'
            ? 'email'
            : field.type === 'phone'
              ? 'tel'
              : field.type === 'url'
                ? 'url'
                : 'text';

  return (
    <TextInput
      type={inputType}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      aria-required={ariaRequired}
      step={field.type === 'integer' ? '1' : inputType === 'number' ? 'any' : undefined}
      value={typeof value === 'string' ? value : ''}
      placeholder={field.placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function EntityFormSheet<R extends EntityRecord>({
  mode,
  surface,
  record,
  api,
  host,
  restoreFocusTo,
  onClose,
  onSaved,
  onError,
}: {
  readonly mode: 'create' | 'edit';
  readonly surface: EntitySurface;
  readonly record?: R | undefined;
  readonly api: EntityApi<R>;
  readonly host: PlatformHost | null;
  readonly restoreFocusTo?: RefObject<HTMLButtonElement | null> | undefined;
  readonly onClose: () => void;
  readonly onSaved: (record: R, verb: 'created' | 'updated') => void;
  readonly onError: (message: string) => void;
}) {
  const [initial] = useState(() => buildInitialDraft(surface, mode, record));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const currentStatus = String(
    record?.[surface.statusField ?? 'status'] ?? surface.initialStatus ?? '',
  );
  const RowInput = useCallback(
    (props: SdkRowInputProps) => <SdkFieldInput {...props} host={host} nested />,
    [host],
  );

  const editableFields = useMemo(
    () =>
      surface.fields.filter((field) => {
        if (field.readOnly || field.form === false) return false;
        if (mode === 'edit' && field.form === 'create') return false;
        if (
          mode === 'edit' &&
          field.editableIn?.length &&
          !field.editableIn.includes(currentStatus)
        ) {
          return false;
        }
        return true;
      }),
    [currentStatus, mode, surface.fields],
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const { values, errors: fieldErrors } = parseFieldPayload(
      surface.fields,
      draft,
      mode,
      currentStatus,
    );
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }
    setSubmitting(true);
    try {
      const saved =
        mode === 'create'
          ? await api.create(values)
          : await api.update(
              String(record?.id ?? ''),
              values,
              typeof record?.['updatedAt'] === 'string' ? record['updatedAt'] : undefined,
            );
      onSaved(saved, mode === 'create' ? 'created' : 'updated');
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to save ${surface.noun}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={Object.keys(draft).some((key) => draft[key] !== initial[key])}
      busy={submitting}
      restoreFocusTo={restoreFocusTo}
      title={mode === 'create' ? `New ${surface.noun}` : `Edit ${surface.noun}`}
      footer={
        <>
          <SheetCancel size="sm" />
          <Btn
            variant="primary"
            size="sm"
            type="submit"
            form={`entity-form-${surface.id}`}
            loading={submitting}
          >
            {mode === 'create' ? `Create ${surface.noun}` : 'Save changes'}
          </Btn>
        </>
      }
    >
      <form
        id={`entity-form-${surface.id}`}
        noValidate
        onSubmit={(e) => void handleSubmit(e)}
        className="flex flex-col gap-3"
      >
        {editableFields.map((field) => {
          const val = draft[field.key];
          const setVal = (next: string | boolean) => {
            setDraft((prev) => ({ ...prev, [field.key]: next }));
            setErrors((prev) => {
              if (!prev[field.key]) return prev;
              const copy = { ...prev };
              delete copy[field.key];
              return copy;
            });
          };

          if (rowsSpec(field)) {
            return (
              <EntityRowsField
                key={field.key}
                field={field}
                value={typeof val === 'string' ? val : '[]'}
                Input={RowInput}
                hint={field.hint}
                error={errors[field.key]}
                onChange={setVal}
              />
            );
          }

          if (field.type === 'boolean') {
            return (
              <Field key={field.key} hint={field.hint} error={errors[field.key]}>
                <SdkFieldInput host={host} field={field} value={Boolean(val)} onChange={setVal} />
              </Field>
            );
          }

          return (
            <Field
              key={field.key}
              label={field.label}
              required={field.required}
              hint={field.hint}
              error={errors[field.key]}
            >
              <SdkFieldInput
                host={host}
                field={field}
                value={typeof val === 'string' ? val : ''}
                onChange={setVal}
              />
            </Field>
          );
        })}
      </form>
    </Sheet>
  );
}
