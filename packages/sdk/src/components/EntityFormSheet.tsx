import { useCallback, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  DialogTemplateRail,
  FormProgressPill,
  PillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
  type DialogTemplateItem,
  type QuickFillOption,
} from '@linearbits/design/ui/DialogStudio';
import { Btn, Field, Hint, Label, TextArea, TextInput } from '@linearbits/design/ui/formControls';
import { normalizeUiTone } from '@linearbits/design/ui/tone';
import type { EntityApi, PlatformHost } from '../host';
import type { EntityField, EntityRecord, EntitySurface } from '../module';
import { EntityRefPicker } from './EntityRefPicker';
import { rowsSpec } from './entityRows';
import { EntityRowsField, type SdkRowInputProps } from './EntityRowsField';
import { buildInitialDraft, parseFieldPayload } from './entityTableHelpers';
import { Select } from './primitives';
import { Sheet, SheetCancel } from './Sheet';

function isoOffsetDay(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fieldClauseChip(field: EntityField) {
  if (field.type === 'percent') return <SyntaxClauseChip>%</SyntaxClauseChip>;
  if (field.type === 'money') return <SyntaxClauseChip>amount</SyntaxClauseChip>;
  if (field.type === 'json' && !rowsSpec(field)) return <SyntaxClauseChip>json</SyntaxClauseChip>;
  if (field.type === 'ref' && field.refEntity) {
    return <SyntaxClauseChip>{field.refEntity}</SyntaxClauseChip>;
  }
  return undefined;
}

function fieldQuickFill(
  field: EntityField,
  value: string | boolean,
  onChange: (next: string | boolean) => void,
  disabled: boolean,
) {
  if (disabled) return undefined;
  let options: readonly QuickFillOption[] | null = null;
  if (field.type === 'date') {
    options = [
      { label: 'Today', value: isoOffsetDay(0) },
      { label: '+7d', value: isoOffsetDay(7) },
      { label: '+30d', value: isoOffsetDay(30) },
    ];
  } else if (field.type === 'percent') {
    options = [
      { label: '0%', value: '0' },
      { label: '5%', value: '5' },
      { label: '10%', value: '10' },
      { label: '15%', value: '15' },
      { label: '20%', value: '20' },
    ];
  }
  if (!options) return undefined;
  return (
    <QuickFillChips
      label={`Quick fill ${field.label}`}
      options={options}
      activeValue={typeof value === 'string' ? value : undefined}
      onPick={onChange}
    />
  );
}

function usePillEnumOptions(field: EntityField, value: string | boolean) {
  if (field.type !== 'enum' || !field.options) return null;
  const selectable = field.options.filter(
    (opt) => opt.selectable !== false || opt.value === value,
  );
  if (selectable.length < 2 || selectable.length > 5) return null;
  if (selectable.some((opt) => opt.label.length > 18)) return null;
  return selectable;
}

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
}: SdkRowInputProps & {
  readonly host: PlatformHost | null;
  readonly nested?: boolean;
}) {
  return (
    <SdkFieldInputInner
      host={host}
      field={field}
      value={value}
      onChange={onChange}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      aria-required={ariaRequired}
      nested={nested}
    />
  );
}

function SdkFieldInputInner({
  host,
  field,
  value,
  onChange,
  disabled = false,
  id,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-required': ariaRequired,
  nested = false,
}: SdkRowInputProps & {
  readonly host: PlatformHost | null;
  readonly id?: string | undefined;
  readonly nested?: boolean;
}) {
  const NestedInput = useCallback(
    (props: SdkRowInputProps) => <SdkFieldInput {...props} host={host} nested />,
    [host],
  );

  if (field.type === 'boolean') {
    return (
      <label className="inline-flex items-center gap-2 text-sm text-ink">
        <input
          id={id}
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
    const pillOptions = usePillEnumOptions(field, value);
    if (pillOptions && !nested) {
      return (
        <PillChoiceGroup
          name={field.key}
          value={typeof value === 'string' ? value : ''}
          options={pillOptions.map((opt) => ({
            value: opt.value,
            label: opt.label,
            tone: opt.tone ? normalizeUiTone(opt.tone) : undefined,
          }))}
          disabled={disabled}
          allowEmpty={!field.required}
          aria-label={field.label}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          aria-required={ariaRequired}
          onChange={onChange}
        />
      );
    }
    const options = [
      ...(field.required ? [] : [{ value: '', label: 'Select…' }]),
      ...(field.options ?? [])
        .filter((opt) => opt.selectable !== false || opt.value === value)
        .map((opt) => ({ value: opt.value, label: opt.label })),
    ];
    return (
      <Select
        id={id}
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
        id={id}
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
      id={id}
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
  const formRef = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => buildInitialDraft(surface, mode, record));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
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

  const requiredFields = useMemo(
    () => editableFields.filter((field) => field.required && field.type !== 'boolean'),
    [editableFields],
  );
  const missingRequired = useMemo(
    () =>
      requiredFields.filter((field) => {
        const val = draft[field.key];
        const str = typeof val === 'string' ? val.trim() : val ? '1' : '';
        return !str || (Boolean(rowsSpec(field)) && str === '[]');
      }),
    [draft, requiredFields],
  );

  const templatePresets = useMemo<readonly DialogTemplateItem[]>(() => {
    if (mode !== 'create') return [];
    return (surface.presets ?? []).map((preset) => ({
      id: preset.id,
      title: preset.label,
      description: preset.description,
      badge: preset.category,
      badgeTone: 'accent' as const,
      category: preset.category,
    }));
  }, [mode, surface.presets]);

  const applyPreset = (item: DialogTemplateItem) => {
    const preset = (surface.presets ?? []).find((entry) => entry.id === item.id);
    if (!preset) return;
    setActivePresetId(preset.id);
    setDraft((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(preset.values)) {
        if (typeof v === 'boolean') next[k] = v;
        else if (v !== null && v !== undefined) {
          next[k] = typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
        }
      }
      return next;
    });
    setErrors({});
  };

  const handleJumpMissing = () => {
    const next = missingRequired[0];
    if (!next) return;
    const container = formRef.current?.querySelector<HTMLElement>(
      `[data-sdk-field="${next.key}"]`,
    );
    const target = container?.querySelector<HTMLElement>(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [role="combobox"]',
    );
    target?.focus();
    target?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  const submitForm = async () => {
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitForm();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={Object.keys(draft).some((key) => draft[key] !== initial[key])}
      busy={submitting}
      restoreFocusTo={restoreFocusTo}
      title={mode === 'create' ? `New ${surface.noun}` : `Edit ${surface.noun}`}
      onSubmitShortcut={() => {
        if (!submitting) formRef.current?.requestSubmit();
      }}
      sideRail={
        templatePresets.length > 0 ? (
          <DialogTemplateRail
            title={`${surface.noun} templates`}
            items={templatePresets}
            activeId={activePresetId}
            onSelect={applyPreset}
          />
        ) : undefined
      }
      sideRailCount={templatePresets.length}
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
        ref={formRef}
        id={`entity-form-${surface.id}`}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-3"
      >
        {requiredFields.length >= 2 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <FormProgressPill
              completed={requiredFields.length - missingRequired.length}
              total={requiredFields.length}
              nextLabel={missingRequired[0]?.label}
              onJumpNext={handleJumpMissing}
            />
          </div>
        ) : null}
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
              <div key={field.key} data-sdk-field={field.key}>
                <EntityRowsField
                  field={field}
                  value={typeof val === 'string' ? val : '[]'}
                  Input={RowInput}
                  hint={field.hint}
                  error={errors[field.key]}
                  onChange={setVal}
                />
              </div>
            );
          }

          if (field.type === 'boolean') {
            return (
              <div key={field.key} data-sdk-field={field.key}>
                <Field hint={field.hint} error={errors[field.key]}>
                  <SdkFieldInput host={host} field={field} value={Boolean(val)} onChange={setVal} />
                </Field>
              </div>
            );
          }

          if (usePillEnumOptions(field, val ?? '')) {
            const labelId = `entity-form-${surface.id}-${field.key}-label`;
            const msgId = `entity-form-${surface.id}-${field.key}-msg`;
            const err = errors[field.key];
            return (
              <div
                key={field.key}
                data-sdk-field={field.key}
                className="shared-field flex min-w-0 flex-col gap-1 wrap-anywhere"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span id={labelId}>
                    <Label className="shared-field__label">
                      {field.label}
                      {field.required ? (
                        <span aria-hidden="true" className="shared-field__required ms-0.5 text-bad">
                          *
                        </span>
                      ) : null}
                    </Label>
                  </span>
                  {fieldClauseChip(field)}
                </div>
                <PillChoiceGroup
                  name={field.key}
                  value={typeof val === 'string' ? val : ''}
                  options={(field.options ?? [])
                    .filter((opt) => opt.selectable !== false || opt.value === val)
                    .map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                      tone: opt.tone ? normalizeUiTone(opt.tone) : undefined,
                    }))}
                  allowEmpty={!field.required}
                  aria-labelledby={labelId}
                  aria-describedby={err || field.hint ? msgId : undefined}
                  aria-invalid={err ? true : undefined}
                  aria-required={field.required ? true : undefined}
                  onChange={setVal}
                />
                {err ? (
                  <span
                    id={msgId}
                    role="alert"
                    className="shared-field__error text-[length:var(--node-fs-xs,12px)] font-medium text-bad"
                  >
                    {err}
                  </span>
                ) : field.hint ? (
                  <Hint id={msgId} className="shared-field__hint">
                    {field.hint}
                  </Hint>
                ) : null}
              </div>
            );
          }

          return (
            <div key={field.key} data-sdk-field={field.key}>
              <Field
                label={field.label}
                afterLabel={fieldClauseChip(field)}
                required={field.required}
                hint={field.hint}
                error={errors[field.key]}
                quickFill={fieldQuickFill(field, val ?? '', setVal, false)}
              >
                <SdkFieldInputInner
                  host={host}
                  field={field}
                  value={typeof val === 'string' ? val : ''}
                  onChange={setVal}
                />
              </Field>
            </div>
          );
        })}
      </form>
    </Sheet>
  );
}
