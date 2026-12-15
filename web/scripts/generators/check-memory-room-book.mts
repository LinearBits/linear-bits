/**
 * Re-export or byte-check the embedded Memory Room book.
 *
 *   Run:   `npm run export-memory-room-book`  -> writes memory_room_book.json
 *   Check: `npm run check-memory-room-book`   -> fails (exit 1) if stale
 *
 * The Go room GET embeds `internal/domains/learning/learning/memory_room_book.json` and refuses
 * a digest that does not match `MemoryRoomSeedSourceDigest`. Regenerating the
 * SQL seed without this book is how `/api/learn/memory-rooms/*` started 503ing.
 * The exporter lives next to the embed; this wrapper points it at Learn and
 * skips when LINEAR_PAD_BACKEND_ROOT points at a missing tree.
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const learnRoot = join(here, '../..');
const monorepoRoot = join(here, '../../..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(monorepoRoot, 'backend');
const exporter = join(backendRoot, 'scripts/export-memory-room-book.mjs');

if (!existsSync(exporter)) {
  console.error(`✗ Learn API backend exporter not found at ${exporter}.`);
  process.exit(1);
}

const check = process.argv.includes('--check');
const result = spawnSync(
  process.execPath,
  [exporter, '--learn-root', learnRoot, ...(check ? ['--check'] : [])],
  { stdio: 'inherit' },
);
process.exit(result.status ?? 1);
