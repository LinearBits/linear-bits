import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(scriptsDir);
const script = join(scriptsDir, 'check-migrations.sh');
const backendRoot =
  process.env.LINEAR_BACKEND_ROOT ??
  join(repoRoot, 'backend');
const migrateGo = join(backendRoot, 'shared', 'migrate', 'tree.go');

function shellNumbers(name) {
  const source = readFileSync(script, 'utf8');
  const declaration = new RegExp(`^${name}="([^"]*)"$`, 'm').exec(source);
  assert.ok(declaration, `${name} is not declared in check-migrations.sh`);
  return declaration[1].split(' ').filter(Boolean);
}

function goRetiredVersions() {
  const source = readFileSync(migrateGo, 'utf8');
  const block = /var retiredMigrationVersions = map\[string\]struct\{\}\{([\s\S]*?)\}/.exec(
    source,
  );
  assert.ok(block, `retiredMigrationVersions is not declared in ${migrateGo}`);
  return [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

function runGuard(migrations, { full = false, omitSeed = null } = {}) {
  const sandbox = mkdtempSync(join(tmpdir(), 'check-migrations-'));
  const padRoot = join(sandbox, 'pad');
  const backendDir = join(sandbox, 'backend');
  mkdirSync(join(padRoot, 'scripts'), { recursive: true });
  mkdirSync(join(backendDir, 'db', 'migrations'), { recursive: true });
  mkdirSync(join(backendDir, 'db', 'seeds'), { recursive: true });
  cpSync(script, join(padRoot, 'scripts', 'check-migrations.sh'));
  if (Array.isArray(migrations)) {
    for (const name of migrations) {
      writeFileSync(join(backendDir, 'db', 'migrations', name), 'select 1;\n');
    }
  } else {
    cpSync(migrations, join(backendDir, 'db', 'migrations'), { recursive: true });
  }
  if (full) {
    for (const seed of [
      'achievement_seed.sql',
      'content_seed.sql',
      'enrichment_seed.sql',
      'jobtrace_seed.sql',
      'memory_room_seed.sql',
    ]) {
      if (seed === omitSeed) continue;
      writeFileSync(join(backendDir, 'db', 'seeds', seed), 'select 1;\n');
    }
  }

  const args = [join(padRoot, 'scripts', 'check-migrations.sh')];
  if (!full) args.push('--migrations-only');
  try {
    return spawnSync('bash', args, {
      encoding: 'utf8',
      env: { ...process.env, LINEAR_BACKEND_ROOT: backendDir },
    });
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}

const baseline = [
  '001_platform_extensions_and_schemas.sql',
  '002_erp_enterprise_schema.sql',
  '003_identity_and_access.sql',
];

test('the committed migration tree satisfies the numbering rule', () => {
  const result = runGuard(join(repoRoot, 'backend', 'db', 'migrations'));
  assert.equal(result.status, 0, result.stderr);
});

test('full mode verifies required seeds and fails when one is missing', () => {
  const ok = runGuard(baseline, { full: true });
  assert.equal(ok.status, 0, ok.stderr);

  const missing = runGuard(baseline, { full: true, omitSeed: 'content_seed.sql' });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /Missing or empty embedded backend seed file\(s\).*content_seed\.sql/);
});

test('a new number above the highest one is accepted', () => {
  const result = runGuard([...baseline, '004_new_change.sql']);
  assert.equal(result.status, 0, result.stderr);
});

test('a duplicate numeric prefix is rejected with the next legal number', () => {
  const result = runGuard([...baseline, '003_second_change.sql']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Migration number 003 has 2 file\(s\); the rule allows exactly 1\./);
  assert.match(result.stderr, /Fix: name it 004_<lower_snake_case>\.sql\./);
});

test('names that are not NNN_lower_snake_case.sql are rejected', () => {
  for (const name of ['004-Next-Change.sql', '0004_next_change.sql', '4_next_change.sql']) {
    const result = runGuard([...baseline, name]);
    assert.equal(result.status, 1, `${name} was accepted`);
    assert.match(result.stderr, /Migration filename is not NNN_lower_snake_case\.sql/);
  }
});

test('timestamped YYYYMMDDHHMMSS_lower_snake_case.sql migrations are accepted without collisions', () => {
  const result = runGuard([
    ...baseline,
    '20261121120000_first_feature.sql',
    '20261121120001_second_feature.sql',
  ]);
  assert.equal(result.status, 0, result.stderr);

  const dup = runGuard([
    ...baseline,
    '20261121120000_first_feature.sql',
    '20261121120000_conflicting_feature.sql',
  ]);
  assert.equal(dup.status, 1);
  assert.match(dup.stderr, /Migration timestamp 20261121120000 has 2 file\(s\)/);
});

test('every retired Go migration stem has its number accounted for here', () => {
  const reserved = [
    ...shellNumbers('MIGRATION_RETIRED_NUMBERS'),
    ...shellNumbers('MIGRATION_RETIRED_DUPLICATE_NUMBERS'),
  ];
  const retired = goRetiredVersions();

  assert.deepEqual(
    retired.map((version) => version.slice(0, 3)).sort(),
    [...reserved].sort(),
    'the shell number lists and retiredMigrationVersions must name the same migrations',
  );
});

test('a retired stem shares its number with a live migration only when declared', () => {
  const live = new Map();
  for (const mod of readdirSync(join(repoRoot, 'backend', 'db', 'migrations'), { withFileTypes: true })) {
    if (!mod.isDirectory()) continue;
    for (const name of readdirSync(join(repoRoot, 'backend', 'db', 'migrations', mod.name))) {
      if (name.endsWith('.sql')) {
        live.set(`${mod.name}/${name.slice(0, 3)}`, `${mod.name}/${name}`);
      }
    }
  }
  const duplicates = new Set(shellNumbers('MIGRATION_RETIRED_DUPLICATE_NUMBERS'));

  for (const version of goRetiredVersions()) {
    const number = version.slice(0, 3);
    if (duplicates.has(number)) {
      assert.ok(
        live.get(number),
        `${number} is declared a retired duplicate but no live migration holds it`,
      );
      continue;
    }
    assert.equal(live.get(number), undefined);
  }
});

test('numbers that were never authored carry no retired ledger stem', () => {
  const retiredNumbers = new Set(goRetiredVersions().map((version) => version.slice(0, 3)));
  for (const number of shellNumbers('MIGRATION_UNAUTHORED_NUMBERS')) {
    assert.equal(retiredNumbers.has(number), false);
  }
});

test('the reserved list is derived from the retired and unauthored lists', () => {
  const source = readFileSync(script, 'utf8');
  assert.match(
    source,
    /^MIGRATION_RESERVED_NUMBERS=" \$MIGRATION_RETIRED_NUMBERS \$MIGRATION_UNAUTHORED_NUMBERS "$/m,
  );
});

test('a migration after the RLS role boundary may not use app.bypass_rls', () => {
  const tree = mkdtempSync(join(tmpdir(), 'check-migrations-bypass-'));
  try {
    for (const name of baseline) writeFileSync(join(tree, name), 'select 1;\n');
    const policy =
      "CREATE POLICY tenant_isolation ON t USING (current_setting('app.bypass_rls', true) = 'true');\n";
    writeFileSync(join(tree, '20261214094616_rls_bypass_role_boundary.sql'), policy);
    const boundaryOnly = runGuard(tree);
    assert.equal(boundaryOnly.status, 0, boundaryOnly.stderr);

    writeFileSync(join(tree, '20261215000000_erp_new_table.sql'), policy);
    const later = runGuard(tree);
    assert.equal(later.status, 1);
    assert.match(later.stderr, /20261215000000_erp_new_table\.sql uses app\.bypass_rls/);
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
});

test('a later migration that destroys data must say why', () => {
  const tree = mkdtempSync(join(tmpdir(), 'check-migrations-destructive-'));
  try {
    for (const name of baseline) writeFileSync(join(tree, name), 'select 1;\n');
    writeFileSync(join(tree, '20261214114923_grandfathered.sql'), 'DROP TABLE billing.old_table;\n');
    const grandfathered = runGuard(tree);
    assert.equal(grandfathered.status, 0, grandfathered.stderr);

    const routine = '-- DROP TABLE in a comment is fine\nDROP INDEX IF EXISTS a_idx;\nDROP TRIGGER t ON x;\nALTER TABLE x DROP CONSTRAINT c;\n';
    writeFileSync(join(tree, '20261215000000_routine.sql'), routine);
    assert.equal(runGuard(tree).status, 0);

    for (const statement of [
      'ALTER TABLE x DROP COLUMN legacy;',
      'drop table if exists x;',
      'ALTER TABLE x RENAME COLUMN a TO b;',
      'ALTER TABLE x RENAME TO y;',
      'TRUNCATE x;',
      'ALTER TABLE x ALTER COLUMN amount TYPE bigint;',
      'DROP SCHEMA legacy CASCADE;',
    ]) {
      writeFileSync(join(tree, '20261215000001_contract.sql'), `${statement}\n`);
      const unmarked = runGuard(tree);
      assert.equal(unmarked.status, 1, statement);
      assert.match(unmarked.stderr, /20261215000001_contract\.sql drops, renames, truncates or retypes/, statement);

      writeFileSync(
        join(tree, '20261215000001_contract.sql'),
        `-- allow-destructive: release 41 stopped reading it\n${statement}\n`,
      );
      const marked = runGuard(tree);
      assert.equal(marked.status, 0, `${statement}: ${marked.stderr}`);
    }
  } finally {
    rmSync(tree, { recursive: true, force: true });
  }
});

test('timestamped migrations after the grandfather cutoff must carry a valid UTC calendar timestamp', () => {
  const grandfathered = runGuard([...baseline, '20261223950200_grandfathered_hour.sql']);
  assert.equal(grandfathered.status, 0, grandfathered.stderr);

  const validLater = runGuard([...baseline, '20261224235959_valid_utc.sql']);
  assert.equal(validLater.status, 0, validLater.stderr);

  for (const bad of [
    '20261224950100_invalid_hour.sql',
    '20261301000000_invalid_month.sql',
    '20261224126000_invalid_minute.sql',
  ]) {
    const res = runGuard([...baseline, bad]);
    assert.equal(res.status, 1, `${bad} was accepted`);
    assert.match(res.stderr, /invalid UTC timestamp prefix/, bad);
  }
});
