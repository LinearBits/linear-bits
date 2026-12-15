import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = dirname(scriptsDir);
const script = join(scriptsDir, 'check-docs.mjs');

// The gate's own list, read back the way it is spelled, so this file cannot
// drift from it.
function canonicalDocuments() {
  const block = /const canonical = \[([\s\S]*?)\];/.exec(readFileSync(script, 'utf8'));
  assert.ok(block, 'canonical is not declared in check-docs.mjs');
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

// Linux is case-sensitive, so there a document spelled in the wrong case is just
// missing and existsSync() is already exact. macOS and Windows answer true for
// docs/architecture.md when only docs/ARCHITECTURE.md exists, which is how the
// gate stayed green on laptops while the list named a file git never tracked.
// This preload makes existsSync() answer that way here too, so the case-exact
// path is exercised on every platform. readdirSync() keeps returning the real
// on-disk names, exactly as it does on those filesystems.
const caseInsensitiveExistsSync = `
const fs = require('node:fs');
const path = require('node:path');
const exact = fs.existsSync;
fs.existsSync = (target) => {
  if (exact(target)) return true;
  const resolved = path.resolve(String(target));
  const parent = path.dirname(resolved);
  if (parent === resolved || !fs.existsSync(parent)) return false;
  const wanted = path.basename(resolved).toLowerCase();
  return fs.readdirSync(parent).some((name) => name.toLowerCase() === wanted);
};
require('node:module').syncBuiltinESMExports();
`;

// The gate derives its root from its own parent directory and lists files with
// `git ls-files`, so a sandbox holds a copy of the script inside a fresh repo.
function runGate(
  documents,
  { caseInsensitive = false, sourceExport = false, sparsePreviewLink, documentBodies = {} } = {},
) {
  const sandbox = mkdtempSync(join(tmpdir(), 'check-docs-'));
  try {
    mkdirSync(join(sandbox, 'scripts'), { recursive: true });
    mkdirSync(join(sandbox, 'packages', 'shared', 'src', 'assets'), { recursive: true });
    cpSync(script, join(sandbox, 'scripts', 'check-docs.mjs'));
    writeFileSync(
      join(sandbox, 'packages', 'shared', 'src', 'assets', 'catalog-manifest.json'),
      '{"assets":{}}\n',
    );
    const mergedBodies = {
      'catalog/designed/library.md': '\n![Render](example.png)\n',
      'node_modules/vendor/README.md': '\n[Vendor link](missing.md)\n',
      ...documentBodies,
    };
    const previewDir = 'web/public/assets/memory-scene-previews';
    if (sparsePreviewLink)
      mergedBodies['README.md'] = `\n![Room preview](${previewDir}/${sparsePreviewLink})\n`;
    for (const document of documents) {
      mkdirSync(dirname(join(sandbox, document)), { recursive: true });
      const body = mergedBodies[document] ?? '';
      writeFileSync(join(sandbox, document), `# ${document}\n${body}`);
    }
    writeFileSync(join(sandbox, '.gitignore'), 'catalog/designed/**/*.png\nnode_modules/\n');
    if (!sourceExport) {
      const git = spawnSync('git', ['init', '--quiet'], { cwd: sandbox, encoding: 'utf8' });
      assert.equal(git.status, 0, git.stderr);
      if (sparsePreviewLink) {
        const preview = `${previewDir}/Preview.webp`;
        mkdirSync(join(sandbox, previewDir), { recursive: true });
        writeFileSync(join(sandbox, preview), 'room art');
        for (const args of [
          ['add', '--', preview],
          ['update-index', '--skip-worktree', '--', preview],
        ]) {
          const result = spawnSync('git', args, { cwd: sandbox, encoding: 'utf8' });
          assert.equal(result.status, 0, result.stderr);
        }
        unlinkSync(join(sandbox, preview));
        rmSync(join(sandbox, previewDir), { recursive: true });
      }
    }

    const args = [];
    if (caseInsensitive) {
      writeFileSync(join(sandbox, 'case-insensitive-fs.cjs'), caseInsensitiveExistsSync);
      args.push('--require', join(sandbox, 'case-insensitive-fs.cjs'));
    }
    args.push(join(sandbox, 'scripts', 'check-docs.mjs'));
    if (sourceExport) args.push('--source-export');
    return spawnSync(process.execPath, args, { cwd: sandbox, encoding: 'utf8' });
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
}

test('checks archive links and honors ignore rules without a Git checkout', () => {
  const canonical = canonicalDocuments();
  const result = runGate(
    [...canonical, 'catalog/designed/library.md', 'node_modules/vendor/README.md'],
    { sourceExport: true },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`\\b${canonical.length + 1} documentation files\\.`));
});

test('sparse artwork links require an exact tracked filename', () => {
  const canonical = canonicalDocuments();
  const exact = runGate(canonical, {
    sparsePreviewLink: 'Preview.webp',
    documentBodies: {
      'docs/RELEASE_CHECKLIST.md':
        '\nKeep `web/public/assets/memory-scene-previews/` in source exports.\n',
    },
  });
  assert.equal(exact.status, 0, exact.stderr);

  const wrongCase = runGate(canonical, { sparsePreviewLink: 'preview.webp' });
  assert.equal(wrongCase.status, 1, wrongCase.stdout);
  assert.match(wrongCase.stderr, /missing local link target/);
});

// The same document, spelled so that it differs only by case.
function wrongCase(document) {
  const name = basename(document);
  const flipped = name === name.toLowerCase() ? name.toUpperCase() : name.toLowerCase();
  return join(dirname(document), flipped);
}

test('every canonical document is named exactly as it is spelled on disk', () => {
  for (const document of canonicalDocuments()) {
    const entries = readdirSync(join(repoRoot, dirname(document)));
    assert.ok(
      entries.includes(basename(document)),
      `${document} is listed in check-docs.mjs but ${dirname(document)}/ holds no file with that exact name`,
    );
  }
});

test('a tree with every canonical document spelled exactly passes', () => {
  const canonical = canonicalDocuments();

  for (const caseInsensitive of [false, true]) {
    const result = runGate(canonical, { caseInsensitive });

    assert.equal(result.status, 0, `caseInsensitive=${caseInsensitive}: ${result.stderr}`);
    assert.match(result.stdout, /Documentation check passed/);
  }
});

test('a missing canonical document is rejected by name', () => {
  const canonical = canonicalDocuments();
  const missing = 'docs/BUILD.md';
  assert.ok(canonical.includes(missing), `${missing} is not canonical any more; pick another`);

  const result = runGate(canonical.filter((document) => document !== missing));

  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing canonical document: docs\/BUILD\.md/);
});

test('a canonical document spelled in the wrong case is rejected where the filesystem ignores case', () => {
  const canonical = canonicalDocuments();

  for (const listed of canonical) {
    const result = runGate(
      canonical.map((document) => (document === listed ? wrongCase(document) : document)),
      { caseInsensitive: true },
    );

    assert.equal(result.status, 1, `${wrongCase(listed)} was accepted for ${listed}`);
    assert.match(
      result.stderr,
      new RegExp(
        `canonical document ${listed.replaceAll('.', '\\.')} does not match the file's case`,
      ),
    );
  }
});

test('a canonical document spelled in the wrong case is rejected on a case-sensitive filesystem', () => {
  const canonical = canonicalDocuments();
  const listed = 'docs/ARCHITECTURE.md';
  assert.ok(canonical.includes(listed), `${listed} is not canonical any more; pick another`);

  const result = runGate(
    canonical.map((document) => (document === listed ? wrongCase(document) : document)),
  );

  assert.equal(result.status, 1);
  assert.match(result.stderr, /canonical document:? docs\/ARCHITECTURE\.md/);
});

test('canonical docs reject missing backtick repo paths while allowing existing paths and placeholders', () => {
  const canonical = canonicalDocuments();
  const valid = runGate(canonical, {
    documentBodies: {
      'README.md':
        '\nRun `scripts/check-docs.mjs` or inspect `web/src/modules/<domain>/<id>/module.ts`.\n',
      'docs/DEVELOPMENT.md':
        '\nCreate `web/.env.local` and build `web/public/downloads/linearbits-capture-extension.zip`.\n',
      'docs/EXTENDING.md':
        '\nGenerate `packages/anim-animations/manifest.json`, `web/src/plugins/_generated/discoveredCurricula.ts`, `web/src/lib/_generated/discoveredPacks.ts`, and `web/src/lib/_generated/packProblemMeta.ts`.\n',
    },
  });
  assert.equal(valid.status, 0, valid.stderr);

  const stale = runGate(canonical, {
    documentBodies: {
      'docs/DEPLOYMENT.md': '\nRemoved script: `scripts/nonexistent-deploy.sh`.\n',
    },
  });
  assert.equal(stale.status, 1);
  assert.match(
    stale.stderr,
    /docs\/DEPLOYMENT\.md: missing backtick repo path scripts\/nonexistent-deploy\.sh/,
  );
});

test('source export mode permits links and backtick paths excluded by .gitattributes export-ignore', () => {
  const canonical = canonicalDocuments();
  const result = runGate([...canonical, '.gitattributes'], {
    sourceExport: true,
    documentBodies: {
      '.gitattributes': '/.railway export-ignore\n/scripts/ship.sh export-ignore\n',
      'docs/DEPLOYMENT.md':
        '\nSee [Railway config](../.railway/railway.ts) and run `scripts/ship.sh` (`scripts/check-docs.mjs` is included).\n',
    },
  });
  // `scripts/check-docs.mjs` exists in the sandbox, while `.railway/railway.ts` and `scripts/ship.sh` are export-ignored.
  assert.equal(result.status, 0, result.stderr);
});
