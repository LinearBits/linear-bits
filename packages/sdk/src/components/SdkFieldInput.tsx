import { useCallback } from 'react';
import {
  PillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
  type QuickFillOption,
} from '@linearbits/design/ui/DialogStudio';
import { TextArea, TextInput } from '@linearbits/design/ui/formControls';
import { normalizeUiTone } from '@linearbits/design/ui/tone';
import type { PlatformHost } from '../host';
import type { EntityField } from '../module';
import { EntityRefPicker } from './EntityRefPicker';
import { rowsSpec } from './entityRows';
import { EntityRowsField, type SdkRowInputProps } from './EntityRowsField';
import { Select } from './primitives';

function isoOffsetDay(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function fieldClauseChip(field: EntityField) {
  if (field.type === 'percent') return <SyntaxClauseChip>%</SyntaxClauseChip>;
  if (field.type === 'money') return <SyntaxClauseChip>amount</SyntaxClauseChip>;
  if (field.type === 'json' && !rowsSpec(field)) return <SyntaxClauseChip>json</SyntaxClauseChip>;
  if (field.type === 'ref' && field.refEntity) {
    return <SyntaxClauseChip>{field.refEntity}</SyntaxClauseChip>;
  }
  return undefined;
}

export function fieldQuickFill(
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

export function pillEnumOptions(field: EntityField, value: string | boolean) {
  if (field.type !== 'enum' || !field.options) return null;
  const selectable = field.options.filter((opt) => opt.selectable !== false || opt.value === value);
  if (selectable.length < 2 || selectable.length > 5) return null;
  if (selectable.some((opt) => opt.label.length > 18)) return null;
  return selectable;
}

export function SdkFieldInputInner({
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
    (props: SdkRowInputProps) => <SdkFieldInputInner {...props} host={host} nested />,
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
    const pillOptions = pillEnumOptions(field, value);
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
