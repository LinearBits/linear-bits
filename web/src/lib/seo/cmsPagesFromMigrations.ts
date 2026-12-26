/**
 * Replays the `platform.pages` writes in backend/db/migrations to recover each seeded CMS
 * page (Terms, Privacy, Refunds, Cookies, Help, Sub-processors) as the database
 * holds it after the last migration — so the crawler shell can carry the real
 * policy text instead of a title and a link list.
 *
 * Pure (no fs): the generator reads the files and passes them in.
 */
import {
  describeSqlToken as describe,
  splitSqlStatements as statements,
  SqlParser as Parser,
  tokenizeSql as tokenize,
  type SqlExpr as Expr,
  type SqlJson as Json,
  type SqlScope as Scope,
  type SqlSubQuery as SubQuery,
  type SqlToken as Token,
} from './cmsSqlParser';

export type CmsBlock = Readonly<{
  id: string;
  pluginId: string;
  data: Readonly<Record<string, unknown>>;
}>;

export type CmsPage = Readonly<{
  slug: string;
  title: string;
  summary: string;
  published: boolean;
  root: readonly CmsBlock[];
  /** Migration file that last changed this row. */
  source: string;
}>;

export type MigrationFile = Readonly<{ name: string; sql: string }>;

function clone<T extends Json>(value: T): T {
  return structuredClone(value);
}

function asText(value: Json): string | null {
  if (value === null) return null;
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function jsonPath(value: Json): string[] {
  const text = String(value ?? '');
  const body = text.replace(/^\{|\}$/g, '');
  return body ? body.split(',').map((part) => part.trim().replace(/^"|"$/g, '')) : [];
}

function getPath(target: Json, path: readonly string[]): Json {
  let node: Json = target;
  for (const key of path) {
    if (Array.isArray(node)) node = node[Number(key)] ?? null;
    else if (node && typeof node === 'object') node = node[key] ?? null;
    else return null;
  }
  return node;
}

function setPath(target: Json, path: readonly string[], value: Json, create: boolean): Json {
  if (target === null || typeof target !== 'object') return target;
  const root = clone(target);
  let node: Json = root;
  for (const [index, key] of path.entries()) {
    const last = index === path.length - 1;
    if (Array.isArray(node)) {
      const at = Number(key);
      if (last) node[at] = value;
      else node = node[at] ?? null;
    } else if (node && typeof node === 'object') {
      if (last) {
        if (create || key in node) node[key] = value;
      } else node = node[key] ?? null;
    }
    if (node === null || typeof node !== 'object') return root;
  }
  return root;
}

function like(text: string, pattern: string): boolean {
  const source = pattern
    .split('')
    .map((ch) => (ch === '%' ? '.*' : ch === '_' ? '.' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    .join('');
  return new RegExp(`^${source}$`, 's').test(text);
}

function truthy(value: Json): boolean {
  return value === true;
}

function evaluate(expr: Expr, scope: Scope): Json {
  switch (expr.t) {
    case 'lit':
      return expr.v;
    case 'ref': {
      const key = expr.path.join('.');
      if (key in scope) return scope[key] ?? null;
      const tail = expr.path[expr.path.length - 1]!;
      if (expr.path.length > 1 && tail in scope) return scope[tail] ?? null;
      throw new Error(`Unknown column ${key}`);
    }
    case 'cast': {
      const value = evaluate(expr.e, scope);
      if (expr.to === 'jsonb' || expr.to === 'json') {
        return typeof value === 'string' ? (JSON.parse(value) as Json) : value;
      }
      if (expr.to === 'text') return asText(value);
      return value;
    }
    case 'not':
      return !truthy(evaluate(expr.e, scope));
    case 'isnull': {
      const isNull = evaluate(expr.e, scope) === null;
      return expr.negate ? !isNull : isNull;
    }
    case 'row':
      return expr.items.map((item) => evaluate(item, scope));
    case 'distinct': {
      const differs =
        JSON.stringify(evaluate(expr.l, scope)) !== JSON.stringify(evaluate(expr.r, scope));
      return expr.negate ? !differs : differs;
    }
    case 'in': {
      const value = asText(evaluate(expr.e, scope));
      const hit = expr.list.some((item) => asText(evaluate(item, scope)) === value);
      return expr.negate ? !hit : hit;
    }
    case 'case': {
      for (const branch of expr.whens) {
        if (truthy(evaluate(branch.c, scope))) return evaluate(branch.v, scope);
      }
      return expr.otherwise ? evaluate(expr.otherwise, scope) : null;
    }
    case 'exists':
      return subqueryRows(expr.q, scope).length > 0;
    case 'sub': {
      const rows = subqueryRows(expr.q, scope);
      const select = expr.q.select;
      if (select.t === 'call' && select.name === 'jsonb_agg') {
        return rows.length ? rows.map((row) => evaluate(select.args[0]!, row)) : null;
      }
      return rows.length ? evaluate(select, rows[0]!) : null;
    }
    case 'bin':
      return binary(expr, scope);
    case 'call':
      return call(expr, scope);
  }
}

function subqueryRows(q: SubQuery, scope: Scope): Scope[] {
  const source = evaluate(q.source, scope);
  const items = Array.isArray(source) ? source : [];
  const rows = items.map((item, index) => {
    const bound: Record<string, Json> = { ...scope };
    if (q.columns.length) {
      bound[`${q.alias}.${q.columns[0]}`] = item;
      bound[q.columns[0]!] = item;
      if (q.columns[1]) {
        bound[`${q.alias}.${q.columns[1]}`] = index + 1;
        bound[q.columns[1]] = index + 1;
      }
    } else {
      bound[q.alias] = item;
    }
    return bound;
  });
  const joined = rows.map((row) => {
    let bound: Record<string, Json> = row;
    for (const join of q.joins) {
      const match = subqueryRows(join.sub, bound).find((inner) => truthy(evaluate(join.on, inner)));
      const select = join.sub.select;
      const column = select.t === 'ref' ? select.path[select.path.length - 1]! : 'value';
      bound = { ...bound, [`${join.alias}.${column}`]: match ? evaluate(select, match) : null };
    }
    return bound;
  });
  const filtered = q.where ? joined.filter((row) => truthy(evaluate(q.where!, row))) : joined;
  return q.limit === undefined ? filtered : filtered.slice(0, q.limit);
}

function binary(expr: Extract<Expr, { t: 'bin' }>, scope: Scope): Json {
  if (expr.op === 'and') return truthy(evaluate(expr.l, scope)) && truthy(evaluate(expr.r, scope));
  if (expr.op === 'or') return truthy(evaluate(expr.l, scope)) || truthy(evaluate(expr.r, scope));
  const left = evaluate(expr.l, scope);
  const right = evaluate(expr.r, scope);
  switch (expr.op) {
    case '=':
      return left === null || right === null ? null : asText(left) === asText(right);
    case '<>':
      return left === null || right === null ? null : asText(left) !== asText(right);
    case 'like':
      return left === null || right === null ? null : like(asText(left)!, asText(right)!);
    case '->':
    case '->>': {
      const value = getPath(left, [String(right)]);
      return expr.op === '->>' ? asText(value) : value;
    }
    case '#>':
    case '#>>': {
      const value = getPath(left, jsonPath(right));
      return expr.op === '#>>' ? asText(value) : value;
    }
    case '||':
      if (left === null || right === null) return null;
      if (Array.isArray(left)) return [...left, ...(Array.isArray(right) ? right : [right])];
      if (typeof left === 'object' && typeof right === 'object' && !Array.isArray(right)) {
        return { ...left, ...right };
      }
      return `${asText(left)}${asText(right)}`;
    default:
      throw new Error(`Unsupported operator ${expr.op}`);
  }
}

function call(expr: Extract<Expr, { t: 'call' }>, scope: Scope): Json {
  const args = () => expr.args.map((arg) => evaluate(arg, scope));
  switch (expr.name) {
    case 'jsonb_build_object':
    case 'json_build_object': {
      const values = args();
      const out: Record<string, Json> = {};
      for (let i = 0; i < values.length; i += 2) out[String(values[i])] = values[i + 1] ?? null;
      return out;
    }
    case 'jsonb_build_array':
    case 'json_build_array':
      return args();
    case 'to_jsonb':
    case 'to_json':
      return args()[0] ?? null;
    case 'coalesce':
      return args().find((value) => value !== null) ?? null;
    case 'replace': {
      const [text, from, to] = args();
      if (text === null) return null;
      return String(text)
        .split(String(from))
        .join(String(to ?? ''));
    }
    case 'jsonb_set': {
      const [target, path, value, create] = args();
      return setPath(target ?? null, jsonPath(path ?? null), value ?? null, create !== false);
    }
    case 'jsonb_typeof': {
      const value = args()[0];
      if (value === null || value === undefined) return null;
      return Array.isArray(value) ? 'array' : typeof value === 'object' ? 'object' : typeof value;
    }
    case 'now':
      return null;
    default:
      throw new Error(`Unsupported function ${expr.name}()`);
  }
}

type Row = { slug: string; title: string; summary: string; published: boolean; content: Json };

const PAGE_COLUMNS = ['slug', 'title', 'summary', 'published', 'content'] as const;

function rowScope(row: Row, alias?: string): Record<string, Json> {
  const scope: Record<string, Json> = {};
  for (const column of PAGE_COLUMNS) {
    scope[column] = row[column];
    scope[`pages.${column}`] = row[column];
    scope[`platform.pages.${column}`] = row[column];
    scope[`public.pages.${column}`] = row[column];
    if (alias) scope[`${alias}.${column}`] = row[column];
  }
  return scope;
}

function parseContentValue(value: Json): Json {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      return JSON.parse(trimmed) as Json;
    }
  }
  return value;
}

function assign(row: Row, column: string, value: Json): void {
  if (column === 'content') row.content = parseContentValue(value);
  else if (column === 'title') row.title = String(value ?? '');
  else if (column === 'summary') row.summary = String(value ?? '');
  else if (column === 'published') row.published = value === true;
}

/** True when the statement writes `platform.pages` (or legacy `public.pages` / bare `pages`). */
function writesPages(tokens: readonly Token[]): boolean {
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token.kind !== 'word') continue;
    const previous = tokens[i - 1];
    const deleting =
      token.value === 'from' && previous?.kind === 'word' && previous.value === 'delete';
    if (token.value !== 'into' && token.value !== 'update' && !deleting) continue;
    const a = tokens[i + 1];
    const dot = tokens[i + 2];
    const b = tokens[i + 3];
    if (a?.kind === 'word' && a.value === 'pages') return true;
    if (
      a?.kind === 'word' &&
      (a.value === 'platform' || a.value === 'public') &&
      dot?.kind === 'op' &&
      dot.value === '.' &&
      b?.kind === 'word' &&
      b.value === 'pages'
    )
      return true;
  }
  return false;
}

function tableName(parser: Parser): void {
  const first = parser.word();
  if ((first === 'platform' || first === 'public') && parser.maybeOp('.')) parser.word('pages');
  else if (first !== 'pages') throw new Error(`Expected platform.pages, got ${first}`);
}

function assignments(parser: Parser): { column: string; value: Expr }[] {
  const out: { column: string; value: Expr }[] = [];
  do {
    let column = parser.word();
    while (parser.maybeOp('.')) column = parser.word();
    parser.op('=');
    out.push({ column, value: parser.expr() });
  } while (parser.maybeOp(','));
  return out;
}

function runStatement(
  tokens: Token[],
  pages: Map<string, Row & { source: string }>,
  source: string,
) {
  const parser = new Parser(tokens);
  const ctes: Record<string, Json> = {};
  const cteNames = new Set<string>();
  if (parser.maybeWord('with')) {
    do {
      const name = parser.word();
      cteNames.add(name);
      const columns: string[] = [];
      if (parser.maybeOp('(')) {
        do columns.push(parser.word());
        while (parser.maybeOp(','));
        parser.op(')');
      }
      parser.word('as');
      parser.op('(');
      parser.word('values');
      parser.op('(');
      const values = parser.list().map((value) => evaluate(value, {}));
      parser.op(')');
      // A CTE is bound as one row, so a second row would be dropped silently.
      if (parser.isOp(',')) throw new Error(`CTE ${name} has more than one VALUES row`);
      parser.op(')');
      columns.forEach((column, index) => {
        ctes[`${name}.${column}`] = values[index] ?? null;
      });
    } while (parser.maybeOp(','));
  }

  if (parser.maybeWord('insert')) {
    parser.word('into');
    tableName(parser);
    parser.op('(');
    const columns: string[] = [];
    do columns.push(parser.word());
    while (parser.maybeOp(','));
    parser.op(')');
    parser.word('values');
    const tuples: Json[][] = [];
    do {
      parser.op('(');
      tuples.push(parser.list().map((value) => evaluate(value, ctes)));
      parser.op(')');
    } while (parser.maybeOp(','));
    let mode: 'error' | 'nothing' | { column: string; value: Expr }[] = 'error';
    let conflictWhere: Expr | undefined;
    if (parser.maybeWord('on')) {
      parser.word('conflict');
      if (parser.maybeOp('(')) {
        while (!parser.maybeOp(')')) parser.next();
      }
      parser.word('do');
      if (parser.maybeWord('nothing')) mode = 'nothing';
      else {
        parser.word('update');
        parser.word('set');
        mode = assignments(parser);
        if (parser.maybeWord('where')) conflictWhere = parser.expr();
      }
    }
    if (!parser.done) throw new Error(`Unexpected ${describe(parser.peek()!)} after INSERT`);
    for (const tuple of tuples) {
      const incoming: Row = { slug: '', title: '', summary: '', published: false, content: null };
      columns.forEach((column, index) => {
        if (column === 'slug') incoming.slug = String(tuple[index] ?? '');
        else assign(incoming, column, tuple[index] ?? null);
      });
      const existing = pages.get(incoming.slug);
      if (!existing) {
        pages.set(incoming.slug, { ...incoming, source });
        continue;
      }
      if (mode === 'nothing') continue;
      if (mode === 'error') throw new Error(`Duplicate insert of page ${incoming.slug}`);
      const scope = { ...ctes, ...rowScope(existing) };
      for (const column of PAGE_COLUMNS) scope[`excluded.${column}`] = incoming[column];
      if (conflictWhere && !truthy(evaluate(conflictWhere, scope))) continue;
      const values = mode.map(({ column, value }) => [column, evaluate(value, scope)] as const);
      for (const [column, value] of values) assign(existing, column, value);
      existing.source = source;
    }
    return;
  }

  if (parser.maybeWord('delete')) {
    parser.word('from');
    tableName(parser);
    parser.maybeWord('as');
    const alias = parser.isWord('where') ? undefined : parser.word();
    parser.word('where');
    const where = parser.expr();
    for (const [slug, row] of pages) {
      if (truthy(evaluate(where, { ...ctes, ...rowScope(row, alias) }))) pages.delete(slug);
    }
    return;
  }

  parser.word('update');
  tableName(parser);
  let alias: string | undefined;
  if (parser.maybeWord('as')) alias = parser.word();
  else if (!parser.isWord('set')) alias = parser.word();
  parser.word('set');
  const sets = assignments(parser);
  if (parser.maybeWord('from')) {
    // `from replacement` — the CTE is already bound by name; any other table
    // is data this replay does not have.
    do {
      const from = parser.word();
      if (!cteNames.has(from)) throw new Error(`UPDATE … FROM ${from}, which is not a CTE`);
    } while (parser.maybeOp(','));
  }
  const where = parser.maybeWord('where') ? parser.expr() : undefined;
  if (!parser.done) throw new Error(`Unexpected ${describe(parser.peek()!)} after UPDATE`);
  for (const row of pages.values()) {
    const scope = { ...ctes, ...rowScope(row, alias) };
    if (where && !truthy(evaluate(where, scope))) continue;
    const values = sets.map(({ column, value }) => [column, evaluate(value, scope)] as const);
    for (const [column, value] of values) assign(row, column, value);
    row.source = source;
  }
}

const MIGRATION_MODULE_ORDER = [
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

function parseMigrationPath(name: string): { moduleRank: number; num: number; tail: string } {
  const slash = name.indexOf('/');
  if (slash > 0) {
    const mod = name.slice(0, slash);
    const file = name.slice(slash + 1);
    const rank = MIGRATION_MODULE_ORDER.indexOf(mod as (typeof MIGRATION_MODULE_ORDER)[number]);
    const n = Number(/^(\d+)/.exec(file)?.[1] ?? Number.NaN);
    return { moduleRank: rank >= 0 ? rank : MIGRATION_MODULE_ORDER.length, num: n, tail: file };
  }
  const n = Number(/^(\d+)/.exec(name)?.[1] ?? Number.NaN);
  return { moduleRank: -1, num: n, tail: name };
}

/** Migrations in apply order: module dependency order, numeric prefix, then filename. */
function migrationOrder(a: MigrationFile, b: MigrationFile): number {
  const pa = parseMigrationPath(a.name);
  const pb = parseMigrationPath(b.name);
  if (pa.moduleRank !== pb.moduleRank) return pa.moduleRank - pb.moduleRank;
  if (pa.num !== pb.num && Number.isFinite(pa.num) && Number.isFinite(pb.num)) {
    return pa.num - pb.num;
  }
  return pa.tail.localeCompare(pb.tail);
}

function toBlocks(content: Json): CmsBlock[] {
  const parsed = parseContentValue(content);
  const root = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.root : null;
  if (!Array.isArray(root)) return [];
  return root.flatMap((node) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return [];
    const data =
      node.data && typeof node.data === 'object' && !Array.isArray(node.data) ? node.data : {};
    return [{ id: String(node.id ?? ''), pluginId: String(node.pluginId ?? ''), data }];
  });
}

/** A `platform.pages` write inside a DO block or function body, which no token walk sees. */
const PAGE_WRITE_IN_BODY =
  /\b(?:insert\s+into|update|delete\s+from)\s+(?:(?:platform|public)\s*\.\s*)?pages\b/i;

/** Every `platform.pages` row the migrations leave behind, keyed by slug. */
export function replayCmsPages(migrations: readonly MigrationFile[]): ReadonlyMap<string, CmsPage> {
  const pages = new Map<string, Row & { source: string }>();
  for (const file of [...migrations].sort(migrationOrder)) {
    let tokens: Token[];
    try {
      tokens = tokenize(file.sql);
    } catch (error) {
      throw new Error(`${file.name}: ${(error as Error).message}`);
    }
    for (const statement of statements(tokens)) {
      const hidden = statement.some(
        (token) => token.kind === 'str' && token.dollar && PAGE_WRITE_IN_BODY.test(token.value),
      );
      if (!hidden && !writesPages(statement)) continue;
      try {
        if (hidden) throw new Error('page write inside a dollar-quoted body');
        runStatement(statement, pages, file.name);
      } catch (error) {
        throw new Error(
          `${file.name}: cannot replay a platform.pages write (${(error as Error).message}). ` +
            'Teach src/lib/seo/cmsPagesFromMigrations.ts this SQL shape so the crawler shell keeps the real page text.',
        );
      }
    }
  }
  const out = new Map<string, CmsPage>();
  for (const [slug, row] of pages) {
    out.set(slug, {
      slug,
      title: row.title,
      summary: row.summary,
      published: row.published,
      root: toBlocks(row.content),
      source: row.source,
    });
  }
  return out;
}
