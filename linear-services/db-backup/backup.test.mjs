import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'backup.sh');
const secretUrl = 'postgresql://backup:dummy-secret@postgres.railway.internal:5432/railway';

function executable(path, source) {
  writeFileSync(path, source);
  chmodSync(path, 0o755);
}

/** A PATH of fakes that log their argv and emulate the few outputs the script reads. */
function fakeBin(root, { headSize = '4096', lsOutput = '', failReport = false, failDump = false, failLegacyDump = false, failLs = false, failPublish = false } = {}) {
  const bin = join(root, 'bin');
  const log = join(root, 'calls.log');
  mkdirSync(bin);
  const guard = `if printf '%s' "$*" | grep -q 'dummy-secret'; then echo 'database URL leaked into an argument list' >&2; exit 90; fi\n`;
  executable(
    join(bin, 'pg_dump'),
    `#!/usr/bin/env bash\n${guard}[[ "$PGPASSWORD" == dummy-secret ]] || exit 91\ndb_uri="$PGUSER@$PGHOST:$PGPORT/$PGDATABASE"\nprintf 'pg_dump %s [target=%s] [sslmode=%s]\\n' "$*" "$db_uri" "\${PGSSLMODE:-}" >> ${JSON.stringify(log)}\n${
      failDump ? 'echo "dump failed" >&2; exit 3\n' :
        'if [[ "' + failLegacyDump + '" == true && "$db_uri" == */legacy_jobs ]]; then exit 3; fi\nhead -c 4096 /dev/zero\n'
    }`,
  );
  executable(
    join(bin, 'psql'),
    `#!/usr/bin/env bash\n${guard}[[ "$PGPASSWORD" == dummy-secret ]] || exit 91\nsql="$(cat)"\nprintf 'psql %s [stdin=%s]\\n' "$*" "$(printf '%s' "$sql" | tr '\\n' ' ')" >> ${JSON.stringify(log)}\n${failReport ? 'echo "no table" >&2; exit 3\n' : ''}`,
  );
  executable(
    join(bin, 'age'),
    `#!/usr/bin/env bash\n${guard}printf 'age %s\\n' "$*" >> ${JSON.stringify(log)}\ncat\n`,
  );
  executable(
    join(bin, 'aws'),
    `#!/usr/bin/env bash\n${guard}printf 'aws %s\\n' "$*" >> ${JSON.stringify(log)}\n` +
      `if [[ "$1" == "s3" && "$2" == "cp" ]]; then
        if [[ "$3" == "-" ]]; then cat > /dev/null; exit 0; fi
        if [[ "${failPublish}" == true ]]; then echo "copy failed" >&2; exit 1; fi
        printf '%s\\n' "\${4##*/}" > "${log}.published"; exit 0
      fi\n` +
      `if [[ "$1" == "s3api" && "$2" == "head-object" ]]; then echo ${JSON.stringify(headSize)}; exit 0; fi\n` +
      `if [[ "$1" == "s3" && "$2" == "ls" ]]; then ${
        failLs ? 'echo "listing denied" >&2; exit 1' : `printf '%b' ${JSON.stringify(lsOutput)}
          if [[ -s "${log}.published" ]]; then printf '2026-01-01 00:00:00 4096 %s\\n' "$(cat "${log}.published")"; fi
          exit 0`
      }; fi\n`,
  );
  executable(
    join(bin, 'curl'),
    `#!/usr/bin/env bash\n${guard}printf 'curl %s\\n' "$*" >> ${JSON.stringify(log)}\n`,
  );
  executable(
    join(bin, 'date'),
    `#!/usr/bin/env bash\n` +
      `if [[ "$2" == +%Y%m%dT%H%M%SZ && -n "\${TEST_BACKUP_STAMP:-}" ]]; then echo "$TEST_BACKUP_STAMP"; exit 0; fi\n` +
      `if [[ "$#" == 2 && "$1" == -u && ( "$2" == +%s || "$2" == +%Y%m%dT%H%M%SZ ) ]]; then exec /bin/date "$@"; fi\n` +
      `if [[ "$#" == 4 && "$1" == -u && "$2" == -d && "$3" == @* && "$4" == +%Y%m%dT%H%M%SZ ]]; then\n` +
      `  ${JSON.stringify(process.execPath)} -e 'const d = new Date(Number(process.argv[1]) * 1000); process.stdout.write(d.toISOString().replace(/[-:]/g, "").replace(".000", "") + "\\n")' "\${3#@}"\n` +
      `  exit\n` +
      `fi\n` +
      `echo 'unsupported BusyBox date syntax' >&2\nexit 2\n`,
  );
  return { bin, log };
}

function run(root, bin, extraEnv = {}) {
  return spawnSync('bash', [script], {
    encoding: 'utf8',
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      HOME: root,
      DATABASE_URL: secretUrl,
      BACKUP_S3_BUCKET: 'linear-pad-backups',
      BACKUP_S3_ENDPOINT: 'https://s3.example.test',
      BACKUP_AGE_RECIPIENT: 'age1examplerecipient',
      AWS_ACCESS_KEY_ID: 'test-access-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret-key',
      BACKUP_HEARTBEAT_URL: 'https://uptime.example.test/api/v1/heartbeat/abc',
      BACKUP_KEEP_LAST: '1',
      ...extraEnv,
    },
  });
}

test('dumps, encrypts, uploads, prunes past retention, and pings the heartbeat', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const old = '2020-01-01 00:00:00     4096 linear-pad-20200101T000000Z.dump.age\n';
  const fresh = '2099-01-01 00:00:00     4096 linear-pad-20990101T000000Z.dump.age\n';
  const junk = '2020-01-01 00:00:00       10 README.txt\n';
  const { bin, log } = fakeBin(root, { lsOutput: old + fresh + junk });
  const result = run(root, bin);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const calls = readFileSync(log, 'utf8');
  assert.match(
    calls,
    /pg_dump --format=custom --no-owner --no-acl \[target=backup@postgres\.railway\.internal:5432\/railway\]/,
  );
  assert.match(calls, /^age --recipient age1examplerecipient$/m);
  assert.match(
    calls,
    /aws s3 cp - s3:\/\/linear-pad-backups\/postgres\/linear-pad-\d{8}T\d{6}Z-[0-9a-f]{16}\.dump\.age\.pending --only-show-errors --endpoint-url https:\/\/s3\.example\.test/,
  );
  assert.match(
    calls,
    /aws s3api head-object --bucket linear-pad-backups --key postgres\/linear-pad-/,
  );
  assert.match(
    calls,
    /aws s3 rm s3:\/\/linear-pad-backups\/postgres\/linear-pad-20200101T000000Z\.dump\.age/,
  );
  assert.doesNotMatch(calls, /rm s3:\/\/linear-pad-backups\/postgres\/linear-pad-20990101T000000Z/);
  assert.ok(calls.indexOf('head-object') < calls.indexOf('aws s3 cp s3:'));
  assert.doesNotMatch(calls, /rm .*README/);
  assert.match(
    calls,
    /curl -fsS -m 15 -o \/dev\/null https:\/\/uptime\.example\.test\/api\/v1\/heartbeat\/abc\n/,
  );
  assert.doesNotMatch(calls, /heartbeat\/abc\/fail/);
  assert.doesNotMatch(result.stdout + result.stderr, /dummy-secret/);
});

test('tells the app about a published backup, and only costs the warning when it cannot', () => {
  for (const failReport of [false, true]) {
    const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
    const { bin, log } = fakeBin(root, { failReport });
    const result = run(root, bin, {
      BACKUP_LEGACY_JOBS_DATABASE_URL: secretUrl.replace('/railway', '/legacy_jobs'),
    });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const calls = readFileSync(log, 'utf8');
    assert.equal((calls.match(/^psql /gm) ?? []).length, 1);
    assert.match(
      calls,
      /^psql -v ON_ERROR_STOP=1 -v started=\d+ -v size=4096 -v name=linear-pad-\d{8}T\d{6}Z-[0-9a-f]{16}\.dump\.age -q \[stdin=.*to_timestamp\(:'started'::bigint\), now\(\), true, false, :'size'::bigint, :'name'\);/m,
    );
    assert.ok(calls.indexOf('aws s3 cp s3:') < calls.indexOf('psql '));
    assert.doesNotMatch(calls, /heartbeat\/abc\/fail/);
  }
});

const rmCalls = (calls) => calls.split('\n').filter((line) => line.startsWith('aws s3 rm '));

test('backs up and rotates the legacy Jobs database under its own prefix', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const oldName = 'linear-pad-20200101T000000Z.dump.age';
  const { bin, log } = fakeBin(root, { lsOutput: `2020-01-01 00:00:00 4096 ${oldName}\n` });
  const result = run(root, bin, {
    BACKUP_LEGACY_JOBS_DATABASE_URL: secretUrl.replace('/railway', '/legacy_jobs'),
    BACKUP_AGE_RECOVERY_RECIPIENT: 'age1exampleoperator',
  });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const calls = readFileSync(log, 'utf8');
  assert.equal((calls.match(/^pg_dump /gm) ?? []).length, 2);
  assert.deepEqual(
    calls.split('\n').filter((line) => line.startsWith('age ')),
    Array(2).fill('age --recipient age1examplerecipient --recipient age1exampleoperator'),
  );
  assert.match(calls, /pg_dump [^\n]+\/legacy_jobs\] \[sslmode=[^\]]*\]\n/);
  assert.match(calls, /aws s3 cp s3:\/\/linear-pad-backups\/postgres-legacy-jobs\//);
  assert.ok(rmCalls(calls).some((line) => line.includes(`/postgres/${oldName}`)));
  assert.ok(rmCalls(calls).some((line) => line.includes(`/postgres-legacy-jobs/${oldName}`)));
  assert.equal((calls.match(/^curl /gm) ?? []).length, 1);
  assert.doesNotMatch(result.stdout + result.stderr, /dummy-secret/);
});

test('a failed legacy dump keeps the successful canonical dump and the previous legacy dump', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin, log } = fakeBin(root, { failLegacyDump: true });
  const result = run(root, bin, {
    BACKUP_LEGACY_JOBS_DATABASE_URL: secretUrl.replace('/railway', '/legacy_jobs'),
  });
  assert.notEqual(result.status, 0);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /aws s3 cp s3:\/\/linear-pad-backups\/postgres\//);
  assert.doesNotMatch(calls, /aws s3 cp s3:\/\/linear-pad-backups\/postgres-legacy-jobs\//);
  assert.ok(rmCalls(calls).filter((line) => line.includes('/postgres-legacy-jobs/')).every((line) => line.includes('.pending')));
  assert.equal((calls.match(/heartbeat\/abc\/fail/g) ?? []).length, 1);
});

test('two jobs starting in the same second publish different object keys', () => {
  const stamp = '20261202T120000Z';
  const published = [];
  for (let i = 0; i < 2; i += 1) {
    const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
    const { bin, log } = fakeBin(root);
    const result = run(root, bin, { TEST_BACKUP_STAMP: stamp });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    published.push(readFileSync(log + '.published', 'utf8').trim());
  }
  for (const key of published) assert.match(key, /^linear-pad-20261202T120000Z-[0-9a-f]{16}\.dump\.age$/);
  assert.notEqual(published[0], published[1]);
});

test('a failed dump removes only its own partial upload, pings the failure heartbeat and exits non-zero', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin, log } = fakeBin(root, { failDump: true });
  const result = run(root, bin);
  assert.notEqual(result.status, 0);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /heartbeat\/abc\/fail/);
  const removed = rmCalls(calls);
  assert.equal(removed.length, 1, calls);
  assert.match(removed[0], /^aws s3 rm .*linear-pad-\d{8}T\d{6}Z-[0-9a-f]{16}\.dump\.age\.pending /);
  assert.doesNotMatch(calls, /aws s3 cp s3:/);
  assert.equal((calls.match(/heartbeat\/abc\/fail/g) ?? []).length, 1);
});

test('a tiny upload is not counted as a backup', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin, log } = fakeBin(root, { headSize: '12' });
  const result = run(root, bin);
  assert.notEqual(result.status, 0);
  assert.match(result.stdout, /refusing to count that as a backup/);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /heartbeat\/abc\/fail/);
  const removed = rmCalls(calls);
  assert.equal(removed.length, 1, calls);
  assert.match(removed[0], /\.dump\.age\.pending /);
  assert.doesNotMatch(calls, /aws s3 cp s3:/);
});

test('a failed publish cleans the staging key and leaves retention untouched', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin, log } = fakeBin(root, { failPublish: true });
  const result = run(root, bin);
  assert.notEqual(result.status, 0);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /aws s3 cp s3:.*\.dump\.age\.pending s3:.*\.dump\.age /);
  const removed = rmCalls(calls);
  assert.equal(removed.length, 1, calls);
  assert.match(removed[0], /\.dump\.age\.pending /);
  assert.doesNotMatch(calls, /aws s3 ls/);
});

test('a failed listing fails the run but keeps the verified backup', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin, log } = fakeBin(root, { failLs: true });
  const result = run(root, bin);
  assert.notEqual(result.status, 0);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /heartbeat\/abc\/fail/);
  const removed = rmCalls(calls);
  assert.equal(removed.length, 1, calls);
  assert.match(removed[0], /\.dump\.age\.pending /);
});

test('an empty retention keeps the latest seven successful backups', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin } = fakeBin(root);
  const result = run(root, bin, { BACKUP_KEEP_LAST: '' });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.match(result.stdout, /keeping latest 7 successful/);
});

for (const days of ['0', 'thirty', '-5']) {
  test(`refuses retention ${JSON.stringify(days)} before dumping`, () => {
    const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
    const { bin, log } = fakeBin(root);
    const result = run(root, bin, { BACKUP_KEEP_LAST: days });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /BACKUP_KEEP_LAST must be a whole number/);
    assert.throws(() => readFileSync(log, 'utf8'));
  });
}

test('refuses to start without the required configuration', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin } = fakeBin(root);
  const result = run(root, bin, { BACKUP_AGE_RECIPIENT: '' });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /BACKUP_AGE_RECIPIENT is required/);
});

test('the backup image matches the runbook contract', () => {
  const dockerfile = readFileSync(join(here, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /^FROM postgres:18-alpine/m);
  assert.match(dockerfile, /^USER postgres$/m);
  for (const tool of ['age', 'aws-cli', 'curl', 'bash'])
    assert.match(dockerfile, new RegExp(`\\b${tool}\\b`));
  const runbook = readFileSync(join(here, '..', '..', 'docs', 'RUNBOOK-DB-RESTORE.md'), 'utf8');
  assert.match(runbook, /linear-services\/db-backup/);
  assert.match(runbook, /Restore drill/i);
});

test('keep-last removes even recent older dumps only after successful upload', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const stamp = new Date(Date.now() - 60_000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const name = `linear-pad-${stamp}.dump.age`;
  const { bin, log } = fakeBin(root, { lsOutput: `2026-11-20 00:00:00 4096 ${name}\n2026-11-20 00:00:00 4096 other-${stamp}.dump.age\n` });
  const result = run(root, bin);
  assert.equal(result.status, 0, result.stderr);
  const calls = readFileSync(log, 'utf8');
  const pruned = rmCalls(calls).filter((line) => !line.includes('.pending'));
  assert.equal(pruned.length, 1);
  assert.ok(pruned[0].includes(name));
  assert.ok(calls.indexOf('aws s3 cp s3:') < calls.indexOf(pruned[0]));
});

test('normalizes leading and trailing slashes in BACKUP_PREFIX', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin, log } = fakeBin(root);
  const result = run(root, bin, { BACKUP_PREFIX: '/prod/db/' });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /s3:\/\/linear-pad-backups\/prod\/db\/linear-pad-/);
  assert.doesNotMatch(calls, /s3:\/\/linear-pad-backups\/\/prod/);
  assert.doesNotMatch(calls, /prod\/db\/\/linear-pad-/);
});

test('uses the remote database and TLS mode without passing credentials in argv', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
  const { bin, log } = fakeBin(root);
  const result = run(root, bin, {
    DATABASE_URL: 'postgres://service%2Buser:dummy%2Dsecret@private.example:5434/db%2Dname?sslmode=require',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(readFileSync(log, 'utf8'), /target=service[+]user@private[.]example:5434[/]db-name\] \[sslmode=require\]/);
  assert.doesNotMatch(result.stdout + result.stderr, /dummy-secret|dummy%2Dsecret/);
});

test('SIGTERM cancels an active dump pipeline, deletes staging object, and pings /fail', async () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-sigterm-'));
  const { bin, log } = fakeBin(root);
  const readyFile = join(root, 'dump.started');
  executable(
    join(bin, 'pg_dump'),
    `#!/usr/bin/env bash\ntouch ${JSON.stringify(readyFile)}\nsleep 30\n`,
  );
  const child = spawn('bash', [script], {
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      HOME: root,
      DATABASE_URL: secretUrl,
      BACKUP_S3_BUCKET: 'linear-pad-backups',
      BACKUP_S3_ENDPOINT: 'https://s3.example.test',
      BACKUP_AGE_RECIPIENT: 'age1examplerecipient',
      AWS_ACCESS_KEY_ID: 'test-access-key',
      AWS_SECRET_ACCESS_KEY: 'test-secret-key',
      BACKUP_HEARTBEAT_URL: 'https://uptime.example.test/api/v1/heartbeat/abc',
    },
  });
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      readFileSync(readyFile);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 25));
    }
  }
  const started = Date.now();
  child.kill('SIGTERM');
  const code = await new Promise((resolve) => child.once('exit', resolve));
  const elapsedMs = Date.now() - started;
  assert.notEqual(code, 0);
  assert.ok(elapsedMs < 4000, `expected prompt SIGTERM exit, took ${elapsedMs}ms`);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /aws s3 rm s3:\/\/linear-pad-backups\/postgres\/linear-pad-.*\.dump\.age\.pending --only-show-errors/);
  assert.match(calls, /\/heartbeat\/abc\/fail/);
});

for (const [label, extraEnv, want] of [
  ['non-HTTPS S3 endpoint', { BACKUP_S3_ENDPOINT: 'http://s3.example.test' }, /must use https:\/\//],
  ['traversal in BACKUP_PREFIX', { BACKUP_PREFIX: 'prod/../secret' }, /BACKUP_PREFIX must not contain/],
  ['invalid BACKUP_ARCHIVE_PREFIX', { BACKUP_ARCHIVE_PREFIX: 'Bad_Slug!' }, /BACKUP_ARCHIVE_PREFIX must match/],
  ['query string in BACKUP_HEARTBEAT_URL', { BACKUP_HEARTBEAT_URL: 'https://uptime.example.test/hb?x=1' }, /without query strings/],
  ['missing AWS_ACCESS_KEY_ID', { AWS_ACCESS_KEY_ID: '' }, /AWS_ACCESS_KEY_ID is required/],
]) {
  test(`refuses ${label} before dumping`, () => {
    const root = mkdtempSync(join(tmpdir(), 'db-backup-test-'));
    const { bin, log } = fakeBin(root);
    const result = run(root, bin, extraEnv);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, want);
    assert.throws(() => readFileSync(log, 'utf8'));
  });
}

test('BACKUP_MODE=walg preserves AWS S3 credentials for wal-g while keeping pg_dump isolated', () => {
  const root = mkdtempSync(join(tmpdir(), 'db-backup-walg-'));
  const { bin, log } = fakeBin(root);
  executable(
    join(bin, 'wal-g'),
    `#!/usr/bin/env bash
[[ "$PGPASSWORD" == dummy-secret ]] || { echo "missing PGPASSWORD" >&2; exit 91; }
[[ "$AWS_ACCESS_KEY_ID" == test-access-key ]] || { echo "missing AWS_ACCESS_KEY_ID" >&2; exit 92; }
[[ "$AWS_SECRET_ACCESS_KEY" == test-secret-key ]] || { echo "missing AWS_SECRET_ACCESS_KEY" >&2; exit 93; }
printf 'wal-g %s\\n' "$*" >> ${JSON.stringify(log)}
`,
  );
  const result = run(root, bin, { BACKUP_MODE: 'walg', PGDATA: '/tmp/fake-pgdata' });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const calls = readFileSync(log, 'utf8');
  assert.match(calls, /^wal-g backup-push \/tmp\/fake-pgdata$/m);
  assert.match(calls, /^wal-g delete retain FULL 1 --confirm$/m);
});
