import { createHash } from 'node:crypto';
import path from 'node:path';

/** `vite <command>` runs that load the config but are not a dev server. */
const NOT_DEV_SERVER = ['build', 'optimize', 'preview'];

/** True only for `vite`, `vite dev` and `vite serve`; false for Vitest, vite-node and scripts. */
function isDevServerCli(argv: readonly string[]): boolean {
  const program = path.basename(argv[1] ?? '');
  if (program !== 'vite' && program !== 'vite.js') return false;
  return NOT_DEV_SERVER.indexOf(argv[2] ?? '') === -1;
}

/**
 * Vite's `cacheDir` (vite.config.ts), kept private to one dev server.
 *
 * Vite deletes `<cacheDir>/deps` whenever it starts with a config hash that differs
 * from the one stored there, even while another process is serving from it. The running
 * server then answers `504 (Outdated Optimize Dep)` for every chunk that is gone, and
 * lazy routes fail with "Failed to fetch dynamically imported module" until it restarts.
 *
 * So the directory name carries everything that lets two processes disagree:
 * - who asked: scripts that load this config with their own options get `tool-`;
 * - the listen port, for a second dev server on a side port;
 * - the checkout, because a clone may symlink `node_modules` to this one.
 */
export function viteCacheDir(webRoot: string, port: number, argv: readonly string[]): string {
  const owner = isDevServerCli(argv) ? 'dev' : 'tool';
  const checkout = createHash('sha256').update(webRoot).digest('hex').slice(0, 8);
  return path.join(webRoot, 'node_modules', '.vite', `${owner}-${port}-${checkout}`);
}
