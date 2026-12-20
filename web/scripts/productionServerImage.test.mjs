// The runtime image ships the server by copying files and directories out of
// scripts/ by name. A module that one of them imports but no COPY ships makes
// the container die at boot with ERR_MODULE_NOT_FOUND, after the build passed.
// This walks every relative import reachable from the server entry points and
// asserts the Dockerfile's runtime stage puts each one where it is imported.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SHUTDOWN_GRACE_MS } from './productionServer.mjs';

const SCRIPTS = dirname(fileURLToPath(import.meta.url));
const ENTRY_POINTS = ['productionServer.mjs', 'judgeServer.mjs'];
const BUILD_SCRIPTS = '/app/web/scripts/';

/** Static and literal dynamic relative specifiers in one module's source. */
function relativeImports(source) {
  const specifiers = new Set();
  const patterns = [
    /\bimport\s+(?:[^'"]*?\s+from\s+)?['"](\.{1,2}\/[^'"]+)['"]/g,
    /\bexport\s+[^'"]*?\s+from\s+['"](\.{1,2}\/[^'"]+)['"]/g,
    /\bimport\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const [, specifier] of source.matchAll(pattern)) specifiers.add(specifier);
  }
  return [...specifiers];
}

/** Every module (relative to scripts/) the entry points load, entries included. */
function moduleClosure() {
  const seen = new Set();
  const pending = [...ENTRY_POINTS];
  while (pending.length > 0) {
    const file = pending.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(join(SCRIPTS, file), 'utf8');
    for (const specifier of relativeImports(source)) {
      const target = relative(SCRIPTS, resolve(SCRIPTS, dirname(file), specifier));
      // The judge reads its generated artifacts from outside scripts/; those are
      // data files with their own COPY and `test -s` checks, not modules.
      if (target.startsWith('..')) continue;
      pending.push(target.split('\\').join('/'));
    }
  }
  return [...seen].sort();
}

/** `[source under scripts/, destination]` for each runtime-stage COPY from the build stage. */
function shippedScripts(dockerfile) {
  const runtime = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
  const copies = [];
  for (const [, source, destination] of runtime.matchAll(
    /^COPY --from=learn-build(?:\s+--\S+)*\s+(\S+)\s+(\S+)\s*$/gm,
  )) {
    if (!source.startsWith(BUILD_SCRIPTS)) continue;
    copies.push([source.slice(BUILD_SCRIPTS.length), posix.normalize(destination)]);
  }
  return copies;
}

/** Where a module under scripts/ lands in the image's /app, or null when nothing ships it. */
function imagePath(module, copies) {
  for (const [source, destination] of copies) {
    if (module === source) return destination;
    if (module.startsWith(`${source}/`)) {
      return posix.join(destination, module.slice(source.length + 1));
    }
  }
  return null;
}

describe('production server image contents', () => {
  const dockerfile = readFileSync(join(SCRIPTS, '../../Dockerfile'), 'utf8');
  const copies = shippedScripts(dockerfile);
  const modules = moduleClosure();

  it('finds the split server modules through the entry points', () => {
    assert.ok(modules.includes('production-server/runner.mjs'), modules.join(', '));
    assert.ok(modules.includes('production-server/shared.mjs'), modules.join(', '));
    assert.ok(modules.includes('production-server/clientIp.mjs'), modules.join(', '));
  });

  it('copies every module the server imports, at the same relative path', () => {
    for (const module of modules) {
      const shipped = imagePath(module, copies);
      assert.ok(shipped, `${module} is imported by the server but no Dockerfile COPY ships it`);
      // Imports resolve against the importing file, so the image has to keep
      // scripts/'s layout: productionServer.mjs at /app, the rest beside it.
      assert.equal(shipped, module, `${module} lands at ${shipped} in the image`);
    }
  });

  it('ships the server directory whole rather than file by file', () => {
    assert.ok(
      copies.some(([source]) => source === 'production-server'),
      'COPY scripts/production-server as a directory so a new module cannot be forgotten',
    );
  });

  it('installs the static server from its lockfile', () => {
    const runtime = dockerfile.slice(dockerfile.lastIndexOf('\nFROM '));
    const { dependencies } = JSON.parse(
      readFileSync(join(SCRIPTS, 'static-server/package.json'), 'utf8'),
    );
    const lock = JSON.parse(readFileSync(join(SCRIPTS, 'static-server/package-lock.json'), 'utf8'));
    assert.equal(lock.packages['node_modules/serve'].version, dependencies.serve);
    assert.match(runtime, /npm ci --prefix \/opt\/static-server/);
    assert.doesNotMatch(runtime, /npm (?:install|i)\b/);
  });
});

describe('docker compose stop budget', () => {
  it('outlasts the edge drain followed by the Go server shutdown', () => {
    const compose = readFileSync(join(SCRIPTS, '../../docker-compose.yml'), 'utf8');
    const main = readFileSync(join(SCRIPTS, '../../backend/cmd/server/main.go'), 'utf8');
    const app = compose.slice(compose.indexOf('\n  app:'));
    const grace = Number(app.match(/^ {4}stop_grace_period: (\d+)s$/m)?.[1]) * 1_000;
    const backend = Number(main.match(/\bshutdownBudget\s*= (\d+) \* time\.Second/)?.[1]) * 1_000;
    assert.ok(
      grace >= SHUTDOWN_GRACE_MS + backend,
      `stop_grace_period ${grace} ms is under ${SHUTDOWN_GRACE_MS} + ${backend} ms`,
    );
  });
});
