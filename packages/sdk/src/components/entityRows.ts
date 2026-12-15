import type { EntityField, EntityRecord, EntityRowField, EntityRows } from '../module';

export type RowDraft = Readonly<Record<string, unknown>>;

export interface RowProblems {
  readonly fields: Readonly<Record<string, string>>;
  readonly row: string | null;
}

export interface RowsCheck {
  readonly rows: readonly (RowProblems | null)[];
  readonly list: string | null;
  readonly message: string | null;
  readonly value: readonly unknown[] | null;
}

export function rowsSpec(field: EntityField): EntityRows | null {
  return field.type === 'json' && field.rows && field.rows.fields.length > 0 ? field.rows : null;
}

function inSentence(label: string): string {
  return label
    .split(' ')
    .map((word) => (/^[A-Z][A-Z0-9]/.test(word) ? word : word.toLowerCase()))
    .join(' ');
}

function capitalized(text: string): string {
  return text ? text[0]!.toUpperCase() + text.slice(1) : text;
}

export function rowsNoun(spec: EntityRows, plural = false): string {
  return plural ? `${spec.noun}s` : spec.noun;
}

export function rowName(spec: EntityRows, index: number): string {
  return `${capitalized(spec.noun)} ${index + 1}`;
}

export function storedItems(value: unknown): readonly unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string' && value.trim().startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function isPlainObject(value: unknown): value is EntityRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asTyped(sub: EntityField, value: unknown): string | boolean {
  if (sub.type === 'boolean') return value === true || value === 'true';
  if (value === null || value === undefined) return '';
  if (sub.type === 'date' && typeof value === 'string') return value.slice(0, 10);
  if (sub.type === 'datetime' && typeof value === 'string') return value.slice(0, 16);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function rowFromItem(spec: EntityRows, item: unknown): RowDraft {
  const first = spec.fields[0]!.key;
  const row: EntityRecord = spec.toRow
    ? spec.toRow(item)
    : isPlainObject(item) && !spec.scalar
      ? item
      : { [first]: item };
  const draft: Record<string, unknown> = { ...row };
  for (const sub of spec.fields) {
    draft[sub.key] = asTyped(sub, row[sub.key]);
  }
  return draft;
}

export function blankRow(spec: EntityRows): RowDraft {
  const draft: Record<string, unknown> = {};
  for (const sub of spec.fields) {
    draft[sub.key] = asTyped(sub, sub.defaultValue);
  }
  return draft;
}

export function rowsFromValue(field: EntityField, value: unknown): readonly RowDraft[] {
  const spec = rowsSpec(field);
  if (!spec) return [];
  return storedItems(value).map((item) => rowFromItem(spec, item));
}

export function rowsDraftText(field: EntityField, value: unknown): string {
  return JSON.stringify(rowsFromValue(field, value));
}

export function parseRowsDraft(text: string): readonly RowDraft[] {
  return storedItems(text).filter(isPlainObject);
}

export function visibleRowFields(spec: EntityRows, row: RowDraft): readonly EntityRowField[] {
  return spec.fields.filter((sub) => !sub.when || sub.when(row));
}

type TypedResult = { readonly value: unknown } | { readonly problem: string };

function typedSubValue(sub: EntityField, raw: unknown, only: boolean): TypedResult {
  if (sub.type === 'boolean') return { value: raw === true || raw === 'true' };
  const text = typeof raw === 'string' ? raw.trim() : raw == null ? '' : String(raw);
  const name = inSentence(sub.label);
  if (text === '') {
    if (!sub.required) return { value: null };
    if (only) return { problem: 'Fill this in or remove it.' };
    return {
      problem: `${sub.type === 'enum' || sub.type === 'ref' ? 'Choose' : 'Enter'} ${name}.`,
    };
  }
  switch (sub.type) {
    case 'number':
    case 'money':
    case 'percent': {
      const n = Number(text);
      return Number.isFinite(n) ? { value: n } : { problem: `Enter ${name} as a number.` };
    }
    case 'integer': {
      const n = Number(text);
      return Number.isInteger(n) ? { value: n } : { problem: `Enter ${name} as a whole number.` };
    }
    case 'enum':
      return sub.options?.some((o) => o.value === text)
        ? { value: text }
        : { problem: `Choose ${name}.` };
    case 'json':
      try {
        return { value: JSON.parse(text) };
      } catch {
        return { problem: `Enter valid JSON for ${name}.` };
      }
    default:
      return { value: text };
  }
}

function typedRow(
  spec: EntityRows,
  row: RowDraft,
): { readonly typed: EntityRecord; readonly fields: Record<string, string> } {
  const own = new Set(spec.fields.map((sub) => sub.key));
  const typed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!own.has(key)) typed[key] = value;
  }
  const fields: Record<string, string> = {};
  for (const sub of visibleRowFields(spec, row)) {
    const result = typedSubValue(sub, row[sub.key], spec.fields.length === 1);
    if ('problem' in result) fields[sub.key] = result.problem;
    else typed[sub.key] = result.value;
  }
  return { typed, fields };
}

function lowerFirst(text: string): string {
  return /^[A-Z][a-z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text;
}

export function checkRows(field: EntityField, rows: readonly RowDraft[]): RowsCheck {
  const spec = rowsSpec(field);
  if (!spec) return { rows: [], list: null, message: null, value: [] };
  const typed = rows.map((row) => typedRow(spec, row));
  const all = typed.map((t) => t.typed);
  const problems = typed.map(({ typed: values, fields }, index): RowProblems | null => {
    const row =
      Object.keys(fields).length === 0 ? (spec.check?.(values, index, all) ?? null) : null;
    return Object.keys(fields).length > 0 || row ? { fields, row } : null;
  });
  const min = Math.max(spec.min ?? 0, field.required ? 1 : 0);
  const list =
    rows.length < min
      ? `Add at least ${min === 1 ? 'one' : min} ${rowsNoun(spec, min !== 1)}.`
      : spec.max !== undefined && rows.length > spec.max
        ? `Keep at most ${spec.max} ${rowsNoun(spec, spec.max !== 1)}.`
        : null;
  const firstBad = problems.findIndex((p) => p !== null);
  const bad = firstBad >= 0 ? problems[firstBad]! : null;
  const message =
    list ??
    (bad
      ? `${rowName(spec, firstBad)}: ${lowerFirst(Object.values(bad.fields)[0] ?? bad.row ?? '')}`
      : null);
  const first = spec.fields[0]!.key;
  const value = message
    ? null
    : all.map((row) => (spec.toItem ? spec.toItem(row) : spec.scalar ? row[first] : row));
  return { rows: problems, list, message, value };
}

const LABEL_KEYS = [
  'full_name',
  'display_name',
  'name',
  'title',
  'label',
  'code',
  'number',
  'reference',
  'email',
];

/** Human-readable label for a referenced record. */
export function pickRecordLabel(record: EntityRecord): string {
  for (const key of LABEL_KEYS) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  const first = record['first_name'];
  const last = record['last_name'];
  const person = [first, last]
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
    .join(' ');
  if (person) return person;
  for (const suffixes of [['_number', 'sku'], ['_name']]) {
    for (const [key, value] of Object.entries(record)) {
      if (
        suffixes.some((suffix) => key === suffix || key.endsWith(suffix)) &&
        typeof value === 'string' &&
        value.trim()
      ) {
        return value.trim();
      }
    }
  }
  return typeof record.id === 'string' ? record.id.slice(0, 8) : '';
}

export function formatRowsPlainText(
  field: EntityField,
  value: unknown,
  formatSub: (sub: EntityField, row: EntityRecord) => string,
): string {
  const spec = rowsSpec(field);
  if (!spec) return typeof value === 'string' ? value : JSON.stringify(value);
  return rowsFromValue(field, value)
    .map((row) =>
      visibleRowFields(spec, row)
        .filter((sub) => sub.column !== false)
        .map((sub) => formatSub(sub, row))
        .filter(Boolean)
        .join(' · '),
    )
    .filter(Boolean)
    .join('; ');
}
