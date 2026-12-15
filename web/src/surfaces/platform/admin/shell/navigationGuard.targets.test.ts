import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { adminModules } from './adminRegistry';

/**
 * `GuardedLink` wraps react-router's `<Link>`, and the console mounts its router
 * with `basename={getAdminUrl()}` (`/admin`). An absolute `to="/verify/x"` therefore
 * resolves to `/admin/verify/x`, matches no console route, and falls into the
 * catch-all that redirects to the launcher with "That admin page does not exist."
 *
 * The credential panel's "Verify view" shipped that way, so an operator had no
 * way to see what a holder sees before revoking a credential. Anything outside
 * the console's own route space must be a plain anchor to `publicAppUrl()`.
 */
const ADMIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function tsxFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) return tsxFiles(full);
    return entry.endsWith('.tsx') && !entry.includes('.test.') ? [full] : [];
  });
}

describe('GuardedLink targets', () => {
  it('never points at a path the console router cannot resolve', () => {
    const known = new Set([
      '/admin',
      ...adminModules.map((module) => `/admin/${module.path}`),
      '/admin/overview',
    ]);
    const offenders: string[] = [];
    for (const file of tsxFiles(ADMIN_ROOT)) {
      const source = readFileSync(file, 'utf8');
      for (const [, target] of source.matchAll(
        /<GuardedLink[^>]*?\sto=["'`](\/[^"'`{}]*)["'`]/gs,
      )) {
        const clean = target!.split(/[?#]/)[0] ?? '';
        const parts = clean.split('/').filter(Boolean);
        const top = parts.length <= 1 ? `/${parts[0] ?? ''}` : `/${parts[0]}/${parts[1]}`;
        if (!known.has(top))
          offenders.push(`${file.replace(ADMIN_ROOT, 'src/surfaces/platform/admin')} → ${target}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
