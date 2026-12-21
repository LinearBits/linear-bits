import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const squash = (sql) => sql.replace(/\s+/g, ' ').trim();

const migrations = [
  '20261221024308_platform_billing_company_hardening.sql',
  '20261221050000_platform_security_and_rls_hardening.sql',
].map((name) => read(`backend/db/migrations/${name}`));

test('the row preflight checks every constraint the hardening migrations validate', () => {
  const added = migrations.flatMap((sql) => [
    ...sql.matchAll(/ADD CONSTRAINT (\w+)\s+CHECK \((.+)\) NOT VALID;/g),
  ]);
  const checked = [
    ...read('scripts/release/check-hardening-rows.sh').matchAll(
      /\('(\w+)', '[\w.]+', '\{[\w,]+\}',\s+\$\$(.+)\$\$\)/g,
    ),
  ];
  const rules = (matches) => matches.map(([, name, rule]) => [name, squash(rule)]).sort();
  assert.equal(added.length, 11);
  assert.match(read('scripts/release/check-hardening-rows.sh'), /checked != 11\b/);
  assert.deepEqual(rules(checked), rules(added));
});
