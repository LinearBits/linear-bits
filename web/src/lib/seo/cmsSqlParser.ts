export type SqlToken =
  /** `dollar`: a `$$ … $$` body (a DO block or function), which can hide a page write. */
  | { kind: 'str'; value: string; dollar?: true }
  | { kind: 'num'; value: number }
  | { kind: 'word'; value: string }
  | { kind: 'op'; value: string };

export type SqlJson = null | boolean | number | string | SqlJson[] | { [key: string]: SqlJson };

export type SqlExpr =
  | { t: 'lit'; v: SqlJson }
  | { t: 'ref'; path: string[] }
  | { t: 'call'; name: string; args: SqlExpr[] }
  | { t: 'cast'; e: SqlExpr; to: string }
  | { t: 'bin'; op: string; l: SqlExpr; r: SqlExpr }
  | { t: 'not'; e: SqlExpr }
  | { t: 'in'; e: SqlExpr; list: SqlExpr[]; negate: boolean }
  | { t: 'isnull'; e: SqlExpr; negate: boolean }
  | { t: 'distinct'; l: SqlExpr; r: SqlExpr; negate: boolean }
  | { t: 'row'; items: SqlExpr[] }
  | { t: 'case'; whens: { c: SqlExpr; v: SqlExpr }[]; otherwise?: SqlExpr }
  | { t: 'exists'; q: SqlSubQuery }
  | { t: 'sub'; q: SqlSubQuery };

export type SqlSubQuery = {
  select: SqlExpr;
  source: SqlExpr;
  alias: string;
  columns: string[];
  /** `left join lateral (…) as alias on <cond>` — one row (or nulls) per outer row. */
  joins: { sub: SqlSubQuery; alias: string; on: SqlExpr }[];
  where?: SqlExpr;
  limit?: number;
};

export type SqlScope = Readonly<Record<string, SqlJson>>;

const OPERATORS = ['->>', '#>>', '::', '||', '->', '#>', '<>', '!=', '<=', '>='];

export function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i]!;
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '-' && sql[i + 1] === '-') {
      while (i < sql.length && sql[i] !== '\n') i += 1;
      continue;
    }
    if (ch === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      i = end < 0 ? sql.length : end + 2;
      continue;
    }
    if ((ch === 'E' || ch === 'e') && sql[i + 1] === "'") {
      const [value, next] = readEscapeString(sql, i + 2);
      tokens.push({ kind: 'str', value });
      i = next;
      continue;
    }
    if (ch === "'") {
      let value = '';
      i += 1;
      for (;;) {
        if (i >= sql.length) throw new Error('Unterminated string literal');
        if (sql[i] === "'") {
          if (sql[i + 1] === "'") {
            value += "'";
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        value += sql[i];
        i += 1;
      }
      tokens.push({ kind: 'str', value });
      continue;
    }
    if (ch === '$') {
      const tag = /^\$[A-Za-z_]*\$/.exec(sql.slice(i))?.[0];
      if (tag) {
        const end = sql.indexOf(tag, i + tag.length);
        if (end < 0) throw new Error('Unterminated dollar-quoted string');
        tokens.push({ kind: 'str', value: sql.slice(i + tag.length, end), dollar: true });
        i = end + tag.length;
        continue;
      }
    }
    if (/[0-9]/.test(ch)) {
      const match = /^[0-9]+(?:\.[0-9]+)?/.exec(sql.slice(i))![0];
      tokens.push({ kind: 'num', value: Number(match) });
      i += match.length;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const match = /^[A-Za-z_][A-Za-z0-9_]*/.exec(sql.slice(i))![0];
      tokens.push({ kind: 'word', value: match.toLowerCase() });
      i += match.length;
      continue;
    }
    if (ch === '"') {
      const end = sql.indexOf('"', i + 1);
      tokens.push({ kind: 'word', value: sql.slice(i + 1, end) });
      i = end + 1;
      continue;
    }
    const op = OPERATORS.find((candidate) => sql.startsWith(candidate, i));
    if (op) {
      tokens.push({ kind: 'op', value: op });
      i += op.length;
      continue;
    }
    tokens.push({ kind: 'op', value: ch });
    i += 1;
  }
  return tokens;
}

function readEscapeString(sql: string, start: number): [string, number] {
  let value = '';
  let i = start;
  for (;;) {
    if (i >= sql.length) throw new Error('Unterminated escape string literal');
    const ch = sql[i]!;
    if (ch === "'") {
      if (sql[i + 1] === "'") {
        value += "'";
        i += 2;
        continue;
      }
      return [value, i + 1];
    }
    if (ch === '\\') {
      const next = sql[i + 1] ?? '';
      const mapped: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
      value += mapped[next] ?? next;
      i += 2;
      continue;
    }
    value += ch;
    i += 1;
  }
}

/** Split on top-level semicolons. */
export function splitSqlStatements(tokens: readonly SqlToken[]): SqlToken[][] {
  const out: SqlToken[][] = [];
  let current: SqlToken[] = [];
  let depth = 0;
  for (const token of tokens) {
    if (token.kind === 'op' && token.value === '(') depth += 1;
    if (token.kind === 'op' && token.value === ')') depth -= 1;
    if (token.kind === 'op' && token.value === ';' && depth === 0) {
      if (current.length) out.push(current);
      current = [];
      continue;
    }
    current.push(token);
  }
  if (current.length) out.push(current);
  return out;
}

export function describeSqlToken(token: SqlToken): string {
  return token.kind === 'str' ? `string '${token.value.slice(0, 20)}'` : `"${String(token.value)}"`;
}

export class SqlParser {
  private index = 0;
  constructor(private readonly tokens: readonly SqlToken[]) {}

  get done(): boolean {
    return this.index >= this.tokens.length;
  }

  peek(offset = 0): SqlToken | undefined {
    return this.tokens[this.index + offset];
  }

  isWord(value: string, offset = 0): boolean {
    const token = this.peek(offset);
    return token?.kind === 'word' && token.value === value;
  }

  isOp(value: string, offset = 0): boolean {
    const token = this.peek(offset);
    return token?.kind === 'op' && token.value === value;
  }

  next(): SqlToken {
    const token = this.tokens[this.index];
    if (!token) throw new Error('Unexpected end of statement');
    this.index += 1;
    return token;
  }

  word(value?: string): string {
    const token = this.next();
    if (token.kind !== 'word' || (value !== undefined && token.value !== value)) {
      throw new Error(`Expected ${value ?? 'identifier'}, got ${describeSqlToken(token)}`);
    }
    return token.value;
  }

  op(value: string): void {
    const token = this.next();
    if (token.kind !== 'op' || token.value !== value) {
      throw new Error(`Expected "${value}", got ${describeSqlToken(token)}`);
    }
  }

  maybeWord(value: string): boolean {
    if (!this.isWord(value)) return false;
    this.index += 1;
    return true;
  }

  maybeOp(value: string): boolean {
    if (!this.isOp(value)) return false;
    this.index += 1;
    return true;
  }

  /** Comma-separated expressions up to (not including) the closing paren. */
  list(): SqlExpr[] {
    const items: SqlExpr[] = [];
    if (this.isOp(')')) return items;
    do items.push(this.expr());
    while (this.maybeOp(','));
    return items;
  }

  expr(): SqlExpr {
    return this.or();
  }

  private or(): SqlExpr {
    let left = this.and();
    while (this.maybeWord('or')) left = { t: 'bin', op: 'or', l: left, r: this.and() };
    return left;
  }

  private and(): SqlExpr {
    let left = this.not();
    while (this.maybeWord('and')) left = { t: 'bin', op: 'and', l: left, r: this.not() };
    return left;
  }

  private not(): SqlExpr {
    if (this.maybeWord('not')) return { t: 'not', e: this.not() };
    return this.comparison();
  }

  private comparison(): SqlExpr {
    const left = this.concat();
    for (const op of ['=', '<>', '!=']) {
      if (this.maybeOp(op))
        return { t: 'bin', op: op === '!=' ? '<>' : op, l: left, r: this.concat() };
    }
    const negate = this.isWord('not') && (this.isWord('in', 1) || this.isWord('like', 1));
    if (negate) this.next();
    if (this.maybeWord('in')) {
      this.op('(');
      const list = this.list();
      this.op(')');
      return { t: 'in', e: left, list, negate };
    }
    if (this.maybeWord('like')) {
      const like: SqlExpr = { t: 'bin', op: 'like', l: left, r: this.concat() };
      return negate ? { t: 'not', e: like } : like;
    }
    if (this.maybeWord('is')) {
      const isNot = this.maybeWord('not');
      if (this.maybeWord('distinct')) {
        this.word('from');
        return { t: 'distinct', l: left, r: this.concat(), negate: isNot };
      }
      this.word('null');
      return { t: 'isnull', e: left, negate: isNot };
    }
    return left;
  }

  private concat(): SqlExpr {
    let left = this.arrow();
    while (this.maybeOp('||')) left = { t: 'bin', op: '||', l: left, r: this.arrow() };
    return left;
  }

  private arrow(): SqlExpr {
    let left = this.postfix();
    for (;;) {
      const token = this.peek();
      if (token?.kind === 'op' && ['->', '->>', '#>', '#>>'].includes(token.value)) {
        this.next();
        left = { t: 'bin', op: token.value, l: left, r: this.postfix() };
        continue;
      }
      return left;
    }
  }

  private postfix(): SqlExpr {
    let value = this.primary();
    while (this.maybeOp('::')) value = { t: 'cast', e: value, to: this.word() };
    return value;
  }

  private primary(): SqlExpr {
    const token = this.next();
    if (token.kind === 'str') return { t: 'lit', v: token.value };
    if (token.kind === 'num') return { t: 'lit', v: token.value };
    if (token.kind === 'op' && token.value === '(') {
      if (this.isWord('select')) {
        const q = this.subquery();
        this.op(')');
        return { t: 'sub', q };
      }
      const inner = this.expr();
      if (this.maybeOp(',')) {
        // A row constructor: `(a, b, c) is distinct from (x, y, z)`.
        const items = [inner, ...this.list()];
        this.op(')');
        return { t: 'row', items };
      }
      this.op(')');
      return inner;
    }
    if (token.kind !== 'word') throw new Error(`Unexpected ${describeSqlToken(token)}`);
    switch (token.value) {
      case 'true':
        return { t: 'lit', v: true };
      case 'false':
        return { t: 'lit', v: false };
      case 'null':
        return { t: 'lit', v: null };
      case 'case':
        return this.caseExpr();
      case 'exists': {
        this.op('(');
        const q = this.subquery();
        this.op(')');
        return { t: 'exists', q };
      }
      default:
        break;
    }
    if (this.maybeOp('(')) {
      const args = this.list();
      // jsonb_agg(x order by y): the order is the array's own order here.
      if (this.maybeWord('order')) {
        this.word('by');
        this.expr();
      }
      this.op(')');
      return { t: 'call', name: token.value, args };
    }
    const path = [token.value];
    while (this.isOp('.') && this.peek(1)?.kind === 'word') {
      this.next();
      path.push(this.word());
    }
    return { t: 'ref', path };
  }

  private caseExpr(): SqlExpr {
    const whens: { c: SqlExpr; v: SqlExpr }[] = [];
    let otherwise: SqlExpr | undefined;
    while (this.maybeWord('when')) {
      const c = this.expr();
      this.word('then');
      whens.push({ c, v: this.expr() });
    }
    if (this.maybeWord('else')) otherwise = this.expr();
    this.word('end');
    return otherwise ? { t: 'case', whens, otherwise } : { t: 'case', whens };
  }

  /** `select <expr> from jsonb_array_elements(<expr>) [with ordinality] [as] a[(c, …)] [where …]` */
  subquery(): SqlSubQuery {
    this.word('select');
    const select = this.expr();
    this.word('from');
    const fn = this.word();
    if (fn !== 'jsonb_array_elements') throw new Error(`Unsupported subquery source ${fn}`);
    this.op('(');
    const source = this.expr();
    this.op(')');
    if (this.maybeWord('with')) this.word('ordinality');
    this.maybeWord('as');
    const alias = this.word();
    const columns: string[] = [];
    if (this.maybeOp('(')) {
      do columns.push(this.word());
      while (this.maybeOp(','));
      this.op(')');
    }
    const q: SqlSubQuery = { select, source, alias, columns, joins: [] };
    while (this.isWord('left') || this.isWord('join')) {
      this.maybeWord('left');
      this.word('join');
      this.maybeWord('lateral');
      this.op('(');
      const sub = this.subquery();
      this.op(')');
      this.maybeWord('as');
      const joinAlias = this.word();
      this.word('on');
      q.joins.push({ sub, alias: joinAlias, on: this.expr() });
    }
    if (this.maybeWord('where')) q.where = this.expr();
    if (this.maybeWord('limit')) {
      const token = this.next();
      if (token.kind !== 'num')
        throw new Error(`Expected a LIMIT count, got ${describeSqlToken(token)}`);
      q.limit = token.value;
    }
    return q;
  }
}
