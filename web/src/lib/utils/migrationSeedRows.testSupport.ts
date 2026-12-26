import { readdirSync, readFileSync } from 'node:fs';

type SeedValue = string | number | boolean | null;

const MIGRATIONS_DIR = new URL('../../../../backend/db/migrations/', import.meta.url);

/** The baselines seed in pg_dump's one-row form: `INSERT INTO t (a, "b") VALUES (…) ON CONFLICT DO NOTHING;`. */
const INSERT_ROW = /^INSERT INTO (\S+) \(([^)]*)\) VALUES \((.*)\) ON CONFLICT DO NOTHING;$/;
const DELETE_WHERE =
  /^DELETE FROM (\S+)\s+WHERE\s+("?[a-z_][a-z0-9_]*"?)\s*=\s*'((?:[^']|'')*)';$/i;
const UPDATE_WHERE =
  /^UPDATE (\S+)\s+SET\s+([\s\S]+?)\s+WHERE\s+((?:"?[a-z_][a-z0-9_]*"?)\s*=\s*'(?:[^']|'')*'(?:\s+AND\s+(?:"?[a-z_][a-z0-9_]*"?)\s*=\s*'(?:[^']|'')*')*);$/i;
/** `(template_id, old, new)` tuples that move rows from a retired item id to its canonical one. */
const REWRITE_COLUMNS = String.raw`\(template_id, old_item_id, new_item_id\)`;
const REWRITE_MATCH = String.raw`WHERE ti\.template_id = r\.template_id AND ti\.item_id = r\.old_item_id`;
const REWRITE_UPDATE = new RegExp(
  String.raw`^WITH rewrites${REWRITE_COLUMNS} AS \( VALUES (.+?) \) UPDATE (\S+) ti SET item_id = r\.new_item_id FROM rewrites r ${REWRITE_MATCH} AND NOT EXISTS \(.+;$`,
);
const REWRITE_DELETE = new RegExp(
  String.raw`^DELETE FROM (\S+) ti USING \( VALUES (.+?) \) AS r${REWRITE_COLUMNS} ${REWRITE_MATCH} AND EXISTS \(.+;$`,
);
const REWRITE_TUPLE = /\('([^']+)',\s*'([^']+)',\s*'([^']+)'\)/g;
const STRING_EQUALITY = /("?[a-z_][a-z0-9_]*"?)\s*=\s*'((?:[^']|'')*)'/gi;
const BARE_VALUE = /^(?:NULL|true|false|-?\d+(?:\.\d+)?)(?=, |$)/;

let migrations: { name: string; lines: string[] }[] | undefined;

const MODULE_ORDER = [
  'base',
  'identity',
  'platform',
  'erp',
  'billing',
  'learn',
  'jobs',
  'collab',
  'video',
] as const;

function migrationLines() {
  if (migrations) return migrations;
  const order = (name: string) => Number(/^\d+/.exec(name)![0]);
  const loaded: { name: string; lines: string[] }[] = [];
  for (const mod of MODULE_ORDER) {
    const modDir = new URL(`${mod}/`, MIGRATIONS_DIR);
    let entries: string[];
    try {
      entries = readdirSync(modDir);
    } catch {
      continue;
    }
    const sorted = entries
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort((a, b) => order(a) - order(b) || a.localeCompare(b));
    for (const name of sorted) {
      loaded.push({
        name: `${mod}/${name}`,
        lines: readFileSync(new URL(name, modDir), 'utf8').split('\n'),
      });
    }
  }
  migrations = loaded;
  return migrations;
}

function sqlValues(text: string): SeedValue[] {
  const values: SeedValue[] = [];
  let rest = text;
  for (;;) {
    if (rest.startsWith("'")) {
      let value = '';
      let index = 1;
      for (;;) {
        const quote = rest.indexOf("'", index);
        if (quote < 0) throw new Error(`Unterminated SQL string in: ${text.slice(0, 80)}`);
        value += rest.slice(index, quote);
        index = quote + 1;
        if (rest[index] !== "'") break;
        value += "'";
        index += 1;
      }
      values.push(value);
      rest = rest.slice(index);
    } else {
      const token = BARE_VALUE.exec(rest)?.[0];
      if (token === undefined) throw new Error(`Unreadable SQL value: ${rest.slice(0, 80)}`);
      values.push(token === 'NULL' ? null : (JSON.parse(token) as number | boolean));
      rest = rest.slice(token.length);
    }
    if (!rest) return values;
    if (!rest.startsWith(', ')) throw new Error(`Unreadable SQL value: ${rest.slice(0, 80)}`);
    rest = rest.slice(2);
  }
}

/** The whole statement around `lines[index]`, on one line, including a `WITH` above it. */
function statementAt(lines: string[], index: number) {
  let start = index;
  while (start > 0 && lines[start - 1]!.trim() && !/(?:;|^--.*)$/.test(lines[start - 1]!.trim())) {
    start -= 1;
  }
  let end = index;
  while (end + 1 < lines.length && !lines[end]!.trim().endsWith(';')) end += 1;
  return lines
    .slice(start, end + 1)
    .map((line) => line.trim())
    .join(' ');
}

/** Applies an item-id rewrite to `rows`; false when the statement is not one. */
function applyRewrite(rows: Record<string, SeedValue>[], table: string, statement: string) {
  const update = REWRITE_UPDATE.exec(statement);
  const remove = REWRITE_DELETE.exec(statement);
  const [target, tuples] = update ? [update[2], update[1]] : [remove?.[1], remove?.[2]];
  if (target !== table || !tuples) return false;
  for (const [, templateId, oldId, newId] of tuples.matchAll(REWRITE_TUPLE)) {
    const at = (itemId: string | undefined) =>
      rows.findIndex((row) => row.template_id === templateId && row.item_id === itemId);
    const old = at(oldId);
    if (old < 0) continue;
    if (update && at(newId) < 0) rows[old]!.item_id = newId!;
    if (remove && at(newId) >= 0) rows.splice(old, 1);
  }
  return true;
}

/**
 * Every row `backend/db/migrations` seeds into `table` (schema-qualified), in apply
 * order, keyed by column. Any other top-level write to the table — UPDATE,
 * DELETE, COPY, or an INSERT in another shape — throws, naming the file and
 * line: a seed change this reader cannot see would let the seed drift from its
 * TypeScript source with every check still green.
 */
export function migrationSeedRows(table: string): Readonly<Record<string, SeedValue>>[] {
  const writes = new RegExp(
    String.raw`^(?:insert\s+into|update|delete\s+from|copy|truncate(?:\s+table)?)\s+(?:only\s+)?${table.replaceAll('.', '\\.')}\b`,
    'i',
  );
  const rows: Record<string, SeedValue>[] = [];
  for (const { name, lines } of migrationLines()) {
    lines.forEach((line, index) => {
      if (!writes.test(line)) return;
      if (applyRewrite(rows, table, statementAt(lines, index))) return;
      if (/^delete\s+from\s+/i.test(line)) {
        const stmt = line.trim().endsWith(';')
          ? line.trim()
          : `${line.trim()} ${(lines[index + 1] ?? '').trim()}`;
        const del = DELETE_WHERE.exec(stmt);
        if (del?.[1] === table) {
          const column = del[2]!.replaceAll('"', '');
          const value = del[3]!.replaceAll("''", "'");
          for (let i = rows.length - 1; i >= 0; i -= 1) {
            if (rows[i]?.[column] === value) rows.splice(i, 1);
          }
          return;
        }
      }
      if (/^update\s+/i.test(line)) {
        const parts = [line.trim()];
        let cursor = index;
        while (!parts[parts.length - 1]!.endsWith(';') && cursor + 1 < lines.length) {
          cursor += 1;
          parts.push(lines[cursor]!.trim());
        }
        const upd = UPDATE_WHERE.exec(parts.join(' '));
        if (upd?.[1] === table) {
          const conditions = [...upd[3]!.matchAll(STRING_EQUALITY)].map((match) => ({
            column: match[1]!.replaceAll('"', ''),
            value: match[2]!.replaceAll("''", "'"),
          }));
          const setMatches = [...upd[2]!.matchAll(STRING_EQUALITY)];
          for (const row of rows) {
            if (!conditions.every(({ column, value }) => row[column] === value)) continue;
            for (const m of setMatches) {
              row[m[1]!.replaceAll('"', '')] = m[2]!.replaceAll("''", "'");
            }
          }
          return;
        }
      }
      const match = INSERT_ROW.exec(line);
      const columns = match?.[1] === table ? match[2]!.split(', ') : [];
      const values = match?.[1] === table ? sqlValues(match[3]!) : [];
      if (!columns.length || columns.length !== values.length) {
        throw new Error(
          `${name}:${index + 1} writes ${table} in a shape migrationSeedRows cannot read; teach it that shape.`,
        );
      }
      rows.push(
        Object.fromEntries(columns.map((column, i) => [column.replaceAll('"', ''), values[i]!])),
      );
    });
  }
  if (!rows.length) throw new Error(`No migration seeds ${table}.`);
  return rows;
}
