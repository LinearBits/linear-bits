import { Field, inputCls } from '@admin/shell/forms/adminFormUi';
import {
  PillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
} from '@linearbits/design/ui/DialogStudio';
import type { DialogStepTabItem } from '@linearbits/design/ui/DialogStudioTabs';
import { cn } from '@linearbits/shared/ui/cn';
import { fieldLabel } from './dataUi';
import type { ResourceField, ResourceMeta } from './resourceApi';

export const MULTILINE_TEXT_FIELDS = new Set([
  'summary',
  'description',
  'notes',
  'body',
  'narrative',
  'blurb',
  'explain',
  'prompt',
  'answer',
  'code',
  'raw_text',
  'lesson_body',
]);

export interface ResourceFormSection {
  readonly id: string;
  readonly label: string;
  readonly fields: readonly ResourceField[];
}

export function isHeavyResourceField(field: ResourceField): boolean {
  return (
    field.type === 'jsonb' ||
    field.type === 'text[]' ||
    Boolean(field.heavy) ||
    MULTILINE_TEXT_FIELDS.has(field.name)
  );
}

/** Splits long Data Explorer resource forms (>= 6 editable columns) into logical tabs. */
export function buildResourceFormSections(
  meta: ResourceMeta,
  editableFields: readonly ResourceField[],
): readonly ResourceFormSection[] {
  if (editableFields.length < 6) return [];

  const heavy = editableFields.filter((f) => !f.required && isHeavyResourceField(f));
  const standard = editableFields.filter((f) => f.required || !isHeavyResourceField(f));
  const core = standard.filter((f) => f.required || f.name === meta.pk);
  const optional = standard.filter((f) => !f.required && f.name !== meta.pk);

  const sections: ResourceFormSection[] = [];
  if (core.length > 0) {
    const mergeSingleOptional = optional.length === 1;
    sections.push({
      id: 'core',
      label: 'Core',
      fields: mergeSingleOptional ? [...core, ...optional] : core,
    });
    if (optional.length >= 2) {
      sections.push({ id: 'optional', label: 'Optional', fields: optional });
    }
  } else if (standard.length > 0) {
    if (heavy.length > 0) {
      sections.push({ id: 'core', label: 'Fields', fields: standard });
    } else {
      const splitAt = Math.ceil(standard.length / 2);
      sections.push({ id: 'core', label: 'Core', fields: standard.slice(0, splitAt) });
      sections.push({ id: 'optional', label: 'More', fields: standard.slice(splitAt) });
    }
  }

  if (heavy.length > 0) {
    sections.push({ id: 'content', label: 'JSON & Text', fields: heavy });
  }

  return sections.length >= 2 ? sections : [];
}

export function summarizeResourceFormSections(
  sections: readonly ResourceFormSection[],
  state: Readonly<Record<string, string | boolean>>,
  errorField: string | null,
  editing: boolean,
  pk: string,
): readonly DialogStepTabItem<string>[] {
  return sections.map((section) => {
    const hasError = Boolean(errorField && section.fields.some((f) => f.name === errorField));
    const req = section.fields.filter((f) => f.required && !(editing && f.name === pk));
    const reqDone = req.filter((f) => {
      const v = state[f.name];
      return v !== '' && v !== undefined;
    }).length;
    const filled = section.fields.filter((f) => {
      const v = state[f.name];
      return typeof v === 'boolean' ? v : String(v ?? '').trim() !== '';
    }).length;

    const status = hasError
      ? ('error' as const)
      : req.length > 0
        ? reqDone >= req.length
          ? ('complete' as const)
          : ('pending' as const)
        : filled > 0
          ? ('complete' as const)
          : ('optional' as const);

    const description = hasError
      ? '1 error'
      : req.length > 0
        ? reqDone >= req.length
          ? `${req.length} required ready`
          : `${req.length - reqDone} required`
        : filled > 0
          ? `${filled} of ${section.fields.length} set`
          : `${section.fields.length} optional`;

    return { id: section.id, label: section.label, description, status };
  });
}

export function ResourceFieldInput({
  field,
  value,
  onChange,
  disabled = false,
  isPk = false,
}: {
  field: ResourceField;
  value: string | boolean;
  onChange: (v: string | boolean) => void;
  disabled?: boolean;
  isPk?: boolean;
}) {
  const label = fieldLabel(field.name);

  if (field.type === 'bool') {
    return (
      <label className="flex min-h-8 items-center justify-between gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5">
        <span className="text-xs text-ink">
          {label}
          {field.required ? (
            <span className="ml-1 text-bad" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          className="h-4 w-4 accent-[var(--accent)]"
        />
      </label>
    );
  }

  if (field.enum && field.enum.length > 0) {
    const options = field.enum.includes('') ? field.enum : ['', ...field.enum];
    const nonEmpty = options.filter((opt) => opt !== '');
    if (nonEmpty.length >= 2 && nonEmpty.length <= 5 && nonEmpty.every((o) => o.length <= 18)) {
      return (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-semibold text-ink2">
              {label}
              {field.required ? (
                <span className="ms-1 text-bad" aria-hidden="true">
                  *
                </span>
              ) : null}
            </span>
            <SyntaxClauseChip>enum</SyntaxClauseChip>
          </div>
          <PillChoiceGroup
            aria-label={label}
            value={String(value)}
            disabled={disabled}
            onChange={onChange}
            options={(field.required ? nonEmpty : options).map((opt) => ({
              value: opt,
              label: opt === '' ? '(none)' : opt,
            }))}
          />
        </div>
      );
    }
    return (
      <Field label={label} required={field.required}>
        <select
          className={cn(inputCls, disabled && 'opacity-60')}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          {options.map((opt) => (
            <option key={opt || '_empty'} value={opt}>
              {opt === '' ? '(none)' : opt}
            </option>
          ))}
        </select>
      </Field>
    );
  }

  const isTextarea = isHeavyResourceField(field);
  const mono = field.type === 'jsonb' || field.type === 'uuid';

  const hint = [
    isPk ? 'Primary key — cannot be changed after creation' : '',
    field.help ?? '',
    field.type === 'timestamptz' ? 'ISO 8601, e.g. 2026-01-31T00:00:00Z' : '',
    field.type === 'text[]' ? 'One value per line' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const isoNow = (daysOffset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    if (field.type !== 'date') return d.toISOString();
    const year = String(d.getFullYear()).padStart(4, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] font-semibold text-ink2">
          {label}
          {field.required ? (
            <span className="ms-1 text-bad" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        <SyntaxClauseChip tone={isPk ? 'accent' : 'muted'}>
          {isPk ? 'pk' : field.type}
        </SyntaxClauseChip>
      </div>
      {isTextarea ? (
        <textarea
          aria-label={label}
          className={cn(
            inputCls,
            'min-h-[5rem] resize-y',
            mono && 'font-mono text-xs',
            disabled && 'opacity-60',
          )}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholderFor(field)}
          spellCheck={false}
          disabled={disabled}
        />
      ) : (
        <input
          aria-label={label}
          className={cn(inputCls, mono && 'font-mono text-xs', disabled && 'opacity-60')}
          type={field.type === 'int' || field.type === 'bigint' ? 'number' : 'text'}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholderFor(field)}
          spellCheck={false}
          disabled={disabled}
        />
      )}
      {!disabled && (field.type === 'date' || field.type === 'timestamptz') ? (
        <QuickFillChips
          label={`Quick fill ${label}`}
          onPick={onChange}
          options={[
            { label: field.type === 'date' ? 'Today' : 'Now', value: isoNow(0) },
            { label: '+7d', value: isoNow(7) },
            { label: '+30d', value: isoNow(30) },
          ]}
        />
      ) : null}
      {hint ? <p className="m-0 text-[12px] text-ink3">{hint}</p> : null}
    </div>
  );
}

function placeholderFor(field: ResourceField): string {
  switch (field.type) {
    case 'jsonb':
      return '{ }';
    case 'date':
      return 'YYYY-MM-DD';
    case 'uuid':
      return '00000000-0000-0000-0000-000000000000';
    default:
      return '';
  }
}
