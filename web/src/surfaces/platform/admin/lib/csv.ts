import { csvCell } from '@linearbits/shared/csv';
import { downloadText } from '@/lib/utils/downloadBlob';

/**
 * The console's one CSV writer. Every export (Database, Feedback, Accounts,
 * Revenue, Audit, …) goes through `csvCell`, so a formula-injection fix lands
 * everywhere at once instead of in whichever copy someone remembered.
 */
export { csvCell };

export function parseCsvRecords(source: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let cell = '';
  let quoted = false;
  let afterQuote = false;
  const text = source.replace(/^\uFEFF/, '');
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
        afterQuote = true;
      } else {
        cell += char;
      }
      continue;
    }
    if (afterQuote && char !== ',' && char !== '\n' && char !== '\r') {
      throw new Error(`Invalid CSV near character ${index + 1}`);
    }
    afterQuote = false;
    if (char === '"') {
      if (cell !== '') throw new Error(`Invalid CSV near character ${index + 1}`);
      quoted = true;
    } else if (char === ',') {
      record.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      record.push(cell);
      if (record.length > 1 || record[0] !== '') records.push(record);
      record = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error('CSV has an unclosed quoted cell');
  if (cell !== '' || record.length > 0) {
    record.push(cell);
    if (record.length > 1 || record[0] !== '') records.push(record);
  }
  return records;
}

export type CsvColumn<Row> = {
  header: string;
  value: (row: Row) => unknown;
};

export function toCsv<Row>(columns: readonly CsvColumn<Row>[], rows: readonly Row[]): string {
  return [
    columns.map((column) => csvCell(column.header)).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(column.value(row))).join(',')),
  ].join('\n');
}

/** Hands a text file to the browser's download flow. */
export function downloadTextFile(content: string, mime: string, filename: string) {
  downloadText(filename, content, mime);
}

/**
 * `name-2026-10-21.csv`, so repeated exports sort by day instead of overwriting.
 * The operator's local day: a UTC stamp dated an evening export tomorrow.
 */
export function csvFilename(name: string, now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `${name}-${day}.csv`;
}

export function downloadCsv<Row>(
  name: string,
  columns: readonly CsvColumn<Row>[],
  rows: readonly Row[],
): void {
  downloadTextFile(toCsv(columns, rows), 'text/csv', csvFilename(name));
}
