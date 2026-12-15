import { realpathSync } from 'node:fs';

/**
 * Vite's own default `server.fs.deny`, restated because Vite merges config arrays
 * by REPLACING its defaults rather than extending them: giving `deny` one new glob
 * would silently drop `.env` and the key globs. This is the list of the pinned
 * Vite 8.1.x; recheck it when upgrading Vite.
 */
const VITE_DEFAULT_FS_DENY: string[] = [
  '.env',
  '.env.*',
  '*.{crt,pem,key,p12,pfx,cer,der}',
  '.npmrc',
  '.yarnrc.yml',
  '**/.git/**',
];

/** Escape picomatch metacharacters so a directory name is matched literally. */
const globLiteral = (value: string) => value.replace(/[\\*?[\]{}()!+@|]/g, '\\$&');

/**
 * `server.fs.deny` for the Vite dev server (vite.config.ts): Vite's defaults plus
 * every `.local` directory under the roots the server may serve from.
 *
 * `fs.allow` is the whole repo, and with VITE_LAN_DEV=1 the server listens on every
 * interface, so anything under it that is not denied is readable from the LAN as
 * `/@fs/<path>`. The repo's `.local/` holds the Linode API token, the runner
 * bearer and session secret (`piston-linode/state.env`) and pre-deploy database
 * snapshots, none of which a default glob covers.
 *
 * Vite matches these globs against the ABSOLUTE file path, so a bare `**\/.local/**`
 * would also match a checkout that merely lives somewhere under a `.local` directory
 * (`~/.local/share/...`) and refuse every file of it. Each pattern is therefore
 * anchored at an allowed root, written literally, and given for its realpath as
 * well as the path it was configured with.
 *
 * @param roots Directories `fs.allow` opens, e.g. the repo root and the animation packages.
 */
export function viteFsDeny(roots: readonly string[]): string[] {
  const directories: string[] = [];
  const add = (directory: string) => {
    const trimmed = directory.replace(/\/+$/, '');
    if (trimmed && directories.indexOf(trimmed) === -1) directories.push(trimmed);
  };
  roots.forEach((root) => {
    add(root);
    try {
      add(realpathSync(root));
    } catch {
      // Not on disk: only the path as written can ever be requested.
    }
  });
  return VITE_DEFAULT_FS_DENY.concat(
    directories.map((directory) => `${globLiteral(directory)}/**/.local/**`),
  );
}
