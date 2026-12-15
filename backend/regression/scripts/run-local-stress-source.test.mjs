import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('./run-local-stress.sh', import.meta.url), 'utf8');

test('isolated stress child receives the configured Hocuspocus URL', () => {
  assert.match(source, /hocuspocus_url="\$\{STRESS_HOCUSPOCUS_URL:-\}"/);
  assert.match(source, /STRESS_HOCUSPOCUS_URL="\$\{hocuspocus_url\}"/);
});

test('isolated stress child receives PostgreSQL password-file configuration', () => {
  const childEnvironment = source.slice(source.indexOf('set +e'));
  assert.match(childEnvironment, /PGPASSFILE="\$\{PGPASSFILE:-\}"/);
});

test('isolated stress server requires ERP and receives a generated JWT secret', () => {
  const serverEnvironment = source.slice(source.indexOf('base_url='), source.indexOf('server_pid=$!'));
  assert.match(source, /erp_jwt_secret="\$\(openssl rand -hex 32\)"/);
  assert.match(serverEnvironment, /ERP_ENABLED="true"/);
  assert.match(serverEnvironment, /JWT_SECRET="\$\{erp_jwt_secret\}"/);
});
