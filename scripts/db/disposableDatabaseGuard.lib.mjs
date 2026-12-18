import { isIP } from 'node:net';

const disposableDatabaseNames = new Set([
  'linear_learn_audit',
  'linear_learn_audit_integration',
  'linear_learn_audit_test',
]);

function decodeUrlPart(value, label) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new Error(`TEST_DATABASE_URL has an invalid ${label}`);
  }
}

export function parseDisposableTestDatabaseUrl(raw) {
  if (!raw) throw new Error('TEST_DATABASE_URL is required');
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('TEST_DATABASE_URL must be a valid PostgreSQL URL');
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    throw new Error('TEST_DATABASE_URL must use postgres:// or postgresql://');
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  if (!((isIP(hostname) === 4 && hostname.startsWith('127.')) || hostname === '::1')) {
    throw new Error('TEST_DATABASE_URL must use a literal loopback address');
  }
  if (!url.username) throw new Error('TEST_DATABASE_URL must include a database user');
  if (url.hash) throw new Error('TEST_DATABASE_URL must not include a fragment');
  for (const key of url.searchParams.keys()) {
    if (key !== 'sslmode') {
      throw new Error(`TEST_DATABASE_URL query parameter ${key} is not allowed`);
    }
  }
  const path = url.pathname.replace(/^\//, '');
  if (!path || path.includes('/')) {
    throw new Error('TEST_DATABASE_URL must name exactly one database');
  }
  const database = decodeUrlPart(path, 'database name');
  if (!disposableDatabaseNames.has(database)) {
    throw new Error('TEST_DATABASE_URL database name must be a Linear Learn audit database');
  }
  const port = url.port || '5432';
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    throw new Error('TEST_DATABASE_URL has an invalid port');
  }
  return {
    database,
    host: hostname,
    password: decodeUrlPart(url.password, 'password'),
    port,
    sslmode: url.searchParams.get('sslmode') || 'prefer',
    user: decodeUrlPart(url.username, 'user'),
  };
}

export function assertServerDatabaseName(output, expectedDatabase) {
  const names = String(output)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (names.length !== 1 || names[0] !== expectedDatabase) {
    throw new Error('server-side current_database() did not match the disposable database name');
  }
  if (!disposableDatabaseNames.has(names[0])) {
    throw new Error('server-side database name must be a Linear Learn audit database');
  }
  return names[0];
}
