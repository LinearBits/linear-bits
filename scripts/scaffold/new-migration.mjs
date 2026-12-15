#!/usr/bin/env node
/**
 * Scaffold a conflict-free timestamped PostgreSQL migration under backend/db/migrations/.
 *
 * Usage:
 *   npm run new-migration -- <lower_snake_case_name> [--dry-run]
 */
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const migrationsDir = join(repoRoot, 'backend/db/migrations');

export function formatMigrationTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
  ].join('');
}

const isMain =
  import.meta.main ??
  (Boolean(process.argv[1]) &&
    realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)));

if (isMain) {
  const usage = 'Usage: npm run new-migration -- <lower_snake_case_name> [--dry-run]';
  let values;
  let positionals;
  try {
    ({ values, positionals } = parseArgs({
      allowPositionals: true,
      options: { 'dry-run': { type: 'boolean' } },
    }));
  } catch (error) {
    console.error(error.message);
    console.error(usage);
    process.exit(1);
  }
  const dryRun = values['dry-run'] ?? false;
  const name = positionals[0] ?? '';

  if (positionals.length !== 1 || !/^[a-z][a-z0-9_]*$/.test(name)) {
    console.error(usage);
    process.exit(1);
  }

  const stamp = formatMigrationTimestamp();
  const filename = `${stamp}_${name}.sql`;
  const sql = `-- Migration: ${filename}\n-- Created by \`npm run new-migration -- ${name}\`\n\n-- Write idempotent PostgreSQL DDL/DML below (avoid explicit BEGIN/COMMIT).\n`;

  if (dryRun) {
    console.log(`# (dry run) would create backend/db/migrations/${filename}\n`);
    console.log(sql);
  } else {
    const target = join(migrationsDir, filename);
    if (existsSync(target)) {
      console.error(`Migration already exists: ${target}`);
      process.exit(1);
    }
    mkdirSync(migrationsDir, { recursive: true });
    writeFileSync(target, sql, { flag: 'wx' });
    console.log(`✓ created backend/db/migrations/${filename}`);
  }
}
