#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import {
  assertServerDatabaseName,
  parseDisposableTestDatabaseUrl,
} from './disposableDatabaseGuard.lib.mjs';

try {
  const connection = parseDisposableTestDatabaseUrl(process.env.TEST_DATABASE_URL);
  let probe;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    probe = spawnSync(
      'psql',
      [
        '-X',
        '--no-psqlrc',
        '--no-password',
        '--tuples-only',
        '--no-align',
        '--quiet',
        '--set=ON_ERROR_STOP=1',
        `--host=${connection.host}`,
        `--port=${connection.port}`,
        `--username=${connection.user}`,
        `--dbname=${connection.database}`,
        '--command=SELECT current_database()',
      ],
      {
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH,
          PGPASSWORD: connection.password,
          PGCONNECT_TIMEOUT: '5',
          PGSSLMODE: connection.sslmode,
        },
        maxBuffer: 1024 * 1024,
      },
    );
    if (!probe.error && probe.status === 0) break;
    if (probe.error?.code === 'ENOENT' || attempt === 9) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (probe.error?.code === 'ENOENT') {
    throw new Error('psql is required to verify the disposable database');
  }
  if (probe.error || probe.status !== 0) {
    throw new Error('could not verify the disposable database server-side');
  }
  const database = assertServerDatabaseName(probe.stdout, connection.database);
  console.log(`[ok] verified disposable integration database ${database} on loopback`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
