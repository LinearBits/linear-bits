import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'verify-pg18-snapshot.sh');

function executable(path, source) {
  writeFileSync(path, source);
  chmodSync(path, 0o755);
}

test('PostgreSQL 18 snapshot verification lists and scratch-restores the dump', () => {
  const root = mkdtempSync(join(tmpdir(), 'pg18-snapshot-test-'));
  const bin = join(root, 'bin');
  const log = join(root, 'calls.log');
  const snapshot = join(root, 'snapshot.dump');
  const serviceFile = join(root, 'pg_service.conf');
  const passwordFile = join(root, 'pgpass');
  const secretUrl = 'postgresql://release:dummy-secret@db.example.test:5432/production';
  mkdirSync(bin);
  writeFileSync(snapshot, 'PGDMPfixture');
  writeFileSync(
    serviceFile,
    '[linear_pad_backup]\nhost=db.example.test\nport=5432\nuser=release\ndbname=production\n',
    { mode: 0o600 },
  );
  writeFileSync(passwordFile, 'db.example.test:5432:*:release:dummy-secret\n', { mode: 0o600 });
  const versionBranch = `if [[ -n "\${BACKUP_DATABASE_URL:-}" ]]; then echo 'credential URI leaked to PostgreSQL child' >&2; exit 91; fi
if [[ -n "\${PGHOSTADDR+x}" || -n "\${PGSSLMODE+x}" ]]; then echo 'ambient PG override leaked to PostgreSQL child' >&2; exit 90; fi
if [[ "$1" == "--version" ]]; then echo "$0 (PostgreSQL) 18.2"; exit 0; fi\n`;
  executable(
    join(bin, 'pg_restore'),
    `#!/usr/bin/env bash\n${versionBranch}if [[ "$1" == "--list" ]]; then printf '%s\\n' '; archive' '1; 0 0 TABLE public example postgres'; exit 0; fi\nprintf 'pg_restore %s\\n' "$*" >> ${JSON.stringify(log)}\n`,
  );
  executable(
    join(bin, 'createdb'),
    `#!/usr/bin/env bash\n${versionBranch}printf 'createdb %s\\n' "$*" >> ${JSON.stringify(log)}\n`,
  );
  executable(
    join(bin, 'dropdb'),
    `#!/usr/bin/env bash\n${versionBranch}printf 'dropdb %s\\n' "$*" >> ${JSON.stringify(log)}\n`,
  );
  executable(
    join(bin, 'psql'),
    `#!/usr/bin/env bash\n${versionBranch}printf 'psql %s\\n' "$*" >> ${JSON.stringify(log)}\necho 3\n`,
  );

  try {
    const runSnapshot = (restoreJobs = '') => spawnSync(
      'bash',
      [script, snapshot],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          BACKUP_DATABASE_URL: secretUrl,
          PGSERVICE: 'linear_pad_backup',
          PGSERVICEFILE: serviceFile,
          PGPASSFILE: passwordFile,
          PGHOSTADDR: '203.0.113.44',
          PGSSLMODE: 'disable',
          PRE_DEPLOY_RESTORE_JOBS: restoreJobs,
        },
      },
    );
    const result = runSnapshot();
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.deepEqual(JSON.parse(result.stdout), {
      objectCount: 1,
      tableCount: 3,
      postgresMajor: 18,
      scratchRestoreVerified: true,
    });
    const calls = readFileSync(log, 'utf8');
    assert.match(calls, /createdb/);
    assert.match(calls, /pg_restore --exit-on-error/);
    assert.match(calls, /--jobs=2 /);
    assert.match(calls, /psql/);
    assert.match(calls, /dropdb --if-exists --force/);
    assert.match(calls, /service=linear_pad_backup/);
    assert.doesNotMatch(`${result.stdout}${result.stderr}${calls}`, /dummy-secret|postgresql:\/\//);
    const serial = runSnapshot('1');
    assert.equal(serial.status, 0, serial.stderr);
    assert.match(readFileSync(log, 'utf8'), /--jobs=1 /);
    writeFileSync(snapshot, 'toc.dat (tar format fixture)');
    writeFileSync(log, '');
    const tar = runSnapshot();
    assert.equal(tar.status, 0, tar.stderr);
    assert.match(readFileSync(log, 'utf8'), /--jobs=1 /);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('invalid restore parallelism fails before creating a scratch database', () => {
  for (const value of ['0', '5', '-1', '2.5']) {
    const result = spawnSync('bash', [script, script], {
      encoding: 'utf8',
      env: { ...process.env, PRE_DEPLOY_RESTORE_JOBS: value },
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /PRE_DEPLOY_RESTORE_JOBS/);
  }
});

test('scratch database cleanup failure is reported and fails verification', () => {
  const root = mkdtempSync(join(tmpdir(), 'pg18-snapshot-cleanup-test-'));
  const bin = join(root, 'bin');
  const snapshot = join(root, 'snapshot.dump');
  const serviceFile = join(root, 'pg_service.conf');
  const passwordFile = join(root, 'pgpass');
  mkdirSync(bin);
  writeFileSync(snapshot, 'custom-format-fixture');
  writeFileSync(serviceFile, '[linear_pad_backup]\nhost=db.example.test\n', { mode: 0o600 });
  writeFileSync(passwordFile, 'db.example.test:5432:*:release:dummy-secret\n', { mode: 0o600 });
  const stub = `#!/usr/bin/env bash
if [[ "$1" == "--version" ]]; then echo "$0 (PostgreSQL) 18.2"; exit 0; fi
case "$(basename "$0")" in
  pg_restore)
    if [[ "$1" == "--list" ]]; then printf '%s\\n' '; archive' '1; 0 0 TABLE public example postgres'; fi
    ;;
  psql) echo 3 ;;
  dropdb) exit 42 ;;
esac
exit 0
`;
  for (const tool of ['pg_restore', 'createdb', 'dropdb', 'psql']) {
    executable(join(bin, tool), stub);
  }

  try {
    const result = spawnSync('bash', [script, snapshot], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        PGSERVICE: 'linear_pad_backup',
        PGSERVICEFILE: serviceFile,
        PGPASSFILE: passwordFile,
      },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /failed to remove scratch database linear_pad_restore_/);
    assert.doesNotMatch(result.stdout, /scratchRestoreVerified/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a restore with no tables of its own fails: the database catalogs do not count', () => {
  const root = mkdtempSync(join(tmpdir(), 'pg18-snapshot-empty-test-'));
  const bin = join(root, 'bin');
  const log = join(root, 'calls.log');
  const snapshot = join(root, 'snapshot.dump');
  const serviceFile = join(root, 'pg_service.conf');
  const passwordFile = join(root, 'pgpass');
  mkdirSync(bin);
  writeFileSync(snapshot, 'custom-format-fixture');
  writeFileSync(serviceFile, '[linear_pad_backup]\nhost=db.example.test\n', { mode: 0o600 });
  writeFileSync(passwordFile, 'db.example.test:5432:*:release:dummy-secret\n', { mode: 0o600 });
  // psql answers as PostgreSQL 18 does for a freshly created, empty database:
  // 68 relkind 'r' rows in pg_class, all of them system catalogs.
  const stub = `#!/usr/bin/env bash
if [[ "$1" == "--version" ]]; then echo "$0 (PostgreSQL) 18.2"; exit 0; fi
printf '%s %s\\n' "$(basename "$0")" "$*" >> ${JSON.stringify(log)}
case "$(basename "$0")" in
  pg_restore)
    if [[ "$1" == "--list" ]]; then printf '%s\\n' '; archive' '1; 0 0 SCHEMA - public postgres'; fi
    ;;
  psql)
    if [[ "$*" == *"nspname not in ('pg_catalog', 'information_schema')"* ]]; then echo 0; else echo 68; fi
    ;;
esac
exit 0
`;
  for (const tool of ['pg_restore', 'createdb', 'dropdb', 'psql']) {
    executable(join(bin, tool), stub);
  }

  try {
    const result = spawnSync('bash', [script, snapshot], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        PGSERVICE: 'linear_pad_backup',
        PGSERVICEFILE: serviceFile,
        PGPASSFILE: passwordFile,
      },
    });
    assert.notEqual(result.status, 0, result.stdout);
    assert.match(result.stderr, /scratch restore contains no tables/);
    assert.doesNotMatch(result.stdout, /scratchRestoreVerified/);
    assert.match(readFileSync(log, 'utf8'), /dropdb --if-exists --force/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('INT and TERM exit with signal-specific status after scratch cleanup', () => {
  for (const [signal, expectedStatus] of [['INT', 130], ['TERM', 143]]) {
    const root = mkdtempSync(join(tmpdir(), `pg18-snapshot-${signal.toLowerCase()}-test-`));
    const bin = join(root, 'bin');
    const snapshot = join(root, 'snapshot.dump');
    const serviceFile = join(root, 'pg_service.conf');
    const passwordFile = join(root, 'pgpass');
    const cleanupLog = join(root, 'cleanup.log');
    mkdirSync(bin);
    writeFileSync(snapshot, 'custom-format-fixture');
    writeFileSync(serviceFile, '[linear_pad_backup]\nhost=db.example.test\n', { mode: 0o600 });
    writeFileSync(passwordFile, 'db.example.test:5432:*:release:dummy-secret\n', { mode: 0o600 });
    const versionBranch = 'if [[ "$1" == "--version" ]]; then echo "$0 (PostgreSQL) 18.2"; exit 0; fi';
    executable(
      join(bin, 'pg_restore'),
      `#!/usr/bin/env bash
${versionBranch}
if [[ "$1" == "--list" ]]; then printf '%s\\n' '; archive' '1; 0 0 TABLE public example postgres'; exit 0; fi
kill -${signal} "$PPID"
exit 0
`,
    );
    executable(join(bin, 'createdb'), `#!/usr/bin/env bash\n${versionBranch}\nexit 0\n`);
    executable(
      join(bin, 'dropdb'),
      `#!/usr/bin/env bash
${versionBranch}
printf 'dropdb\\n' >> ${JSON.stringify(cleanupLog)}
exit 0
`,
    );
    executable(join(bin, 'psql'), `#!/usr/bin/env bash\n${versionBranch}\necho 3\n`);

    try {
      const result = spawnSync('bash', [script, snapshot], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: `${bin}:${process.env.PATH}`,
          PGSERVICE: 'linear_pad_backup',
          PGSERVICEFILE: serviceFile,
          PGPASSFILE: passwordFile,
        },
      });
      assert.equal(result.status, expectedStatus, `${signal}: ${result.stderr}`);
      assert.equal(readFileSync(cleanupLog, 'utf8').trim(), 'dropdb');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});


test('private Railway gate verifies the application owner and keeps tunnel credentials out of output', () => {
  const root = mkdtempSync(join(tmpdir(), 'pg18-railway-private-test-'));
  const bin = join(root, 'bin');
  const scripts = join(root, 'scripts');
  const log = join(root, 'test-events');
  mkdirSync(bin);
  mkdirSync(scripts);

  try {
    for (const name of ['pre-deploy-database-gate.sh', 'railway-private-db-snapshot.py']) {
      symlinkSync(join(dirname(script), name), join(scripts, name));
    }
    executable(join(scripts, 'verify-pg18-snapshot.sh'), String.raw`#!/usr/bin/env bash
set -eu
if [[ "$1" == --check-jobs ]]; then exec bash "$TEST_VERIFIER" "$1"; fi
if [[ "$1" == --check-client ]]; then
  if [[ "$TEST_CASE" == wrong-client ]]; then exec bash "$TEST_VERIFIER" "$1"; fi
  exit 0
fi
test "$(cat "$1")" = 'PGDMP compressed fixture'
printf 'scratch verified\n' >> "$TEST_EVENTS"
printf '{"scratchRestoreVerified":true}\n'
`);
    executable(join(bin, 'pg_restore'), "#!/usr/bin/env bash\necho 'pg_restore (PostgreSQL) 17.1'\n");
    executable(join(bin, 'railway'), String.raw`#!/usr/bin/env node
const { appendFileSync } = require('node:fs');
const args = process.argv.slice(2);
if (args[args.indexOf('--project') + 1] !== 'test-project'
    || args[args.indexOf('--environment') + 1] !== 'production') process.exit(91);
const log = (text) => appendFileSync(process.env.TEST_EVENTS, text + '\n');
if (args[0] === 'variables') {
  const service = args[args.indexOf('--service') + 1];
  const ownerDb = process.env.TEST_CASE === 'wrong-owner-database' ? 'template' : 'application';
  const config = service === 'scoped-db'
    ? { DATABASE_URL: 'postgres://template:fixture-template-secret@db.railway.internal:5544/template' }
    : {
      DATABASE_URL: 'postgres://web:fixture-web-secret@db.railway.internal:5544/application',
      OWNER_DATABASE_URL: 'postgres://owner:fixture-owner-secret@db.railway.internal:5544/' + ownerDb,
    };
  console.log(JSON.stringify(config));
} else if (args[0] === 'connect') {
  if (args.at(-1) !== 'scoped-db' || !args.includes('--ssh') || !args.includes('--tunnel-only')) process.exit(92);
  const host = process.env.TEST_CASE === 'non-loopback' ? '127.0.0.2' : '127.0.0.1';
  log('opened');
  const close = () => { log('closed'); process.exit(0); };
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
  console.error('  Password: fixture-template-secret');
  console.error('  URL: postgres://template:fixture-template-secret@' + host + ':58321/template');
  setInterval(() => {}, 1000);
} else if (args[0] === 'ssh') {
  const { spawnSync } = require('node:child_process');
  const input = require('node:fs').readFileSync(0, 'utf8');
  if (args.slice(-5).join(' ') !== '--service scoped-db -- sh -s'
      || /secret|postgres:/.test(input + args.join(' '))) process.exit(96);
  log('ssh');
  const result = spawnSync('sh', ['-s'], {
    input, stdio: ['pipe', 'inherit', 'inherit'],
    env: {
      PATH: process.env.PATH, TEST_EVENTS: process.env.TEST_EVENTS, TEST_CASE: process.env.TEST_CASE,
      POSTGRES_USER: process.env.TEST_CASE === 'wrong-role' ? 'template' : 'owner',
      POSTGRES_PASSWORD: 'fixture-server-secret', PGDATABASE: 'template', PGHOST: 'private.example',
    },
  });
  process.exit(result.status ?? 1);
} else {
  process.exit(93);
}
`);
    executable(join(bin, 'psql'), String.raw`#!/usr/bin/env node
const { readFileSync, appendFileSync } = require('node:fs');
const env = process.env;
if (env.POSTGRES_USER) {
  if (env.PGHOST !== '127.0.0.1' || env.PGPORT !== '5544' || env.PGUSER !== 'owner'
      || env.PGDATABASE !== 'application' || env.PGPASSWORD !== 'fixture-server-secret') process.exit(97);
  console.log(env.TEST_CASE === 'wrong-oid' ? '123' : '456');
  process.exit(0);
}
if (env.PGUSER || env.PGPASSWORD || env.BACKUP_DATABASE_URL || env.DATABASE_URL) process.exit(94);
const service = readFileSync(env.PGSERVICEFILE, 'utf8');
const pgpass = readFileSync(env.PGPASSFILE, 'utf8');
if (!service.includes('host=127.0.0.1\nport=58321\nuser=owner\ndbname=application\n')
    || pgpass !== '127.0.0.1:58321:*:owner:fixture-owner-secret\n') process.exit(95);
appendFileSync(env.TEST_EVENTS, 'identity checked\n');
console.log(JSON.stringify(['application', 'owner', env.TEST_CASE !== 'no-owner', true, '456']));
`);
    executable(join(bin, 'pg_dump'), String.raw`#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === '--version') {
  console.log('pg_dump (PostgreSQL) ' + (process.env.POSTGRES_USER && process.env.TEST_CASE === 'old-server' ? '17.1' : '18.2'));
} else {
  if (!process.env.POSTGRES_USER || !args.includes('--compress=6')
      || !args.includes('--format=custom') || args.includes('--file')) process.exit(98);
  require('node:fs').appendFileSync(process.env.TEST_EVENTS, 'remote dump\n');
  process.stdout.write(process.env.TEST_CASE === 'bad-header' ? 'invalid' : 'PGDMP compressed fixture');
  if (process.env.TEST_CASE === 'interrupted') {
    console.error('fixture-server-secret');
    process.exitCode = 1;
  }
}
`);

    const command = String.raw`
set -euo pipefail
ROOT="$1"
source "$ROOT/scripts/pre-deploy-database-gate.sh"
PROJECT=test-project DEPLOY_ENV=production DATABASE_SERVICE=scoped-db APP_SERVICE=scoped-app
verify_database_tree() { :; }
database_changes_pending() { return 0; }
release_migration_ceilings() {
  [[ "$TEST_CASE" != "incomplete-migrations" ]] || return 1
  printf '%s\n' base/001_initial.sql
}
run_pre_deploy_database_gate
test "$DATABASE_GATE_OUTCOME" = snapshot
`;
    for (const [scenario, error, events] of [
      ['success', null, ['opened', 'identity checked', 'ssh', 'remote dump', 'scratch verified', 'closed']],
      ...['wrong-role', 'wrong-oid', 'old-server'].map((scenario) =>
        [scenario, /server-side PostgreSQL 18 dump failed/, ['opened', 'identity checked', 'ssh', 'closed']]),
      ...['interrupted', 'bad-header'].map((scenario) =>
        [scenario, /server-side PostgreSQL 18 dump failed/, ['opened', 'identity checked', 'ssh', 'remote dump', 'closed']]),
      ['wrong-client', /pg_restore must be PostgreSQL 18/, ['opened', 'identity checked', 'closed']],
      ['non-loopback', /outside the scoped Postgres service/, ['opened', 'closed']],
      ['wrong-owner-database', /same scoped private database/, []],
      ['incomplete-migrations', /cannot resolve migration approval/, []],
      ['no-owner', /app's database owner with scratch restore permission/, ['opened', 'identity checked', 'closed']],
    ]) {
      writeFileSync(log, '');
      const dest = join(root, scenario);
      const result = spawnSync('bash', ['-c', command, 'fixture', root], {
        encoding: 'utf8',
        timeout: 20000,
        env: {
          ...process.env, PATH: `${bin}:${process.env.PATH}`, TEST_CASE: scenario, TEST_VERIFIER: script, TEST_EVENTS: log,
          BACKUP_DATABASE_RAILWAY_SSH: '1', PRE_DEPLOY_SNAPSHOT_DIR: dest,
          PGUSER: 'ambient_user', DATABASE_URL: 'fixture-ambient-secret',
        },
      });
      assert.ifError(result.error);
      assert.doesNotMatch(result.stdout + result.stderr, /fixture-[a-z]+-secret/);
      assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n').filter(Boolean), events);
      if (error) {
        assert.equal(result.status, 1);
        assert.match(result.stderr, error);
        assert.deepEqual(existsSync(dest) ? readdirSync(dest) : [], []);
      } else {
        assert.equal(result.status, 0, result.stderr);
        assert.match(result.stdout, /scratchRestoreVerified/);
        assert.equal(readdirSync(dest).length, 1);
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
