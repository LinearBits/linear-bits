import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const source = await readFile(new URL('./learn-functional-audit.sh', import.meta.url), 'utf8');
const postgresPreflight = await readFile(
  new URL('../db/test-postgres.sh', import.meta.url),
  'utf8',
);
const rootPackage = JSON.parse(
  await readFile(new URL('../../package.json', import.meta.url), 'utf8'),
);
const regressionRounds = await readFile(
  new URL('../../backend/regression/scripts/run-local-rounds.sh', import.meta.url),
  'utf8',
);
const regressionStress = await readFile(
  new URL('../../backend/regression/scripts/run-local-stress.sh', import.meta.url),
  'utf8',
);
const regressionManifest = await readFile(
  new URL('../../backend/regression/scripts/write-run-manifest.mjs', import.meta.url),
  'utf8',
);
const regressionSummary = await readFile(
  new URL('../../backend/regression/scripts/summarize-results.mjs', import.meta.url),
  'utf8',
);

function functionSource(name, nextName) {
  const start = source.indexOf(`${name}() {`);
  const end = source.indexOf(`\n\n${nextName}() {`, start);
  assert.notEqual(start, -1, `${name} function is missing`);
  assert.notEqual(end, -1, `${nextName} function boundary is missing`);
  return source.slice(start, end);
}

const terminateProcessGroupSource = functionSource(
  'terminate_process_group',
  'stop_owned_foreground',
);
const stopOwnedForegroundSource = functionSource('stop_owned_foreground', 'stop_owned_resources');
const runIsolatedSource = functionSource('run_isolated', 'run_secret_leak_scan');
const cleanupInterruptSource = functionSource('cleanup_interrupt', 'cleanup');
const cleanupStart = source.indexOf('cleanup() {');
const cleanupEnd = source.indexOf("\n}\ntrap 'cleanup", cleanupStart) + 2;
const cleanupSource = source.slice(cleanupStart, cleanupEnd);
const dieSource = functionSource('die', 'validate_audit_port');
const validateAuditPortSource = functionSource('validate_audit_port', 'validate_audit_ports');
const validateAuditPortsSource = functionSource('validate_audit_ports', 'report_unhandled_error');
const writeRoleEnvSource = functionSource('write_role_env', 'run_role_matrix');
const checkoutFingerprintSource = functionSource('checkout_fingerprint', 'verify_checkout');

test('root npm commands in the audit exist in the workspace scripts', () => {
  const commands = [...source.matchAll(/npm --prefix "\$ROOT" run ([\w:-]+)/g)];
  assert.ok(commands.length > 0);
  for (const [, name] of commands) {
    assert.ok(Object.hasOwn(rootPackage.scripts, name), `missing root script: ${name}`);
  }
});

test('checkout fingerprint is stable across Git abbreviation settings', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'learn-audit-fingerprint-'));
  const git = (...args) => {
    const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  try {
    git('init', '-q');
    await writeFile(join(repo, 'example.txt'), 'before\n');
    git('add', 'example.txt');
    git(
      '-c',
      'user.name=Audit',
      '-c',
      'user.email=audit@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      'baseline',
    );
    await writeFile(join(repo, 'example.txt'), 'after\n');

    const fingerprint = (abbrev) => {
      const result = spawnSync(
        '/bin/bash',
        [
          '-c',
          `set -euo pipefail\n${checkoutFingerprintSource}\ncheckout_fingerprint "$1"`,
          'audit',
          repo,
        ],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            GIT_CONFIG_COUNT: '1',
            GIT_CONFIG_KEY_0: 'core.abbrev',
            GIT_CONFIG_VALUE_0: String(abbrev),
          },
        },
      );
      assert.equal(result.status, 0, result.stderr);
      return result.stdout.trim();
    };
    assert.equal(fingerprint(9), fingerprint(10));
  } finally {
    await rm(repo, { recursive: true, force: true });
  }
});

test('authenticated route sweeps use a slower browser pace than public routes', async () => {
  const auditDir = await mkdtemp(join(tmpdir(), 'learn-audit-route-pace-'));
  try {
    const script = `AUDIT_APP_ORIGIN=http://127.0.0.1:4321
AUDIT_API_ORIGIN=http://127.0.0.1:8070
AUDIT_DIR="$1"
LEARN_AUDIT_ROUTE_CONCURRENCY=6
${writeRoleEnvSource}
for role in public free pro; do
  write_role_env "$AUDIT_DIR/$role.env" "$role" ''
  source "$AUDIT_DIR/$role.env"
  printf '%s:%s\n' "$role" "$LINEAR_LEARN_SMOKE_CONCURRENCY"
done`;
    const result = spawnSync('/bin/bash', ['-c', script, 'audit-route-pace', auditDir], {
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, 'public:6\nfree:1\npro:1\n');
  } finally {
    await rm(auditDir, { recursive: true, force: true });
  }
});

function auditPortValidation(assets, ports, regressionPort = 18070) {
  const script = `#!/usr/bin/env bash
set -u
AUDIT_ASSETS="$1"
AUDIT_APP_PORT="$2"
AUDIT_API_PORT="$3"
AUDIT_HOCUSPOCUS_PORT="$4"
AUDIT_PADML_PORT="$5"
AUDIT_CATALOG_PORT="$6"
AUDIT_FAST=0
AUDIT_REGRESSION_PORT="$7"
AUDIT_REGRESSION_SMTP_PORT=18073
${dieSource}
${validateAuditPortSource}
${validateAuditPortsSource}
validate_audit_ports
printf '%s\\n' "$AUDIT_APP_PORT,$AUDIT_API_PORT,$AUDIT_HOCUSPOCUS_PORT,$AUDIT_PADML_PORT,$AUDIT_CATALOG_PORT"
`;
  return spawnSync(
    '/bin/bash',
    ['-c', script, 'audit-port-test', String(assets), ...ports.map(String), String(regressionPort)],
    { encoding: 'utf8' },
  );
}

test('PostgreSQL cleanup is bound to the container ID and audit ownership label', () => {
  assert.match(source, /PG_CONTAINER_ID=''/);
  assert.match(source, /--label "com\.linearbits\.learn-audit=\$AUDIT_NONCE"/);
  assert.match(source, /docker stop "\$PG_CONTAINER_ID"/);
  assert.match(source, /docker rm -f "\$PG_CONTAINER_ID"/);
  assert.match(source, /for _ in \{1\.\.20\}; do\n\s+if ! docker inspect "\$PG_CONTAINER_ID"/);
  assert.doesNotMatch(source, /docker (?:stop|rm)[^\n]*PG_CONTAINER_NAME/);
});

test('PostgreSQL startup waits for two successful disposable-database queries', () => {
  assert.match(source, /PG_READY_COUNT=0/);
  assert.match(source, /psql -U postgres -d linear_learn_audit -Atc 'select 1'/);
  assert.match(source, /\[\[ "\$PG_READY_COUNT" == "2" \]\]/);
  assert.match(source, /did not become stably ready with the disposable database/);
});

test('regression and stress reports and binaries stay inside the disposable audit tree', () => {
  assert.match(source, /REGRESSION_REPORT_DIR="\$AUDIT_DIR\/regression-report"/);
  assert.match(source, /REGRESSION_RUNTIME_DIR="\$AUDIT_DIR\/regression-runtime"/);
  assert.match(source, /STRESS_REPORT_DIR="\$AUDIT_DIR\/stress-smoke-report"/);
  assert.match(source, /STRESS_RUNTIME_DIR="\$AUDIT_DIR\/stress-smoke-runtime"/);
  assert.match(source, /STRESS_REPORT_DIR="\$AUDIT_DIR\/stress-rate-report"/);
  assert.match(source, /STRESS_RUNTIME_DIR="\$AUDIT_DIR\/stress-rate-runtime"/);
  assert.match(regressionRounds, /REGRESSION_RUNTIME_DIR:-\$\{collection_root\}\/\.runtime/);
  assert.match(regressionStress, /STRESS_RUNTIME_DIR:-\$\{collection_root\}\/\.runtime/);
  assert.match(regressionManifest, /process\.env\.REGRESSION_RUNTIME_DIR/);
  assert.match(regressionSummary, /process\.env\.REGRESSION_RUNTIME_DIR/);
});

test('local ERP servers get independent encryption keys with the lifetime of their database', async () => {
  for (const launcher of [regressionRounds, regressionStress]) {
    assert.match(launcher, /erp_encryption_key="\$\(openssl rand -hex 32\)"/);
    const servers = launcher.split('ERP_ENABLED="true"').slice(1);
    assert.ok(servers.length);
    for (const server of servers) {
      assert.match(server.split('\n\n')[0], /APP_ENCRYPTION_KEY="\$\{erp_encryption_key\}"/);
    }
  }
  const community = await readFile(new URL('../community-dev.sh', import.meta.url), 'utf8');
  assert.match(
    community,
    /if \[\[ ! -f "\$state\/erp-encryption-key" \]\]; then\s+openssl rand -hex 32 >"\$state\/erp-encryption-key"/,
  );
  assert.match(community, /APP_ENCRYPTION_KEY=\$\(<"\$state\/erp-encryption-key"\)/);
});

test('similarity fixtures only seed disposable databases before their catalog is read', () => {
  const fixture = source.match(/^seed_audit_embeddings\(\) \{[\s\S]*?^\}/m)?.[0];
  assert.ok(fixture);
  const seed = (database, count) =>
    spawnSync(
      '/bin/bash',
      [
        '-c',
        `
    set -eu
    ${dieSource}
    ${fixture}
    pg_connection=(env)
    run_isolated() { printf '%s\\n' "$COUNT"; }
    seed_audit_embeddings "$1"
  `,
        'audit',
        database,
      ],
      { env: { COUNT: String(count) }, encoding: 'utf8' },
    );
  assert.match(seed('postgres', 3).stderr, /disposable Learn audit database/);
  assert.match(seed('linear_learn_audit', 2).stderr, /Unable to seed/);
  for (const db of ['linear_learn_audit', 'linear_learn_audit_test']) {
    assert.equal(seed(db, 3).status, 0);
  }
  assert.match(source, /^seed_audit_embeddings linear_learn_audit\n[\s\S]*start_logged 'Pad API'/m);
  assert.match(source, /seed_audit_embeddings "\$learn_database" \|\| return 1/);
});

test('catalog media is served locally with fallback disabled and browser egress blocked', () => {
  assert.match(source, /ASSETS_ALLOW_PROD_FALLBACK=0 ASSETS_FIXTURE_MODE=1/);
  assert.match(source, /printf 'VITE_ASSETS_URL=%s\\n' "\$AUDIT_CATALOG_ORIGIN"/);
  assert.match(source, /VITE_ASSETS_URL=https:\/\/assets\.linearbits\.com/);
  assert.match(source, /LINEAR_LEARN_LOCAL_CATALOG_URL="\$LOCAL_CATALOG_URL"/);
  assert.match(source, /LINEAR_LEARN_REQUIRE_LOOPBACK_NETWORK="\$BROWSER_LOCAL_ONLY"/);
  assert.match(source, /productionFallback !== false/);
});

test('audit ports have validated defaults and every local service consumes derived endpoints', () => {
  const defaults = {
    APP: 4321,
    API: 8070,
    HOCUSPOCUS: 1234,
    PADML: 8092,
    CATALOG: 4390,
    REGRESSION: 18070,
    REGRESSION_SMTP: 18073,
  };
  for (const [name, port] of Object.entries(defaults)) {
    assert.match(
      source,
      new RegExp(`AUDIT_${name}_PORT="\\$\\{LEARN_AUDIT_${name}_PORT:-${port}\\}"`),
    );
  }
  const withoutDefaults = source.replace(/^AUDIT_[A-Z_]+_PORT=.*$/gm, '');
  for (const port of Object.values(defaults)) {
    assert.doesNotMatch(withoutDefaults, new RegExp(`(?:^|[^0-9])${port}(?:[^0-9]|$)`));
  }
  for (const endpoint of [
    'AUDIT_APP_ORIGIN',
    'AUDIT_API_ORIGIN',
    'AUDIT_HOCUSPOCUS_URL',
    'AUDIT_PADML_ORIGIN',
    'AUDIT_CATALOG_ORIGIN',
  ]) {
    assert.match(source, new RegExp(`\\$${endpoint}`));
  }
  assert.match(source, /LEARN_DOCTOR_APP_URL="\$AUDIT_APP_ORIGIN"/);
  assert.match(source, /LEARN_DOCTOR_API_URL="\$AUDIT_API_ORIGIN"/);
  assert.match(source, /LEARN_DOCTOR_ML_URL="\$AUDIT_PADML_ORIGIN"/);
  assert.match(source, /LEARN_DOCTOR_ASSET_URL="\$AUDIT_CATALOG_ORIGIN"/);
  assert.match(source, /LEARN_DOCTOR_HOCUS_URL="\$AUDIT_HOCUSPOCUS_URL"/);
  assert.match(source, /--port "\$AUDIT_APP_PORT"[\s\\]+--strictPort/);
  assert.doesNotMatch(source, /cdn\/serve\.mjs/);
  assert.match(source, /node --input-type=module - "\$AUDIT_CATALOG_ORIGIN\/healthz"/);
  assert.match(source, /REGRESSION_ORIGIN="\$AUDIT_APP_ORIGIN"/);
  assert.match(source, /REGRESSION_PORT="\$AUDIT_REGRESSION_PORT"/);
  assert.match(source, /REGRESSION_SMTP_PORT="\$AUDIT_REGRESSION_SMTP_PORT"/);
  assert.equal(source.match(/STRESS_ORIGIN="\$AUDIT_APP_ORIGIN"/g)?.length, 2);
  assert.match(source, /LEARN_WORKFLOW_BASE_URL="\$AUDIT_APP_ORIGIN\/"/);
  assert.match(source, /LEARN_WORKFLOW_API_URL="\$AUDIT_API_ORIGIN\/"/);
  assert.match(source, /LEARN_WORKFLOW_ASSET_URL="\$AUDIT_CATALOG_ORIGIN\/"/);
  assert.match(source, /LEARN_WORKFLOW_HOCUSPOCUS_URL="\$AUDIT_HOCUSPOCUS_URL"/);
});

test('audit ports reject invalid or duplicate active values before service startup', () => {
  const defaults = [4321, 8070, 1234, 8092, 4390];
  const valid = auditPortValidation(1, [14321, 18080, 11234, 18092, 14390]);
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(valid.stdout.trim(), '14321,18080,11234,18092,14390');
  const configuredRegression = auditPortValidation(1, [14321, 18070, 11234, 18092, 14390], 18071);
  assert.equal(configuredRegression.status, 0, configuredRegression.stderr);
  const regressionCollision = auditPortValidation(1, [14321, 18070, 11234, 18092, 14390]);
  assert.notEqual(regressionCollision.status, 0);
  assert.match(regressionCollision.stderr, /ports must be distinct/);
  const boundaryValues = auditPortValidation(0, [1024, 65535, 1234, 8092, 4390]);
  assert.equal(boundaryValues.status, 0, boundaryValues.stderr);

  for (const invalid of [
    '',
    '0',
    '1023',
    '65536',
    '01234',
    '+1234',
    '-1234',
    ' 1234',
    '1234 ',
    '12\n34',
    '1234x',
    '1234;exit 0',
  ]) {
    const ports = [...defaults];
    ports[0] = invalid;
    const result = auditPortValidation(1, ports);
    assert.notEqual(result.status, 0, `accepted invalid audit port ${invalid}`);
    assert.match(result.stderr, /canonical decimal port from 1024 through 65535/);
  }

  const duplicate = auditPortValidation(1, [4321, 4321, 1234, 8092, 4390]);
  assert.notEqual(duplicate.status, 0);
  assert.match(duplicate.stderr, /ports must be distinct/);

  const inactiveCatalogCollision = auditPortValidation(0, [4321, 8070, 1234, 8092, 4321]);
  assert.equal(inactiveCatalogCollision.status, 0, inactiveCatalogCollision.stderr);
});

test('the isolated frontend disables external fonts and analytics', () => {
  assert.match(source, /printf 'VITE_DISABLE_EXTERNAL_FONTS=1\\n'/);
  assert.match(source, /printf 'VITE_DISABLE_EXTERNAL_ANALYTICS=1\\n'/);
});

test('the local sandbox is opt-in and restricted to development audits', () => {
  const start = source.indexOf('case "$AUDIT_LOCAL_RUNNER" in');
  const validation = source.slice(start, source.indexOf('esac', start) + 4);
  const validate = (value, dev) =>
    spawnSync('/bin/bash', ['-c', `set -eu\n${dieSource}\n${validation}`], {
      env: { AUDIT_LOCAL_RUNNER: value, AUDIT_DEV: dev },
      encoding: 'utf8',
    });
  assert.equal(validate('0', '0').status, 0);
  assert.match(validate('1', '0').stderr, /requires LEARN_AUDIT_DEV=1/);
  assert.match(validate('maybe', '1').stderr, /must be 0 or 1/);
  assert.match(source, /AUDIT_LOCAL_RUNNER="\$\{LEARN_AUDIT_LOCAL_RUNNER:-0\}"/);
  assert.match(
    source,
    /if \[\[ "\$AUDIT_LOCAL_RUNNER" == "0" \]\]; then\s+node .*"\$RUNNER_STATE_FILE"/,
  );
  assert.match(
    source,
    /run_doctor\(\) \{\s+run_isolated env \\\s+VITE_LOCAL_CODE_RUNNER="\$AUDIT_LOCAL_RUNNER"/,
  );
  assert.match(source, /printf 'VITE_LOCAL_CODE_RUNNER=%s\\n' "\$AUDIT_LOCAL_RUNNER"/);
  assert.match(
    source,
    /LINEAR_LEARN_SKIP_LOCAL_RUNNER_STATE="\$AUDIT_LOCAL_RUNNER" \\\s+npm .* run dev/,
  );
});

test('capability preflight aggregates tools and proves PostgreSQL readiness', () => {
  const preflight = [...source.replace(/\\\n/g, ' ').matchAll(/^require_commands (.+)$/gm)]
    .map((match) => match[1])
    .join(' ');
  for (const command of ['node', 'npm', 'psql', 'createdb', 'dropdb', 'rg', 'make']) {
    assert.match(preflight, new RegExp(`\\b${command}\\b`));
  }
  assert.match(source, /source "\$ROOT\/scripts\/db\/test-postgres\.sh"/);
  assert.match(source, /^test_postgres_select$/m);
  assert.match(postgresPreflight, /for tool in postgres initdb pg_ctl psql createdb; do/);
  assert.match(postgresPreflight, /test_postgres_has_native "\$candidate"/);
  assert.match(
    postgresPreflight,
    /if ! command -v docker[^\n]+! docker info >\/dev\/null 2>&1; then[\s\S]*?return 1/,
  );
  assert.match(source, /Missing required commands:/);
});

test('native integration provisions disposable Jobs privacy fixtures and removes the socket', () => {
  assert.match(source, /unset TEST_LEGACY_JOBS_PRIVACY_DATABASE_URL TEST_PRIMARY_JOBS_PRIVACY_DATABASE_URL/);
  assert.match(source, /test_postgres_start_native .* "\$PG_FIXTURE_SOCKET"/);
  assert.match(source, /test_postgres_jobs_fixtures "\$PG_FIXTURE_SOCKET" postgres "\$PG_PASSWORD"/);
  assert.match(source, /test_postgres_stop_native; then[\s\S]*?rmdir "\$PG_FIXTURE_SOCKET"/);
  assert.match(postgresPreflight, /for fixture in legacy_jobs_privacy_fixture primary_jobs_privacy_fixture/);
});

test('the audit runs the full ML test target with disposable environments and caches', async () => {
  assert.match(source, /UV_PROJECT_ENVIRONMENT="\$AUDIT_DIR\/padml-test-venv"/);
  assert.match(source, /PYTEST_ADDOPTS="-o cache_dir=\$AUDIT_DIR\/padml-pytest-cache"/);
  assert.match(source, /MYPY_CACHE_DIR="\$AUDIT_DIR\/padml-mypy-cache"/);
  assert.match(source, /RUFF_CACHE_DIR="\$AUDIT_DIR\/padml-ruff-cache"/);
  assert.match(source, /make -C "\$ML_DIR" test$/m);
  const ml = await readFile(new URL('../../ml/Makefile', import.meta.url), 'utf8');
  assert.match(ml, /^sync:.*\n\s+\$\(UV\) sync --locked --all-packages/m);
  const testRecipe = ml.match(/^test: sync\b[^\n]*\n((?:\t[^\n]*\n)+)/m)?.[1] ?? '';
  assert.match(testRecipe, /for suite in packages\/core\/tests services\/\*\/tests; do/);
  assert.match(testRecipe, /\$\(UV\) run --no-sync pytest -q "\$\$suite"/);
  assert.match(testRecipe, /if ! wait "\$\$\{pids\[\$\$i\]\}"; then rc=1;/);
  assert.match(source, /make -C "\$ML_DIR" typecheck/);
  assert.match(source, /make -C "\$ML_DIR" lint/);
});

test('the package-integrity staging contract is part of the full audit', () => {
  assert.match(source, /run_isolated make -C "\$ROOT" app-stage-check/);
  assert.match(source, /printf 'PAD_EXTENSION_CATALOG=%q\\n' "\$BACKEND_DIR\/packs\/catalog.json"/);
});

test('the shared and realtime packages have strict test and typecheck lanes', () => {
  assert.match(source, /run_isolated npm --prefix "\$ROOT" run typecheck:shared/);
  assert.match(source, /run_strict_test_lane vitest realtime/);
  assert.match(source, /run_isolated npm --prefix "\$ROOT" run test:realtime/);
  assert.match(source, /run_isolated npm --prefix "\$ROOT" run typecheck:realtime/);
});

test('foreground audit lanes run in a tracked process group', () => {
  const runner = source.match(/run_isolated\(\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.match(runner, /POSIX::setsid/);
  assert.match(runner, /FOREGROUND_PID=\$!/);
  assert.match(runner, /FOREGROUND_GROUP="\$FOREGROUND_PID"/);
  assert.match(runner, />"\$FOREGROUND_GROUP_FILE"/);
  assert.match(source, /terminate_process_group TERM "\$foreground_group"/);
  const routeMatrix = source.match(/run_role_matrix\(\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
  assert.match(routeMatrix, /run_isolated bash -c/);
  assert.match(source, /stop_owned_foreground[\s\S]*RESOURCES_STOPPED/);
});

test('run_isolated terminates descendants after its process-group leader exits', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'learn-audit-process-group-test-'));
  const scriptPath = join(directory, 'exercise.sh');
  const childFile = join(directory, 'child-pid');
  const script = `#!/usr/bin/env bash
set -u
FOREGROUND_PID=''
FOREGROUND_GROUP=''
FOREGROUND_GROUP_FILE=${JSON.stringify(join(directory, 'foreground-group'))}
AUDIT_VITE_ENV_DIR=${JSON.stringify(directory)}
LOCAL_CATALOG_URL=''
BROWSER_LOCAL_ONLY=0
RUNNER_SECRET='test-only'
${terminateProcessGroupSource}
${stopOwnedForegroundSource}
${runIsolatedSource}
run_isolated bash -c 'sleep 60 & printf "%s\\n" "$!" >"$1"' _ ${JSON.stringify(childFile)}
child_pid="$(<${JSON.stringify(childFile)})"
if kill -0 "$child_pid" 2>/dev/null; then exit 42; fi
if [[ -s "$FOREGROUND_GROUP_FILE" ]]; then exit 43; fi
`;
  await writeFile(scriptPath, script, { mode: 0o700 });
  let childPid = 0;
  try {
    const result = spawnSync('/bin/bash', [scriptPath], {
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: directory },
      timeout: 20_000,
    });
    if (existsSync(childFile)) childPid = Number((await readFile(childFile, 'utf8')).trim());
    assert.equal(result.status, 0, result.stderr || result.error?.message);
  } finally {
    if (Number.isSafeInteger(childPid) && childPid > 1) {
      try {
        process.kill(childPid, 'SIGKILL');
      } catch {}
    }
    await rm(directory, { recursive: true, force: true });
  }
});

test('cleanup remains interruptible while scanning and still removes its audit directory', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'learn-audit-cleanup-test-'));
  const auditDir = join(directory, 'linear-learn-audit.test');
  const scannerPidFile = join(directory, 'scanner-pid');
  const scriptPath = join(directory, 'exercise.sh');
  const script = `#!/usr/bin/env bash
set -u
AUDIT_DIR=${JSON.stringify(auditDir)}
AUDIT_DIR_REMOVED=0
SECRET_SCAN_READY=1
SECRET_SCAN_COMPLETE=0
RESOURCES_STOPPED=0
CLEANUP_ACTIVE=0
CLEANUP_SIGNAL_STATUS=0
CLEANUP_INTERRUPT_ACTIVE=0
CLEANUP_INTERRUPT_FAILED=0
FOREGROUND_PID=''
FOREGROUND_GROUP=''
FOREGROUND_GROUP_FILE="$AUDIT_DIR/foreground-process-group"
AUDIT_VITE_ENV_DIR="$AUDIT_DIR"
LOCAL_CATALOG_URL=''
BROWSER_LOCAL_ONLY=0
RUNNER_SECRET='test-only'
mkdir -p "$AUDIT_DIR"
${terminateProcessGroupSource}
${stopOwnedForegroundSource}
${runIsolatedSource}
stop_owned_resources() {
  stop_owned_foreground
  RESOURCES_STOPPED=1
}
run_secret_leak_scan() {
  run_isolated bash -c 'printf "%s\\n" "$$" >"$1"; sleep 60' _ ${JSON.stringify(scannerPidFile)}
}
remove_audit_directory() {
  rm -rf -- "$AUDIT_DIR"
  AUDIT_DIR_REMOVED=1
}
${cleanupInterruptSource}
${cleanupSource}
trap 'cleanup "$?"' EXIT
trap 'cleanup 130' INT
trap 'cleanup 143' TERM
(sleep 0.25; kill -TERM "$$") &
exit 0
`;
  await writeFile(scriptPath, script, { mode: 0o700 });
  let scannerPid = 0;
  try {
    const result = spawnSync('/bin/bash', [scriptPath], {
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: directory },
      timeout: 20_000,
    });
    if (existsSync(scannerPidFile)) {
      scannerPid = Number((await readFile(scannerPidFile, 'utf8')).trim());
    }
    assert.equal(result.status, 143, result.stderr || result.error?.message);
    assert.equal(existsSync(auditDir), false);
    if (Number.isSafeInteger(scannerPid) && scannerPid > 1) {
      assert.throws(() => process.kill(scannerPid, 0), { code: 'ESRCH' });
    }
  } finally {
    if (Number.isSafeInteger(scannerPid) && scannerPid > 1) {
      try {
        process.kill(-scannerPid, 'SIGKILL');
      } catch {}
    }
    await rm(directory, { recursive: true, force: true });
  }
});

test('secret sentinels cover generated credentials and scan only through protected files', () => {
  const initialSentinels = source.match(
    /\{\n  printf '%s\\n' \\\n([\s\S]*?)\n\} >"\$SECRET_SENTINELS_FILE"/,
  )?.[1];
  assert.ok(initialSentinels);
  for (const secret of [
    'PG_PASSWORD',
    'ADMIN_PASSWORD',
    'TEST_PASSWORD',
    'HOCUS_SECRET',
    'ERP_JWT_SECRET',
    'ERP_ENCRYPTION_KEY',
    'ENCRYPTION_KEY',
    'CREDENTIAL_KEY',
    'RUNNER_SECRET',
  ]) {
    assert.ok(initialSentinels.includes(`"$${secret}"`));
  }
  assert.match(source, /ML_KEY="\$\(openssl rand -hex 24\)"\nprintf '%s\\n' "\$ML_KEY"/);
  assert.match(source, /!== 'CODE_RUNNER_AUTH_TOKEN'/);
  assert.match(source, /ERP_ENCRYPTION_KEY="\$\(openssl rand -hex 32\)"/);
  assert.match(source, /printf 'APP_ENCRYPTION_KEY=%s\\n' "\$ERP_ENCRYPTION_KEY"/);
  assert.match(source, /printf '%s\\n' "\$cookie" >>"\$SECRET_SENTINELS_FILE"/);
  assert.match(source, /"\$AUDIT_VITE_ENV_DIR"/);
  assert.match(source, /"\$AUDIT_DIR\/free-cookies\.txt"/);
  assert.match(source, /"\$ROOT\/\.local\/piston-linode"/);
  assert.match(source, /"\$ROOT\/scripts\/qa\/assert-no-secret-leaks\.mjs"/);
  assert.match(source, /"\$ROOT\/scripts\/qa\/assertNoSecretLeaks\.test\.mjs"/);
  assert.match(source, /--secrets-file "\$SECRET_SENTINELS_FILE"/);
  assert.match(source, /--exclude-list "\$SECRET_EXCLUDE_FILE"/);
  assert.match(source, /"\$AUDIT_DIR"/);
  assert.match(source, /"\$LEARN_DIR\/dist"/);
  assert.doesNotMatch(source, /"\$ROOT\/linear-memory\/dist"/);
  assert.match(source, /"\$ANIM_PACKAGE"/);

  const invocation = source.match(
    /run_isolated node "\$ROOT\/scripts\/qa\/assert-no-secret-leaks\.mjs"([\s\S]*?)\n}/,
  )?.[1];
  assert.ok(invocation);
  assert.doesNotMatch(
    invocation,
    /PG_PASSWORD|ADMIN_PASSWORD|TEST_PASSWORD|HOCUS_SECRET|ENCRYPTION_KEY|CREDENTIAL_KEY|RUNNER_SECRET|ML_KEY|COOKIE/,
  );
});

test('normal completion marks the secret scan complete only after it passes', () => {
  assert.match(
    source,
    /stop_owned_resources\nrun_secret_leak_scan\nSECRET_SCAN_COMPLETE=1\nremove_audit_directory/,
  );
  assert.doesNotMatch(source, /trap - EXIT INT TERM/);
  assert.match(source, /trap - EXIT\n  trap 'cleanup_interrupt 130' INT/);
  assert.match(source, /trap 'cleanup_interrupt 143' TERM/);
});

test('collaboration audit launches the durable server against its disposable database', () => {
  const start = source.indexOf('start_logged Hocuspocus');
  const end = source.indexOf("wait_tcp 'Hocuspocus listener'", start);
  const startup = source.slice(start, end);
  assert.match(startup, /DATABASE_URL="\$DATABASE_URL"/);
  assert.match(startup, /HOCUSPOCUS_ALLOWED_ORIGINS="\$AUDIT_APP_ORIGIN"/);
  assert.match(startup, /HOCUSPOCUS_AUTHZ_URL="\$AUDIT_API_ORIGIN\/api\/collab\/authz"/);
  assert.match(startup, /npm --prefix "\$ROOT\/linear-services\/hocuspocus" start/);
  assert.doesNotMatch(startup, /run hocuspocus/);
});
