import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, type ViteDevServer } from 'vite';
import { viteFsDeny } from '../../../scripts/viteFsDeny.mts';

/**
 * Guards the symlink → realpath allowlist for the animation packages.
 * In `--local` dependency mode `node_modules/@linear-anim/*` are symlinks into
 * the sibling `linear-asset` checkout, and Vite serves dynamic imports via the
 * realpath. Without a realpath entry in `web/vite.config.ts`
 * `server.fs.allow`, Vite 403s dynamic prep/imported group imports as `@fs/...`.
 */
describe('vite server.fs.allow covers the animation package realpaths', () => {
  it('resolves each package through node_modules, in either dependency mode', () => {
    const learnRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    for (const pkg of ['runtime', 'animations']) {
      const linked = path.resolve(learnRoot, `../node_modules/@linear-anim/${pkg}`);
      expect(existsSync(linked)).toBe(true);
      // Whether it is a published directory or a symlink to the sibling, the
      // sources the aliases point at must be there.
      expect(existsSync(path.join(realpathSync(linked), 'src'))).toBe(true);
    }
  });

  it('allowlists both the link path and its realpath', () => {
    const learnRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    const config = readFileSync(path.join(learnRoot, 'vite.config.ts'), 'utf8');
    expect(config).toMatch(/allow:\s*\[here,\s*repoRoot,\s*\.\.\.ANIM_FS_ALLOW\]/);
    expect(config).toMatch(/\[linked, resolveExisting\(linked\)\]\.forEach/);
  });
});

/**
 * `VITE_LAN_DEV=1` binds the dev server to every interface, and `fs.allow`
 * includes the whole repo, so anything under it that Vite does not deny is
 * readable from the LAN as `/@fs/<path>`. The repo's `.local/` holds the Linode
 * API token, the runner bearer and session secret (`piston-linode/state.env`) and
 * pre-deploy database snapshots, and no default glob covers it.
 */
describe('vite server.fs.deny keeps local secrets off the dev server', () => {
  const files: Record<string, string> = {
    'src/ok.txt': 'public source',
    '.env': 'A=1',
    '.env.local': 'B=2',
    '.npmrc': '//registry:_authToken=x',
    'certs/server.pem': 'pem',
    '.git/config': '[core]',
    '.local/linode.token': 'not-a-real-token',
    '.local/piston-linode/state.env': 'CODE_RUNNER_AUTH_TOKEN=not-a-real-secret',
    '.local/db-snapshots/dump.sql': 'not a real dump',
    'packages/app/.local/notes.txt': 'nested local state',
  };
  // Hostile on purpose: the checkout sits under a `.local` directory (as it would in
  // ~/.local/share/...) and its own name holds glob metacharacters, and it is reached
  // through a symlink as well as its real path.
  let base = '';
  let real = '';
  let link = '';
  let server: ViteDevServer | undefined;

  beforeAll(() => {
    base = realpathSync(mkdtempSync(path.join(tmpdir(), 'vite-fs-deny-')));
    real = path.join(base, '.local', 'work', 'proj (copy) [1] {a,b}');
    link = path.join(base, 'linked');
    for (const [relative, content] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(real, relative)), { recursive: true });
      writeFileSync(path.join(real, relative), content);
    }
    symlinkSync(real, link);
  });
  afterAll(async () => {
    await server?.close();
    rmSync(base, { recursive: true, force: true });
  });

  it('refuses every denied path and still serves ordinary files', async () => {
    server = await createServer({
      root: real,
      configFile: false,
      logLevel: 'silent',
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { host: '127.0.0.1', port: 0, fs: { allow: [real, link], deny: viteFsDeny([link]) } },
    });
    await server.listen();
    const address = server.httpServer?.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const statusOf = async (directory: string, relative: string) => {
      // encodeURI, not encodeURIComponent: Vite decodes with decodeURI, which leaves %2C alone.
      const encoded = encodeURI(`${directory}/${relative}`);
      return (await fetch(`http://127.0.0.1:${port}/@fs${encoded}`)).status;
    };

    for (const directory of [real, link]) {
      expect(await statusOf(directory, 'src/ok.txt'), directory).toBe(200);
      for (const relative of Object.keys(files).filter((name) => name !== 'src/ok.txt')) {
        expect(await statusOf(directory, relative), `${directory} ${relative}`).toBe(403);
      }
    }
  });

  it('is the list vite.config.ts hands to the server', () => {
    const learnRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    const config = readFileSync(path.join(learnRoot, 'vite.config.ts'), 'utf8');
    expect(config).toMatch(
      /allow:\s*\[here,\s*repoRoot,\s*\.\.\.ANIM_FS_ALLOW\],\s*deny:\s*viteFsDeny\(\[repoRoot,\s*\.\.\.ANIM_FS_ALLOW\]\),/,
    );
  });
});
