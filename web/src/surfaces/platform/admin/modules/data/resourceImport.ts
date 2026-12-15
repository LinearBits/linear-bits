import type { ResourceField, ResourceMeta, ResourceRow } from './resourceApi';
import { parseCsvRecords } from '@admin/lib/csv';

const IMPORT_MAX_ROWS = 100;
export const IMPORT_MAX_BYTES = 512 * 1024;

function csvValue(field: ResourceField, raw: string): unknown {
  if (raw === '') return undefined;
  switch (field.type) {
    case 'bool':
      if (/^(true|yes|1)$/i.test(raw)) return true;
      if (/^(false|no|0)$/i.test(raw)) return false;
      throw new Error(`${field.name} must be true or false`);
    case 'int':
      if (!/^-?\d+$/.test(raw) || Number(raw) < -2147483648 || Number(raw) > 2147483647) {
        throw new Error(`${field.name} must be a 32-bit integer`);
      }
      return Number(raw);
    case 'bigint':
      if (!/^-?\d+$/.test(raw) || BigInt(raw) < -(2n ** 63n) || BigInt(raw) >= 2n ** 63n) {
        throw new Error(`${field.name} must be a 64-bit integer`);
      }
      return raw;
    case 'jsonb':
    case 'text[]':
      try {
        return JSON.parse(raw);
      } catch {
        throw new Error(`${field.name} must contain valid JSON`);
      }
    default:
      return raw;
  }
}

function validateRow(row: ResourceRow, meta: ResourceMeta, index: number): void {
  const fields = new Map(
    meta.fields.filter((field) => field.editable).map((field) => [field.name, field]),
  );
  if (Object.keys(row).length === 0) throw new Error(`Row ${index} has no writable fields`);
  for (const [name, value] of Object.entries(row)) {
    const field = fields.get(name);
    if (!field) throw new Error(`Row ${index}: ${name} is not a writable column`);
    if (value === null) {
      if (field.required) throw new Error(`Row ${index}: ${name} is required`);
      continue;
    }
    if (field.enum && !field.enum.includes(String(value))) {
      throw new Error(`Row ${index}: ${name} must be one of ${field.enum.join(', ')}`);
    }
    if (
      field.type === 'text[]' &&
      (!Array.isArray(value) || value.some((item) => typeof item !== 'string'))
    ) {
      throw new Error(`Row ${index}: ${name} must be an array of strings`);
    }
    if (field.type === 'bool' && typeof value !== 'boolean') {
      throw new Error(`Row ${index}: ${name} must be true or false`);
    }
    if (
      (field.type === 'text' ||
        field.type === 'uuid' ||
        field.type === 'date' ||
        field.type === 'timestamptz') &&
      typeof value !== 'string'
    ) {
      throw new Error(`Row ${index}: ${name} must be text`);
    }
    if (field.type === 'int') {
      if (
        (typeof value !== 'number' && typeof value !== 'string') ||
        !/^-?\d+$/.test(String(value)) ||
        Number(value) < -2147483648 ||
        Number(value) > 2147483647
      ) {
        throw new Error(`Row ${index}: ${name} must be a 32-bit integer`);
      }
      row[name] = Number(value);
    }
    if (
      field.type === 'bigint' &&
      ((typeof value !== 'number' && typeof value !== 'string') ||
        (typeof value === 'number' && !Number.isSafeInteger(value)) ||
        !/^-?\d+$/.test(String(value)) ||
        BigInt(String(value)) < -(2n ** 63n) ||
        BigInt(String(value)) >= 2n ** 63n)
    ) {
      throw new Error(`Row ${index}: ${name} must be a 64-bit integer`);
    }
  }
  for (const field of fields.values()) {
    if (
      field.required &&
      (row[field.name] === undefined || row[field.name] === null || row[field.name] === '')
    ) {
      throw new Error(`Row ${index}: ${field.name} is required`);
    }
  }
}

export function parseResourceImport(
  filename: string,
  content: string,
  meta: ResourceMeta,
): { rows: ResourceRow[]; columns: string[] } {
  if (new TextEncoder().encode(content).byteLength > IMPORT_MAX_BYTES) {
    throw new Error('File is too large (max 512 KiB)');
  }
  let rows: ResourceRow[];
  let columns: string[];
  if (/\.json$/i.test(filename)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error('File must contain valid JSON');
    }
    if (!Array.isArray(parsed)) throw new Error('JSON must be an array of rows');
    rows = parsed as ResourceRow[];
    columns = [
      ...new Set(
        rows.flatMap((row) =>
          row && typeof row === 'object' && !Array.isArray(row) ? Object.keys(row) : [],
        ),
      ),
    ];
  } else if (/\.csv$/i.test(filename)) {
    const [header, ...records] = parseCsvRecords(content);
    if (!header || header.length === 0) throw new Error('CSV needs a header row');
    columns = header.map((name) => name.trim());
    if (columns.some((name) => !name) || new Set(columns).size !== columns.length) {
      throw new Error('CSV headers must be nonempty and unique');
    }
    const fields = new Map(meta.fields.map((field) => [field.name, field]));
    for (const name of columns) {
      if (!fields.get(name)?.editable) throw new Error(`${name} is not a writable column`);
    }
    rows = records.map((record, index) => {
      if (record.length !== columns.length)
        throw new Error(`Row ${index + 1} has ${record.length} cells; expected ${columns.length}`);
      const row: ResourceRow = {};
      for (let column = 0; column < columns.length; column += 1) {
        const name = columns[column]!;
        try {
          const value = csvValue(fields.get(name)!, record[column]!);
          if (value !== undefined) row[name] = value;
        } catch (error) {
          throw new Error(
            `Row ${index + 1}: ${error instanceof Error ? error.message : 'invalid value'}`,
          );
        }
      }
      return row;
    });
  } else {
    throw new Error('Choose a .csv or .json file');
  }
  if (rows.length === 0 || rows.length > IMPORT_MAX_ROWS) {
    throw new Error(`File must contain 1 to ${IMPORT_MAX_ROWS} rows`);
  }
  rows.forEach((row, index) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      throw new Error(`Row ${index + 1} must be an object`);
    }
    validateRow(row, meta, index + 1);
  });
  const keyField = meta.fields.find((field) => field.name === meta.pk && field.editable);
  if (keyField) {
    const firstRowByKey = new Map<string, number>();
    rows.forEach((row, index) => {
      const raw = row[meta.pk];
      if (raw == null) return;
      const key = keyField.type === 'uuid' ? String(raw).toLowerCase() : String(raw);
      const first = firstRowByKey.get(key);
      if (first !== undefined) {
        throw new Error(`Rows ${first} and ${index + 1} have the same ${meta.pk}.`);
      }
      firstRowByKey.set(key, index + 1);
    });
  }
  return { rows, columns };
}

export function importTemplate(meta: ResourceMeta): string {
  return (
    meta.fields
      .filter((field) => field.editable)
      .map((field) => field.name)
      .join(',') + '\n'
  );
}
