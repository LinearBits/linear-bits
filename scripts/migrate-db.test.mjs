import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(scriptsDir);
const script = join(scriptsDir, 'migrate-db.sh');
const mutableSeeds = ['achievements', 'jobtrace_companies', 'content', 'content_enrichment'];
const seedFiles = {
  achievements: 'achievement_seed.sql',
  content: 'content_seed.sql',
  content_enrichment: 'enrichment_seed.sql',
  memory_rooms: 'memory_room_seed.sql',
};
const seedChecksums = Object.fromEntries(
  Object.entries(seedFiles).map(([name, file]) => [
    name,
    createHash('sha256')
      .update(readFileSync(join(repoRoot, 'backend', 'db', 'seeds', file)))
      .digest('hex'),
  ]),
);
const jobsSeed = 'insert into jobs.jobtrace_companies (slug) values (\'fixture\');\n';
seedChecksums.jobtrace_companies = createHash('sha256').update(jobsSeed).digest('hex');

function runMigration({
  ledgerOverrides = {},
  rowCountFailures = [],
  invariantFailures = [],
  env = {},
} = {}) {
  const sandbox = mkdtempSync(join(tmpdir(), 'migrate-db-seed-contract-'));
  const stubBin = join(sandbox, 'bin');
  const backendRoot = join(sandbox, 'linear-bits', 'backend');
  const jobsSeeds = join(sandbox, 'linear-job', 'backend', 'db', 'seeds');
  mkdirSync(jobsSeeds, { recursive: true });
  writeFileSync(join(jobsSeeds, 'jobtrace_seed.sql'), jobsSeed);
  const captureDir = join(sandbox, 'seed-sql');
  const applicationLog = join(sandbox, 'seed-applications.txt');
  const migrateLog = join(sandbox, 'go-migrate.txt');
  const interpreter = join(sandbox, 'interpret-seed.mjs');

  mkdirSync(stubBin, { recursive: true });
  mkdirSync(captureDir, { recursive: true });
  mkdirSync(join(backendRoot, 'db', 'migrations'), { recursive: true });
  mkdirSync(join(backendRoot, 'erp'), { recursive: true });
  mkdirSync(join(backendRoot, 'db', 'seeds'), { recursive: true });
  cpSync(join(repoRoot, 'backend', 'db', 'migrations'), join(backendRoot, 'db', 'migrations'), {
    recursive: true,
  });
  cpSync(join(repoRoot, 'backend', 'db', 'seeds'), join(backendRoot, 'db', 'seeds'), {
    recursive: true,
  });
  writeFileSync(applicationLog, '');
  writeFileSync(migrateLog, '');

  writeFileSync(
    interpreter,
    String.raw`import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const name = process.argv[2];
const checksum = process.argv[3];
const body = readFileSync(0, 'utf8');
const ledger = JSON.parse(process.env.SEED_LEDGER_JSON);
const rowCountFailures = new Set(JSON.parse(process.env.SEED_ROW_COUNT_FAILURES));
const invariantFailures = new Set(JSON.parse(process.env.SEED_INVARIANT_FAILURES));
const markers = {
  achievements: 'insert into learn.achievements',
  jobtrace_companies: 'insert into jobs.jobtrace_companies',
  content: 'insert into learn.courses',
  content_enrichment: 'insert into learn.pattern_cards',
  memory_rooms: 'insert into learn.memory_room_specs',
};
const conditions = {
  seed_unchanged: ledger[name] === checksum,
  seed_row_count_current: !rowCountFailures.has(name),
  seed_ledger_current: ledger[name] === checksum,
  seed_source_current: !invariantFailures.has(name),
};

writeFileSync(process.env.SEED_SQL_CAPTURE_DIR + '/' + name + '.sql', body);

const stack = [];
let active = true;
const events = new Set();
for (const line of body.split('\n')) {
  const conditionMatch = line.match(/^\\if\s+:([a-z_]+)\s*$/);
  if (conditionMatch) {
    const variable = conditionMatch[1];
    if (!(variable in conditions)) {
      throw new Error('Unsupported psql condition: ' + variable);
    }
    const condition = Boolean(conditions[variable]);
    stack.push({ parent: active, condition });
    active = active && condition;
    continue;
  }
  if (line.trim() === '\\else') {
    const frame = stack.at(-1);
    if (!frame) throw new Error('Unexpected psql else');
    active = frame.parent && !frame.condition;
    continue;
  }
  if (line.trim() === '\\endif') {
    const frame = stack.pop();
    if (!frame) throw new Error('Unexpected psql endif');
    active = frame.parent;
    continue;
  }
  if (!active) continue;
  if (line.includes(markers[name])) events.add('seed:' + name);
  if (line.includes("select :'name', :'checksum', 'applied'")) {
    events.add('ledger:' + name);
    conditions.seed_ledger_current = true;
  }
  if (/Seed (row-count|checksum|live-data|source-digest) invariant drift for/.test(line)) {
    process.stderr.write(line + '\n');
    process.exit(94);
  }
}
if (stack.length !== 0) throw new Error('Unclosed psql conditional');
if (events.size > 0) {
  appendFileSync(process.env.SEED_APPLICATION_LOG, [...events].join('\n') + '\n');
}
`,
  );

  const psqlStub = join(stubBin, 'psql');
  writeFileSync(
    psqlStub,
    `#!/usr/bin/env bash
set -euo pipefail
args="$*"
if [[ " $args " != *" -f - "* ]]; then
  exit 0
fi
body="$(cat)"
seed_name=""
seed_checksum=""
for value in "$@"; do
  case "$value" in
    name=*) seed_name="\${value#name=}" ;;
    checksum=*) seed_checksum="\${value#checksum=}" ;;
  esac
done
[[ -n "$seed_name" && -n "$seed_checksum" ]] || exit 0
printf '%s' "$body" | ${JSON.stringify(process.execPath)} ${JSON.stringify(interpreter)} "$seed_name" "$seed_checksum"
`,
  );
  chmodSync(psqlStub, 0o755);
  // The migrations run through backend/cmd/migrate: record how
  // it was invoked instead of building it.
  const goStub = join(stubBin, 'go');
  writeFileSync(
    goStub,
    `#!/usr/bin/env bash
printf '%s|%s|%s\\n' "$PWD" "$*" "$MIGRATIONS_DIR" >> ${JSON.stringify(migrateLog)}
`,
  );
  chmodSync(goStub, 0o755);

  const ledger = { ...seedChecksums, ...ledgerOverrides };
  const result = spawnSync('bash', [script], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${stubBin}:${process.env.PATH}`,
      DATABASE_URL: 'postgres://fixture.invalid/linear_pad',
      LINEAR_BACKEND_ROOT: backendRoot,
      SEED_CONTENT: '1',
      SEED_LEDGER_JSON: JSON.stringify(ledger),
      SEED_ROW_COUNT_FAILURES: JSON.stringify(rowCountFailures),
      SEED_INVARIANT_FAILURES: JSON.stringify(invariantFailures),
      SEED_APPLICATION_LOG: applicationLog,
      SEED_SQL_CAPTURE_DIR: captureDir,
      OWNER_DATABASE_URL: '',
      DATABASE_CONNECTION: '',
      DATABASE_PUBLIC_URL: '',
      DATABASE_URL_PRODUCTION: '',
      PGHOST: '',
      PGPORT: '',
      PGDATABASE: '',
      PGUSER: '',
      ...env,
    },
  });
  const eventText = readFileSync(applicationLog, 'utf8').trim();
  const events = eventText ? eventText.split('\n') : [];
  const migrateText = readFileSync(migrateLog, 'utf8').trim();
  return {
    result,
    events,
    migrateRuns: migrateText ? migrateText.split('\n') : [],
    seeded: readdirSync(captureDir),
    backendRoot,
    sql(name) {
      return readFileSync(join(captureDir, `${name}.sql`), 'utf8');
    },
    cleanup() {
      rmSync(sandbox, { recursive: true, force: true });
    },
  };
}

test('migrations run once through the Go engine on the canonical tree, before the seeds', () => {
  const run = runMigration();
  try {
    assert.equal(run.result.status, 0, `${run.result.stdout}\n${run.result.stderr}`);
    assert.deepEqual(run.migrateRuns, [
      `${run.backendRoot}|run ./cmd/migrate|${join(run.backendRoot, 'db', 'migrations')}`,
    ]);
    assert.ok(
      run.result.stdout.indexOf('Applying pending schema migrations') <
        run.result.stdout.indexOf('Synchronizing achievements'),
    );
  } finally {
    run.cleanup();
  }
  const source = readFileSync(script, 'utf8');
  assert.doesNotMatch(
    source,
    /(insert into|update|from) public\.schema_migrations/i,
    'the script must not read or write the migration ledger',
  );
});

test('unchanged seed checksums skip every canonical seed body', () => {
  const run = runMigration();
  try {
    assert.equal(run.result.status, 0, `${run.result.stdout}\n${run.result.stderr}`);
    assert.deepEqual(run.events, []);
    for (const name of Object.keys(seedChecksums)) {
      assert.match(run.sql(name), /\\if :seed_unchanged[\s\S]+\\else[\s\S]+insert into/i);
    }
  } finally {
    run.cleanup();
  }
});

test('MIGRATION_MODULES=shop migrates ERP + core schemas and skips learn/jobs seeds', () => {
  const run = runMigration({
    ledgerOverrides: {
      achievements: '0'.repeat(64),
      jobtrace_companies: '0'.repeat(64),
      content: '0'.repeat(64),
    },
    env: { MIGRATION_MODULES: 'shop' },
  });
  try {
    assert.equal(run.result.status, 0, `${run.result.stdout}\n${run.result.stderr}`);
    assert.equal(run.migrateRuns.length, 1);
    assert.deepEqual(run.events, []);
    assert.deepEqual(run.seeded, []);
  } finally {
    run.cleanup();
  }
});

test('a changed checksum executes its canonical seed and records the new checksum', () => {
  const run = runMigration({ ledgerOverrides: { content: '0'.repeat(64) } });
  try {
    assert.equal(run.result.status, 0, `${run.result.stdout}\n${run.result.stderr}`);
    assert.deepEqual(run.events.sort(), ['ledger:content', 'seed:content']);
  } finally {
    run.cleanup();
  }
});

test('mutable seed count edits are preserved while empty live data fails closed', () => {
  const preserveRun = runMigration({ rowCountFailures: mutableSeeds });
  try {
    assert.equal(
      preserveRun.result.status,
      0,
      `${preserveRun.result.stdout}\n${preserveRun.result.stderr}`,
    );
    assert.deepEqual(preserveRun.events, []);
    for (const name of mutableSeeds) {
      assert.doesNotMatch(preserveRun.sql(name), /seed_row_count_current/);
      assert.match(preserveRun.sql(name), /count\(\*\).* > 0/);
    }
  } finally {
    preserveRun.cleanup();
  }

  const emptyRun = runMigration({ invariantFailures: ['content'] });
  try {
    assert.notEqual(emptyRun.result.status, 0);
    assert.match(
      `${emptyRun.result.stdout}\n${emptyRun.result.stderr}`,
      /Seed live-data invariant drift for content/,
    );
    assert.deepEqual(emptyRun.events, []);
  } finally {
    emptyRun.cleanup();
  }
});

test('immutable Memory Room row-count and source-digest drift block release', () => {
  for (const scenario of [
    {
      options: { rowCountFailures: ['memory_rooms'] },
      error: /Seed row-count invariant drift for memory_rooms/,
    },
    {
      options: { invariantFailures: ['memory_rooms'] },
      error: /Seed source-digest invariant drift for memory_rooms/,
    },
  ]) {
    const run = runMigration(scenario.options);
    try {
      assert.notEqual(run.result.status, 0);
      assert.match(`${run.result.stdout}\n${run.result.stderr}`, scenario.error);
      assert.deepEqual(run.events, []);
      assert.match(
        run.sql('memory_rooms'),
        /count\(distinct source_digest\)=1 and min\(source_digest\)='[0-9a-f]{16}'/,
      );
    } finally {
      run.cleanup();
    }
  }
});

test('administrative statement timeout is disabled before every seed lock wait', () => {
  const run = runMigration();
  try {
    assert.equal(run.result.status, 0, `${run.result.stdout}\n${run.result.stderr}`);
    for (const name of ['achievements', 'memory_rooms']) {
      const sql = run.sql(name);
      const statementTimeout = sql.indexOf('set local statement_timeout = 0;');
      const lockTimeout = sql.indexOf("set local lock_timeout = '90s';");
      const advisoryLock = sql.indexOf('select pg_advisory_xact_lock');
      assert.ok(
        statementTimeout >= 0 && statementTimeout < lockTimeout && lockTimeout < advisoryLock,
      );
    }
  } finally {
    run.cleanup();
  }
});

test('migrations and seeds must reach the same database', () => {
  const refused = [
    [
      'an owner URL on another database',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@127.0.0.1:5438/db_a',
        OWNER_DATABASE_URL: 'postgres://owner:owner-secret@127.0.0.1:5438/db_b',
      },
      /OWNER_DATABASE_URL \(localhost:5438\/db_b\)[\s\S]*DATABASE_URL \(localhost:5438\/db_a\)/,
    ],
    [
      'an owner URL on another port',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@localhost:5432/linear',
        OWNER_DATABASE_URL: 'postgres://owner:owner-secret@localhost:5433/linear',
      },
      /OWNER_DATABASE_URL \(localhost:5433\/linear\)/,
    ],
    [
      'DATABASE_CONNECTION=prod',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@localhost:5432/linear',
        DATABASE_CONNECTION: 'prod',
        DATABASE_URL_PRODUCTION: 'postgres://app:prod-secret@prod.example.com:5432/railway',
      },
      /DATABASE_URL_PRODUCTION \(prod\.example\.com:5432\/railway\)/,
    ],
    [
      'DATABASE_CONNECTION=public',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@postgres.railway.internal:5432/railway',
        DATABASE_CONNECTION: ' Public ',
        DATABASE_PUBLIC_URL: 'postgres://app:runtime-secret@proxy.example.com:12345/railway',
      },
      /DATABASE_PUBLIC_URL \(proxy\.example\.com:12345\/railway\)/,
    ],
    [
      'a database named in the query string',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@localhost:5432/linear',
        OWNER_DATABASE_URL: 'postgres://owner:owner-secret@localhost:5432/linear?dbname=other',
      },
      /OWNER_DATABASE_URL \(localhost:5432\/other\)/,
    ],
  ];
  for (const [label, env, message] of refused) {
    const run = runMigration({ env });
    try {
      const output = `${run.result.stdout}\n${run.result.stderr}`;
      assert.equal(run.result.status, 1, `${label}: ${output}`);
      assert.match(output, /Refusing to run/, label);
      assert.match(output, message, label);
      assert.doesNotMatch(output, /secret/, `${label} must not echo credentials`);
      assert.deepEqual(run.migrateRuns, [], `${label} must not migrate`);
      assert.deepEqual(run.seeded, [], `${label} must not seed`);
    } finally {
      run.cleanup();
    }
  }

  const allowed = [
    [
      'an owner role on the same database',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@localhost:5438/linear?sslmode=disable',
        OWNER_DATABASE_URL: 'postgresql://owner:owner-secret@127.0.0.1:5438/linear',
      },
    ],
    [
      'DATABASE_CONNECTION=public pointing at DATABASE_URL',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@proxy.example.com:12345/railway',
        DATABASE_CONNECTION: 'public',
        DATABASE_PUBLIC_URL: 'postgres://app:runtime-secret@proxy.example.com:12345/railway',
      },
    ],
    [
      'an ignored DATABASE_CONNECTION target behind an owner URL',
      {
        DATABASE_URL: 'postgres://app:runtime-secret@localhost/linear',
        OWNER_DATABASE_URL: 'postgres://owner:owner-secret@localhost:5432/linear',
        DATABASE_CONNECTION: 'prod',
        DATABASE_URL_PRODUCTION: 'postgres://app:prod-secret@prod.example.com:5432/railway',
      },
    ],
  ];
  for (const [label, env] of allowed) {
    const run = runMigration({ env });
    try {
      assert.equal(run.result.status, 0, `${label}: ${run.result.stdout}\n${run.result.stderr}`);
      assert.equal(run.migrateRuns.length, 1, label);
    } finally {
      run.cleanup();
    }
  }
});

const resyncScript = join(scriptsDir, 'db/resync-migration-checksums.sh');

/** Runs the checksum resync against a psql stub that records whether anything connected. */
function runResync(databaseUrl, env = {}) {
  const sandbox = mkdtempSync(join(tmpdir(), 'resync-checksums-guard-'));
  const stubBin = join(sandbox, 'bin');
  const connectionLog = join(sandbox, 'psql.log');
  mkdirSync(stubBin, { recursive: true });
  writeFileSync(connectionLog, '');
  // `f` answers the checksum-column probe, so a run that gets past the guard stops at the next check.
  writeFileSync(
    join(stubBin, 'psql'),
    `#!/usr/bin/env bash\necho connected >> '${connectionLog}'\necho f\n`,
  );
  chmodSync(join(stubBin, 'psql'), 0o755);
  try {
    const result = spawnSync('bash', [resyncScript], {
      encoding: 'utf8',
      env: { PATH: `${stubBin}:${process.env.PATH}`, DATABASE_URL: databaseUrl, ...env },
    });
    return {
      output: `${result.stdout}\n${result.stderr}`,
      status: result.status,
      connected: readFileSync(connectionLog, 'utf8').length > 0,
    };
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}

test('checksum resync refuses every database that is not on this machine', () => {
  const refused = [
    ['a Railway proxy host', 'postgres://u:p@roundhouse.proxy.rlwy.net:12345/railway', {}],
    ['a Railway private host', 'postgresql://u:p@postgres.railway.internal:5432/railway', {}],
    ['a host override in the query', 'postgres://u@localhost/db?host=db.example.com', {}],
    ['an address override in the query', 'postgres://u@localhost/db?hostaddr=203.0.113.9', {}],
    ['a default host taken from PGHOST', 'postgres:///db', { PGHOST: 'db.example.com' }],
    ['a name that only starts with localhost', 'postgres://u@localhost.example.com/db', {}],
    ['a name that only starts with 127.', 'postgres://u@127.evil.example/db', {}],
    ['a list of hosts', 'postgres://u@db1.example.com,localhost/db', {}],
    ['a key/value connection string', 'host=localhost dbname=db', {}],
  ];
  for (const [label, url, env] of refused) {
    const run = runResync(url, env);
    assert.equal(run.status, 1, `${label}: ${run.output}`);
    assert.match(run.output, /Refusing to rewrite|must be a postgres:\/\/ URL/, label);
    assert.equal(run.connected, false, `${label} must not reach the database`);
    assert.doesNotMatch(run.output, /:p@|u:p/, `${label} must not echo credentials`);
  }
});

test('checksum resync still runs against a loopback or socket database', () => {
  const allowed = [
    'postgres://u:p@localhost:5432/linear',
    'postgres://u@127.0.0.1/db?sslmode=disable',
    'postgres://u@[::1]:5433/db',
    'postgres:///db?host=%2Fvar%2Frun%2Fpostgresql',
    'postgresql://u@localhost/db?host=localhost&hostaddr=127.0.0.1',
  ];
  for (const url of allowed) {
    const run = runResync(url);
    assert.equal(run.connected, true, `${url} should reach the database`);
    assert.match(run.output, /schema_migrations\.checksum is missing/, url);
  }
});
