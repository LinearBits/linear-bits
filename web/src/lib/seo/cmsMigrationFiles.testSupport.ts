import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MigrationFile } from './cmsPagesFromMigrations';

const MODULE_ORDER = [
  'base',
  'identity',
  'platform',
  'erp',
  'billing',
  'learn',
  'jobs',
  'collab',
  'video',
] as const;

/** Reads modular SQL migration files in canonical module apply order for test verification. */
export function readModularMigrations(migrationsDir: string): MigrationFile[] {
  const out: MigrationFile[] = [];
  for (const mod of MODULE_ORDER) {
    const modDir = join(migrationsDir, mod);
    if (!existsSync(modDir)) continue;
    const names = readdirSync(modDir)
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort(
        (a, b) => Number(a.split('_', 1)[0]) - Number(b.split('_', 1)[0]) || a.localeCompare(b),
      );
    for (const name of names) {
      out.push({ name: `${mod}/${name}`, sql: readFileSync(join(modDir, name), 'utf8') });
    }
  }
  return out;
}
