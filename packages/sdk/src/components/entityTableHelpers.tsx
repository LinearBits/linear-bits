import type { ReactNode } from 'react';
import { TimestampInfo } from '@linearbits/design/ui/TelemetryPrimitives';
import type { EntityField, EntityRecord, EntitySurface } from '../module';
import {
  checkRows,
  formatRowsPlainText,
  parseRowsDraft,
  rowsDraftText,
  rowsSpec,
} from './entityRows';
import { EntityRowsTable } from './EntityRowsField';
import { Badge } from './primitives';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvCell(raw: string): string {
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function downloadCsv(
  filename: string,
  fields: readonly EntityField[],
  rows: readonly EntityRecord[],
  refLabels?: ReadonlyMap<string, string>,
): void {
  if (typeof document === 'undefined') return;
  const header = fields.map((f) => escapeCsvCell(f.label)).join(',');
  const lines = rows.map((row) =>
    fields.map((f) => escapeCsvCell(formatPlainValue(f, row, refLabels))).join(','),
  );
  // Excel reads a CSV as UTF-8 only when it starts with a byte order mark.
  const blob = new Blob(['\uFEFF', [header, ...lines].join('\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

let sdkDateFormatter: Intl.DateTimeFormat | null = null;
let sdkDateTimeFormatter: Intl.DateTimeFormat | null = null;
let sdkNumberFormatter: Intl.NumberFormat | null = null;
const sdkCurrencyFormatters = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(currency: string): Intl.NumberFormat {
  let fmt = sdkCurrencyFormatters.get(currency);
  if (!fmt) {
    fmt = new Intl.NumberFormat(undefined, { style: 'currency', currency });
    sdkCurrencyFormatters.set(currency, fmt);
  }
  return fmt;
}

export function formatPlainValue(
  field: EntityField,
  record: EntityRecord,
  refLabels?: ReadonlyMap<string, string>,
): string {
  const raw = record[field.key];
  if (raw === null || raw === undefined || raw === '') return '';
  if (field.type === 'boolean') return raw === true || raw === 'true' ? 'Yes' : 'No';
  if (field.type === 'enum') {
    const str = String(raw);
    return field.options?.find((opt) => opt.value === str)?.label ?? str;
  }
  if (field.type === 'ref') {
    const str = String(raw);
    return (
      (field.refEntity ? refLabels?.get(`${field.refEntity}:${str}`) : undefined) ??
      refLabels?.get(str) ??
      str
    );
  }
  if (field.type === 'date' || field.type === 'datetime') {
    const dt = new Date(String(raw));
    if (!Number.isNaN(dt.getTime())) {
      if (field.type === 'datetime') {
        sdkDateTimeFormatter ??= new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'short',
        });
        return sdkDateTimeFormatter.format(dt);
      }
      sdkDateFormatter ??= new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
      return sdkDateFormatter.format(dt);
    }
  }
  if (field.type === 'money' || field.type === 'number' || field.type === 'integer') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(num)) {
      if (field.type === 'money') {
        const currency =
          field.currencyField && typeof record[field.currencyField] === 'string'
            ? String(record[field.currencyField])
            : 'USD';
        try {
          return getCurrencyFormatter(currency).format(num);
        } catch {
          return String(num);
        }
      }
      sdkNumberFormatter ??= new Intl.NumberFormat();
      return sdkNumberFormatter.format(num);
    }
  }
  if (field.type === 'percent') {
    const num = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(num)) return `${num}%`;
  }
  if (field.type === 'json') {
    if (rowsSpec(field)) {
      return formatRowsPlainText(field, raw, (sub, row) => formatPlainValue(sub, row, refLabels));
    }
    if (typeof raw === 'object') return JSON.stringify(raw);
  }
  return String(raw);
}

export function renderFieldCell(
  field: EntityField,
  record: EntityRecord,
  refLabels?: ReadonlyMap<string, string>,
  mode: 'cell' | 'detail' = 'cell',
): ReactNode {
  const raw = record[field.key];
  if (rowsSpec(field)) {
    if (mode === 'detail') {
      return (
        <EntityRowsTable
          field={field}
          value={raw}
          renderSub={(sub, row) => renderFieldCell(sub, row, refLabels, 'cell')}
          formatSub={(sub, row) => formatPlainValue(sub, row, refLabels)}
        />
      );
    }
    const summary = formatPlainValue(field, record, refLabels);
    return summary || <span className="text-ink3">—</span>;
  }
  if (raw === null || raw === undefined || raw === '') {
    return <span className="text-ink3">—</span>;
  }
  if (field.type === 'enum') {
    const str = String(raw);
    const opt = field.options?.find((o) => o.value === str);
    return <Badge tone={opt?.tone ?? 'neutral'}>{opt?.label ?? str}</Badge>;
  }
  if (field.type === 'boolean') {
    const yes = raw === true || raw === 'true';
    return <Badge tone={yes ? 'good' : 'neutral'}>{yes ? 'Yes' : 'No'}</Badge>;
  }
  if (mode === 'detail' && field.type === 'datetime') {
    const dt = new Date(String(raw));
    if (!Number.isNaN(dt.getTime())) {
      return <TimestampInfo value={dt} />;
    }
  }
  return formatPlainValue(field, record, refLabels);
}

function toInputValue(field: EntityField, record?: EntityRecord): string {
  if (rowsSpec(field)) {
    return rowsDraftText(field, record ? record[field.key] : field.defaultValue);
  }
  const raw = record ? record[field.key] : field.defaultValue;
  if (raw === null || raw === undefined) {
    if (field.type === 'enum' && field.required) {
      return field.options?.find((opt) => opt.selectable !== false)?.value ?? '';
    }
    return '';
  }
  if (field.type === 'json' && typeof raw === 'object') {
    return JSON.stringify(raw, null, 2);
  }
  if (field.type === 'date' && typeof raw === 'string') {
    return raw.slice(0, 10);
  }
  if (field.type === 'datetime' && typeof raw === 'string') {
    return raw.slice(0, 16);
  }
  return String(raw);
}

export function buildInitialDraft(
  surface: EntitySurface,
  mode: 'create' | 'edit',
  record?: EntityRecord,
): Record<string, string | boolean> {
  const draft: Record<string, string | boolean> = {};
  for (const field of surface.fields) {
    if (field.type === 'boolean') {
      const raw = record ? record[field.key] : field.defaultValue;
      draft[field.key] = Boolean(raw);
    } else {
      draft[field.key] = toInputValue(field, record);
    }
  }
  if (mode === 'create' && surface.initialStatus) {
    const statusKey = surface.statusField ?? 'status';
    if (!draft[statusKey]) {
      draft[statusKey] = surface.initialStatus;
    }
  }
  return draft;
}

export function parseFieldPayload(
  fields: readonly EntityField[],
  draft: Readonly<Record<string, string | boolean>>,
  mode: 'create' | 'edit',
  currentStatus: string,
): { values: Record<string, unknown>; errors: Record<string, string> } {
  const values: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const field of fields) {
    if (field.readOnly) continue;
    if (field.form === false) continue;
    if (mode === 'edit' && field.form === 'create') continue;
    if (mode === 'edit' && field.editableIn?.length && !field.editableIn.includes(currentStatus)) {
      continue;
    }
    const raw = draft[field.key];
    if (field.type === 'boolean') {
      values[field.key] = Boolean(raw);
      continue;
    }
    if (rowsSpec(field)) {
      const checked = checkRows(field, parseRowsDraft(typeof raw === 'string' ? raw : '[]'));
      if (checked.message) {
        errors[field.key] = checked.message;
      } else {
        values[field.key] = checked.value;
      }
      continue;
    }
    const text = typeof raw === 'string' ? raw.trim() : '';
    if (!text) {
      if (field.required) {
        errors[field.key] = `${field.label} is required`;
      } else if (mode === 'edit') {
        values[field.key] = null;
      }
      continue;
    }
    if (
      field.type === 'number' ||
      field.type === 'money' ||
      field.type === 'percent' ||
      field.type === 'integer'
    ) {
      const num = Number(text);
      if (!Number.isFinite(num) || (field.type === 'integer' && !Number.isInteger(num))) {
        errors[field.key] =
          field.type === 'integer' ? 'Must be a whole number' : 'Must be a valid number';
        continue;
      }
      values[field.key] = num;
      continue;
    }
    if (field.type === 'json') {
      try {
        values[field.key] = JSON.parse(text);
      } catch {
        errors[field.key] = 'Must be valid JSON';
      }
      continue;
    }
    values[field.key] = text;
  }

  return { values, errors };
}

export function isRecordLocked(surface: EntitySurface, record: EntityRecord): boolean {
  if (!surface.lockedWhen) return false;
  return Object.entries(surface.lockedWhen).some(([k, v]) => record[k] === v);
}

export function canEditRecord(
  surface: EntitySurface,
  record: EntityRecord,
  canPerm: (p: string) => boolean,
): boolean {
  if (surface.allowEdit === false) return false;
  if (!canPerm(`${surface.resource}:edit`)) return false;
  return !isRecordLocked(surface, record);
}

export function canDeleteRecord(
  surface: EntitySurface,
  record: EntityRecord,
  canPerm: (p: string) => boolean,
): boolean {
  if (surface.allowDelete === false) return false;
  if (!canPerm(`${surface.resource}:delete`)) return false;
  if (isRecordLocked(surface, record)) return false;
  if (surface.deletableIn?.length) {
    const status = String(record[surface.statusField ?? 'status'] ?? '');
    return surface.deletableIn.includes(status);
  }
  return true;
}
