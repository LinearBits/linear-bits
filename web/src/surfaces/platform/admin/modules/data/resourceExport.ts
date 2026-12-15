import { csvCell } from '@admin/lib/csv';
import type { ResourceMeta, ResourceRow } from './resourceApi';

export { downloadTextFile } from '@admin/lib/csv';

export type ExportFormat = 'csv' | 'json';

/** Server caps a page at 200 rows; export walks the result set at that width. */
export const EXPORT_CHUNK = 200;
/**
 * Ceiling on an export walk. The append-only tables (attempts, events, audit
 * log) run to hundreds of thousands of rows, which is hundreds of sequential
 * requests and a multi-hundred-MB string buffered in the tab.
 */
export const EXPORT_MAX_ROWS = 50_000;

/**
 * The file an export produces. The walk reads the list endpoint, whose
 * projection drops heavy columns (jsonb, narrative, code, before/after), so the
 * CSV never promises a header every cell would be blank under.
 */
export function buildExportFile(
  meta: Pick<ResourceMeta, 'name' | 'fields'>,
  rows: readonly ResourceRow[],
  format: ExportFormat,
): { content: string; mime: string; filename: string } {
  const filename = `${meta.name}-${rows.length}-rows.${format}`;
  if (format === 'json') {
    return { content: JSON.stringify(rows, null, 2), mime: 'application/json', filename };
  }
  const cols = meta.fields.filter((field) => !field.heavy);
  // Sensitive columns arrive already replaced by the server's mask, so the
  // header says so rather than shipping a column of bullets.
  const header = cols.map((field) => (field.sensitive ? `${field.name} (masked)` : field.name));
  const content = [
    header.join(','),
    ...rows.map((row) => cols.map((field) => csvCell(row[field.name])).join(',')),
  ].join('\n');
  return { content, mime: 'text/csv', filename };
}
