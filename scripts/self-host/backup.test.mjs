import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const MARKER = '.linearbits-backups';

function executable(path, source) {
  writeFileSync(path, `#!/usr/bin/env bash\n${source}`);
  chmodSync(path, 0o755);
}

/** Database tools that log what they were asked and answer what the script reads. */
function tools(root, { restored = '2 40 90', failRestore = false } = {}) {
  const bin = join(root, 'bin');
  const log = join(root, 'calls.log');
  mkdirSync(bin);
  writeFileSync(log, '');
  const note = `printf '%s\\n' "$(basename "$0") $*" >> ${JSON.stringify(log)}\n`;
  executable(
    join(bin, 'psql'),
    `${note}case "$*" in
      *'count(*) FROM companies'*) case "$*" in *backup_check_*) echo '${restored}' ;; *) echo '2 40 90' ;; esac ;;
      *to_regclass*) echo t ;;
      *'-c '*) ;;
      *) cat >> ${JSON.stringify(log)} ;;
    esac\n`,
  );
  executable(
    join(bin, 'pg_dump'),
    `${note}while [ $# -gt 0 ]; do [ "$1" = -f ] && { echo dump > "$2"; exit; }; shift; done; echo dump\n`,
  );
  executable(join(bin, 'pg_restore'), `${note}cat >/dev/null </dev/null; ${failRestore ? 'exit 1' : ''}\n`);
  executable(join(bin, 'createdb'), note);
  executable(join(bin, 'dropdb'), note);
  return { bin, log, calls: () => readFileSync(log, 'utf8') };
}

function shop(options) {
  const root = mkdtempSync(join(tmpdir(), 'shop-backup-'));
  const folder = join(root, 'disk');
  const uploads = join(root, 'uploads');
  mkdirSync(folder);
  mkdirSync(uploads);
  writeFileSync(join(folder, MARKER), '');
  writeFileSync(join(uploads, 'receipt.txt'), 'thank you');
  const fake = tools(root, options);
  const run = (args = ['once'], env = {}) =>
    spawnSync('bash', [join(here, 'nightly-backup.sh'), ...args], {
      encoding: 'utf8',
      timeout: 60_000,
      env: {
        PATH: `${fake.bin}:${process.env.PATH}`,
        HOME: root,
        PGDATABASE: 'shop',
        BACKUP_DIR: folder,
        UPLOADS_DIR: uploads,
        BACKUP_LABEL: '/Volumes/USB/shop',
        BACKUP_KEEP: '2',
        ...env,
      },
    });
  const copy = (name) => {
    mkdirSync(join(folder, name));
    for (const file of ['database.dump', 'uploads.tar', 'checksums.txt'])
      writeFileSync(join(folder, name, file), 'x');
  };
  return { ...fake, root, folder, run, copy, copies: () => readdirSync(folder).filter((n) => n !== MARKER).sort() };
}

test('a copy is read back, recorded, and only then replaces the oldest', () => {
  const s = shop();
  s.copy('nightly-20200101-023000');
  s.copy('nightly-20200102-023000');
  s.copy('20190101-120000');
  const result = s.run();
  assert.equal(result.status, 0, result.stderr);
  const names = s.copies();
  assert.equal(names.length, 3);
  assert.ok(names.includes('20190101-120000'), 'a backup made by hand is never deleted');
  assert.ok(!names.includes('nightly-20200101-023000'));
  assert.ok(names.includes('nightly-20200102-023000'));
  const made = names.find((name) => name.startsWith('nightly-') && !name.startsWith('nightly-2020'));
  assert.deepEqual(readdirSync(join(s.folder, made)).sort(), ['checksums.txt', 'database.dump', 'uploads.tar']);
  const calls = s.calls();
  assert.ok(calls.indexOf('pg_restore -d backup_check_') > calls.indexOf('pg_dump -d shop'));
  assert.match(calls, /dropdb --if-exists --force backup_check_/);
  assert.match(calls, /psql .*ok=true .*location=\/Volumes\/USB\/shop\/nightly-/);
});

test('a copy that does not restore is thrown away and the old ones stay', () => {
  for (const options of [{ failRestore: true }, { restored: '2 39 90' }]) {
    const s = shop(options);
    s.copy('nightly-20200101-023000');
    s.copy('nightly-20200102-023000');
    const result = s.run();
    assert.equal(result.status, 1);
    assert.deepEqual(s.copies(), ['nightly-20200101-023000', 'nightly-20200102-023000']);
    assert.match(s.calls(), /ok=false/);
    assert.match(result.stderr, options.failRestore ? /could not be read back/ : /holds less than the shop/);
  }
});

test('the empty folder Docker makes for an unplugged disk is not a backup folder', () => {
  const s = shop();
  const elsewhere = join(s.root, 'empty');
  mkdirSync(elsewhere);
  const result = s.run(['once'], { BACKUP_DIR: elsewhere });
  assert.equal(result.status, 1);
  assert.deepEqual(readdirSync(elsewhere), []);
  assert.match(s.calls(), /ok=false .*is not there: plug the disk in/);
  assert.doesNotMatch(s.calls(), /pg_dump/);
});

test('it runs when a night was missed, waits when it was not, and tries a failure again', () => {
  const napThenStop = (s) =>
    executable(join(s.bin, 'sleep'), `echo "sleep $1" >> ${JSON.stringify(s.log)}\nkill -TERM $PPID\n`);
  const missed = shop();
  missed.copy('nightly-20200101-023000');
  napThenStop(missed);
  missed.run([], { BACKUP_TIME: '00:00' });
  assert.match(missed.calls(), /pg_dump[\s\S]*sleep 300/);

  const failing = shop({ failRestore: true });
  napThenStop(failing);
  failing.run([], { BACKUP_TIME: '00:00' });
  assert.match(failing.calls(), /ok=false[\s\S]*sleep 3600/);

  const done = shop();
  assert.equal(done.run().status, 0);
  writeFileSync(done.log, '');
  napThenStop(done);
  done.run([], { BACKUP_TIME: '00:00' });
  assert.doesNotMatch(done.calls(), /pg_dump/);
  assert.match(done.calls(), /sleep 300/);
});

test('a clock that went back does not delete the copy just made, nor back up without end', () => {
  const s = shop();
  s.copy('nightly-20990101-023000');
  s.copy('nightly-20990102-023000');
  executable(join(s.bin, 'sleep'), `echo "sleep $1" >> ${JSON.stringify(s.log)}\nkill -TERM $PPID\n`);
  s.run([], { BACKUP_TIME: '00:00' });
  assert.equal((s.calls().match(/^pg_dump /gm) ?? []).length, 1);
  const names = s.copies();
  assert.equal(names.length, 2);
  assert.ok(names.some((name) => !name.startsWith('nightly-2099')), names.join());
});

test('settings that cannot be right are refused', () => {
  const s = shop();
  assert.equal(s.run(['once'], { BACKUP_KEEP: '0' }).status, 2);
  assert.equal(s.run(['once'], { BACKUP_TIME: '25:00' }).status, 2);
});

/** self-host.sh against a Docker that runs the database tools here instead of in a container. */
function install(settings = '') {
  const root = mkdtempSync(join(tmpdir(), 'shop-install-'));
  const home = join(root, 'linearbits');
  mkdirSync(home);
  writeFileSync(
    join(home, '.env'),
    `COMPOSE_PROJECT_NAME=shop\nAPP_PORT=8080\nLINEARBITS_IMAGE=shop:1\nTZ=Asia/Kuwait\n${settings}`,
  );
  const fake = tools(root);
  executable(
    join(fake.bin, 'docker'),
    `printf 'docker profiles=%s folder=%s tz=%s\\n' "$COMPOSE_PROFILES" "$BACKUP_FOLDER" "$TZ" >> ${JSON.stringify(fake.log)}
while [ $# -gt 0 ]; do case "$1" in
  exec) shift; [ "$1" = -T ] && shift; service="$1"; shift
    if [ "$service" = backup ]; then exit 1; fi
    if [ "$1" = printenv ]; then echo shop; exit; fi
    exec "$@" ;;
  run) case "$*" in *'--entrypoint tar'*) exec tar -C ${JSON.stringify(here)} -cf - self-host.sh ;; esac; exit ;;
  up | restart) echo "$*" >> ${JSON.stringify(fake.log)}; exit ;;
esac; shift; done\n`,
  );
  executable(join(fake.bin, 'curl'), `echo '{"ok":true}'\n`);
  const run = (...args) =>
    spawnSync('bash', [join(here, 'self-host.sh'), ...args], {
      encoding: 'utf8',
      timeout: 60_000,
      env: { PATH: `${fake.bin}:${process.env.PATH}`, HOME: root, SELF_HOST_DIR: home },
    });
  return { ...fake, root, home, run };
}

test('up turns the nightly backup on, in the folder the owner chose', () => {
  const s = install();
  const result = s.run('up');
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(join(s.home, 'backups', MARKER)));
  assert.match(s.calls(), new RegExp(`profiles=backup folder=${s.home}/backups tz=Asia/Kuwait`));
  assert.match(s.calls(), /restart backup/);

  const usb = install(`BACKUP_FOLDER=${tmpdir()}/no-such-disk/shop\n`).run('up');
  assert.equal(usb.status, 1);
  assert.match(usb.stderr, /Plug the disk in/);

  const off = install('BACKUP_TIME=off\nCOMPOSE_PROFILES=piston\n');
  assert.equal(off.run('up').status, 0);
  assert.match(off.calls(), /profiles=piston /);
  assert.doesNotMatch(off.calls(), /restart backup/);
});

test('the empty mount point of a disk that is not plugged in is not taken for the backup folder', () => {
  const disk = mkdtempSync(join(tmpdir(), 'shop-disk-'));
  const s = install(`BACKUP_FOLDER=${disk}/shop\n`);
  assert.equal(s.run('up').status, 0);
  rmSync(join(disk, 'shop'), { recursive: true });
  for (const command of ['up', 'backup']) {
    const result = s.run(command);
    assert.equal(result.status, 1, command);
    assert.match(result.stderr, /plug the disk in/i);
    assert.deepEqual(readdirSync(disk), []);
  }
});

test('a backup by hand is read back and recorded too', () => {
  const s = install();
  const result = s.run('backup');
  assert.equal(result.status, 0, result.stderr);
  const [name] = readdirSync(join(s.home, 'backups'));
  assert.match(name, /^\d{8}-\d{6}$/);
  const calls = s.calls();
  assert.match(calls, /pg_restore -U shop -d verify_/);
  assert.match(calls, /INSERT INTO backup_runs[\s\S]*'manual'/);
  assert.match(calls, /dropdb -U shop --if-exists verify_/);
});
