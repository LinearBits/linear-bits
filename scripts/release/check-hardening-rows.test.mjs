import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const squash = (sql) => sql.replace(/\s+/g, ' ').trim();

const schemaFiles = [
  'billing/001_billing_schema.sql',
  'platform/001_platform_schema.sql',
  'collab/001_collab_schema.sql',
].map((name) => read(`backend/db/migrations/${name}`));
const erpSchema = new URL('../linear-erp/backend/db/migrations/erp/001_erp_schema.sql', root);
if (existsSync(erpSchema)) schemaFiles.push(readFileSync(erpSchema, 'utf8'));

function stripOuterParens(expr) {
  let s = expr.trim();
  while (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wrapsWhole = true;
    for (let i = 0; i < s.length - 1; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth === 0) {
        wrapsWhole = false;
        break;
      }
    }
    if (!wrapsWhole) break;
    s = s.slice(1, -1).trim();
  }
  return s;
}

function splitTopLevelOr(expr) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < expr.length; i++) {
    if (expr[i] === '(') depth++;
    else if (expr[i] === ')') depth--;
    else if (depth === 0 && expr.slice(i, i + 4) === ' OR ') {
      parts.push(expr.slice(start, i));
      i += 3;
      start = i + 1;
    }
  }
  parts.push(expr.slice(start));
  return parts;
}

function normalizeConstraintExpr(expr) {
  const s = stripOuterParens(
    squash(expr)
      .replaceAll('::text', '')
      .replace(/= ANY \(ARRAY\[([^\]]+)\]\)/g, 'IN ($1)'),
  );
  return splitTopLevelOr(s).map(stripOuterParens).join(' OR ');
}

test('the row preflight checks every constraint the hardening migrations validate', () => {
  const checked = [
    ...read('scripts/release/check-hardening-rows.sh').matchAll(
      /\('(\w+)', '[\w.]+', '\{[\w,]+\}',\s+\$\$(.+)\$\$\)/g,
    ),
  ];
  assert.equal(checked.length, 11);
  assert.match(read('scripts/release/check-hardening-rows.sh'), /checked != 11\b/);

  const baselineSql = schemaFiles.join('\n');
  for (const [, name, rule] of checked) {
    const match = baselineSql.match(new RegExp(`CONSTRAINT ${name} CHECK \\((.+)\\)(?:,)?$` , 'm'));
    assert.ok(match, `missing ${name} in modular schema baselines`);
    const baselineNormalized = normalizeConstraintExpr(match[1]);
    const ruleNormalized = normalizeConstraintExpr(rule);
    assert.equal(
      baselineNormalized,
      ruleNormalized,
      `${name} predicate drift: ${baselineNormalized} vs ${ruleNormalized}`,
    );
  }
});
