import { parseCsvRecords } from '@admin/lib/csv';

export type ContentImportRow = {
  type: 'course' | 'topic' | 'problem';
  id: string;
  title: string;
  courseId?: string;
  topicId?: string;
  summary?: string;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  sortOrder?: number;
  /** A problem row's tier. Left out, the server opens the problem as Pro. */
  access?: 'pro' | 'free';
};

const CONTENT_IMPORT_MAX_ROWS = 100;
export const CONTENT_IMPORT_MAX_BYTES = 512 * 1024;
const CONTENT_IMPORT_COLUMNS = [
  'type',
  'id',
  'title',
  'courseId',
  'topicId',
  'summary',
  'difficulty',
  'sortOrder',
  'access',
] as const;

const TYPES = new Set(['course', 'topic', 'problem']);
const DIFFICULTIES = new Set(['Easy', 'Medium', 'Hard']);
const ACCESS_TIERS = new Set(['pro', 'free']);
const byteLength = (value: string) => new TextEncoder().encode(value).byteLength;

function normalizeRow(value: unknown, index: number): ContentImportRow {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Row ${index} must be an object`);
  }
  const source = value as Record<string, unknown>;
  for (const name of Object.keys(source)) {
    if (!CONTENT_IMPORT_COLUMNS.some((column) => column === name)) {
      throw new Error(`Row ${index}: ${name} is not a supported column`);
    }
  }
  for (const name of CONTENT_IMPORT_COLUMNS.filter((column) => column !== 'sortOrder')) {
    if (source[name] !== undefined && typeof source[name] !== 'string') {
      throw new Error(`Row ${index}: ${name} must be text`);
    }
  }
  const type = String(source.type ?? '').trim();
  const id = String(source.id ?? '').trim();
  const title = String(source.title ?? '').trim();
  const courseId = String(source.courseId ?? '').trim();
  const topicId = String(source.topicId ?? '').trim();
  const summary = String(source.summary ?? '');
  const difficulty = String(source.difficulty ?? '').trim();
  const access = String(source.access ?? '')
    .trim()
    .toLowerCase();
  if (!TYPES.has(type)) throw new Error(`Row ${index}: type must be course, topic, or problem`);
  if (!id || byteLength(id) > 200 || /[/?#\s\0]/.test(id))
    throw new Error(`Row ${index}: id is required and must be at most 200 bytes`);
  if (!title || byteLength(title) > 300 || title.includes('\0'))
    throw new Error(`Row ${index}: title is required and must be at most 300 bytes`);
  if (
    byteLength(courseId) > 200 ||
    byteLength(topicId) > 200 ||
    /[/?#\s\0]/.test(courseId) ||
    /[/?#\s\0]/.test(topicId)
  ) {
    throw new Error(`Row ${index}: parent ids must be at most 200 bytes`);
  }
  if (summary.includes('\0'))
    throw new Error(`Row ${index}: summary contains an invalid character`);
  if (type === 'course' && (courseId || topicId || difficulty || access)) {
    throw new Error(`Row ${index}: course cannot set courseId, topicId, difficulty, or access`);
  }
  if (type === 'topic' && (!courseId || topicId || difficulty || access)) {
    throw new Error(
      `Row ${index}: topic needs courseId and cannot set topicId, difficulty, or access`,
    );
  }
  if (access && !ACCESS_TIERS.has(access)) {
    throw new Error(`Row ${index}: access must be pro or free`);
  }
  if (
    type === 'problem' &&
    (!courseId || !topicId || (difficulty && !DIFFICULTIES.has(difficulty)))
  ) {
    throw new Error(
      `Row ${index}: problem needs courseId and topicId; difficulty must be Easy, Medium, or Hard`,
    );
  }
  let sortOrder: number | undefined;
  if (source.sortOrder !== undefined && source.sortOrder !== null && source.sortOrder !== '') {
    const raw = source.sortOrder;
    if ((typeof raw !== 'number' && typeof raw !== 'string') || !/^-?\d+$/.test(String(raw))) {
      throw new Error(`Row ${index}: sortOrder must be a 32-bit integer`);
    }
    sortOrder = Number(raw);
    if (!Number.isInteger(sortOrder) || sortOrder < -2147483648 || sortOrder > 2147483647) {
      throw new Error(`Row ${index}: sortOrder must be a 32-bit integer`);
    }
  }
  return {
    type: type as ContentImportRow['type'],
    id,
    title,
    ...(courseId ? { courseId } : {}),
    ...(topicId ? { topicId } : {}),
    ...(summary ? { summary } : {}),
    ...(difficulty
      ? { difficulty: difficulty as NonNullable<ContentImportRow['difficulty']> }
      : {}),
    ...(sortOrder !== undefined ? { sortOrder } : {}),
    ...(access ? { access: access as NonNullable<ContentImportRow['access']> } : {}),
  };
}

export function parseContentImport(filename: string, content: string): ContentImportRow[] {
  if (byteLength(content) > CONTENT_IMPORT_MAX_BYTES)
    throw new Error('File is too large (max 512 KiB)');
  let rawRows: unknown[];
  if (/\.json$/i.test(filename)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error('File must contain valid JSON');
    }
    if (!Array.isArray(parsed)) throw new Error('JSON must be an array of rows');
    rawRows = parsed;
  } else if (/\.csv$/i.test(filename)) {
    const [header, ...records] = parseCsvRecords(content);
    if (!header) throw new Error('CSV needs a header row');
    const columns = header.map((column) => column.trim());
    if (
      columns.some(
        (name) => !name || !CONTENT_IMPORT_COLUMNS.some((allowed) => allowed === name),
      ) ||
      new Set(columns).size !== columns.length ||
      !['type', 'id', 'title'].every((name) => columns.includes(name))
    ) {
      throw new Error('CSV needs unique, supported headers including type, id, and title');
    }
    rawRows = records.map((record, index) => {
      if (record.length !== columns.length)
        throw new Error(`Row ${index + 1} has ${record.length} cells; expected ${columns.length}`);
      return Object.fromEntries(columns.map((column, position) => [column, record[position]]));
    });
  } else {
    throw new Error('Choose a .csv or .json file');
  }
  if (rawRows.length === 0 || rawRows.length > CONTENT_IMPORT_MAX_ROWS) {
    throw new Error(`File must contain 1 to ${CONTENT_IMPORT_MAX_ROWS} rows`);
  }
  const rows = rawRows.map((row, index) => normalizeRow(row, index + 1));
  const seen = new Map<string, number>();
  rows.forEach((row, index) => {
    const key = `${row.type}:${row.id}`;
    const previous = seen.get(key);
    if (previous !== undefined)
      throw new Error(`Rows ${previous} and ${index + 1} repeat ${row.type} id ${row.id}`);
    seen.set(key, index + 1);
  });
  return rows;
}

export const contentImportTemplate = () => CONTENT_IMPORT_COLUMNS.join(',') + '\n';
