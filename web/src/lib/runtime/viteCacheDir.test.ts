import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { viteCacheDir } from '../../../scripts/viteCacheDir.mts';

const ROOT = '/work/linear-bits/web';
const BIN = `${ROOT}/node_modules/.bin`;
const cacheFor = (args: string[], port = 4321, root = ROOT) =>
  viteCacheDir(root, port, ['node', ...args]);
const DEV = cacheFor([`${BIN}/vite`]);

describe('viteCacheDir keeps a running dev server cache private', () => {
  it('gives every spelling of the dev command the same directory', () => {
    expect(path.dirname(DEV)).toBe(`${ROOT}/node_modules/.vite`);
    expect(path.basename(DEV)).toMatch(/^dev-4321-[0-9a-f]{8}$/);
    for (const args of [['dev'], ['serve'], ['--host'], ['--port', '4321']]) {
      expect(cacheFor([`${BIN}/vite`, ...args]), args.join(' ')).toBe(DEV);
    }
    expect(cacheFor([`${ROOT}/node_modules/vite/bin/vite.js`])).toBe(DEV);
  });

  it('keeps every other process that loads the config out of it', () => {
    const others = [
      [`${BIN}/vitest`, 'run'],
      [`${BIN}/vite-node`, 'scripts/x.mts'],
      [`${BIN}/vite`, 'build'],
      [`${BIN}/vite`, 'preview'],
      [`${BIN}/vite`, 'optimize'],
      ['/tmp/one-off-script.mjs'],
      [],
    ];
    for (const args of others) {
      expect(path.basename(cacheFor(args)), args.join(' ')).toMatch(/^tool-4321-/);
    }
  });

  it('separates side ports and clones that symlink node_modules', () => {
    expect(cacheFor([`${BIN}/vite`], 4431)).not.toBe(DEV);
    const clone = cacheFor([`${BIN}/vite`], 4321, '/tmp/clone/web');
    expect(path.basename(clone)).not.toBe(path.basename(DEV));
  });
});
