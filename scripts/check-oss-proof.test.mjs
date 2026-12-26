import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkOssProof, REQUIRED_OSS_FILES } from './check-oss-proof.mjs';
import { sanitizeReportMigration } from './prepare-source-export.mjs';

function makeValidExport(root) {
  for (const file of REQUIRED_OSS_FILES) {
    const abs = join(root, file);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, 'ok\n');
  }
  const migration = 'backend/db/migrations/platform/002_platform_defaults.sql';
  const publicMigration = sanitizeReportMigration(
    readFileSync(new URL(`../${migration}`, import.meta.url)),
  );
  const absolutePath = join(root, migration);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, publicMigration);
  mkdirSync(join(root, 'web/src/shell'), { recursive: true });
  writeFileSync(
    join(root, 'web/src/shell/op.ts'),
    'export const ok = adminEmailAllowedForProfile(profile);\n',
  );
}

test('the export proof runs before npm installs the workspace packages', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'oss-proof-uninstalled-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  makeValidExport(root);
  for (const path of [
    'scripts/check-oss-proof.mjs',
    'scripts/prepare-source-export.mjs',
    'packages/arch-tools/src',
  ]) {
    cpSync(new URL(`../${path}`, import.meta.url), join(root, path), { recursive: true });
  }
  execFileSync(process.execPath, ['scripts/check-oss-proof.mjs', '--source-export'], { cwd: root });
});

test('a mixed-license source export must retain component terms and attribution', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'oss-proof-licenses-'));
  try {
    makeValidExport(sandbox);
    const missing = [
      'LICENSE', 'LICENSE-AGPL', 'NOTICE', 'LICENSE-MAP.md', 'LICENSE-CANVAS.md', 'LICENSE-CONTENT.md', 'COMMERCIAL-LICENSE.md',
      'ATTRIBUTIONS.md', 'TRADEMARKS.md', 'CLA.md', 'web/LICENSE-MAP.md', 'backend/regression/LICENSE-MAP.md',
      'linear-services/hocuspocus/LICENSE', 'linear-services/hocuspocus/LICENSE-CANVAS.md', 'linear-services/hocuspocus/NOTICE',
      'backend/internal/domains/collab/LICENSE', 'web/src/surfaces/collaboration/canvas/LICENSE', 'packages/sdk/LICENSE',
      'web/public/THIRD-PARTY-NOTICES.txt',
    ];
    for (const file of missing) rmSync(join(sandbox, file));
    const errors = checkOssProof(sandbox, { sourceExport: true });
    for (const file of missing) assert.ok(errors.some((error) => error.endsWith(`: ${file}`)), file);
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('passes on a clean synthetic source-export tree', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'oss-proof-clean-'));
  try {
    makeValidExport(sandbox);
    assert.deepEqual(checkOssProof(sandbox, { sourceExport: true }), []);
    writeFileSync(
      join(sandbox, 'backend/db/migrations/platform/002_platform_defaults.sql'),
      '-- unreviewed\n',
    );
    assert.ok(
      checkOssProof(sandbox, { sourceExport: true }).some((error) =>
        error.includes('expected the public migration'),
      ),
    );
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('flags leaked maintainer paths, .env files, and hardcoded @linearbits.com checks', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'oss-proof-dirty-'));
  try {
    makeValidExport(sandbox);
    mkdirSync(join(sandbox, '.railway'), { recursive: true });
    writeFileSync(join(sandbox, '.railway/railway.ts'), '// secret\n');
    writeFileSync(join(sandbox, '.env'), 'SECRET=1\n');
    writeFileSync(
      join(sandbox, 'web/src/shell/bad.ts'),
      "export const bad = email.endsWith('@linearbits.com');\n",
    );

    const errors = checkOssProof(sandbox, { sourceExport: true });
    assert.ok(errors.some((e) => e.includes('.railway')));
    assert.ok(errors.some((e) => e.includes('.env')));
    assert.ok(errors.some((e) => e.includes('hardcoded @linearbits.com')));
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('rejects deployment environment files while allowing configuration templates', (t) => {
  const sandbox = mkdtempSync(join(tmpdir(), 'oss-proof-env-'));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  makeValidExport(sandbox);
  const privateNames = ['.env.production', '.env.development.local', '.env.test', '.ENV.staging'];
  for (const file of [...privateNames, '.env.example', '.env.production.sample', '.env.template']) {
    writeFileSync(join(sandbox, 'web', file), 'SETTING=placeholder\n');
  }
  const errors = checkOssProof(sandbox, { sourceExport: true });
  assert.equal(errors.length, privateNames.length);
  for (const file of privateNames) assert.ok(errors.some((error) => error.endsWith('web/' + file)));
});

test('flags leaked secrets, hardcoded production hosts, and unsafe pull_request_target workflows', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'oss-proof-secrets-'));
  try {
    makeValidExport(sandbox);
    mkdirSync(join(sandbox, 'web/src/lib'), { recursive: true });
    mkdirSync(join(sandbox, '.github/workflows'), { recursive: true });
    writeFileSync(
      join(sandbox, 'web/src/lib/leak.ts'),
      'export const api = "https://my-app.up.railway.app";\nexport const k = "ghp_1234567890abcdefghij123456";\n',
    );
    writeFileSync(
      join(sandbox, '.github/workflows/unsafe.yml'),
      'on: pull_request_target\njobs:\n  x:\n    steps:\n      - uses: actions/checkout@v4\n',
    );
    const errors = checkOssProof(sandbox);
    assert.ok(errors.some((e) => e.includes('up.railway.app host URL')));
    assert.ok(errors.some((e) => e.includes('GitHub personal access token')));
    assert.ok(errors.some((e) => e.includes('unsafe pull_request_target')));
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('flags private maintainer paths in workspace mode while allowing local scratch', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'oss-proof-workspace-'));
  try {
    makeValidExport(sandbox);
    mkdirSync(join(sandbox, '.local/source-release'), { recursive: true });
    writeFileSync(join(sandbox, '.local/source-release/ok.txt'), 'ok\n');
    assert.deepEqual(checkOssProof(sandbox), []);

    mkdirSync(join(sandbox, 'backend/private'), { recursive: true });
    writeFileSync(join(sandbox, 'backend/private/secret.txt'), 'note\n');
    const errors = checkOssProof(sandbox);
    assert.ok(errors.some((e) => e.includes('backend/private')));
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('flags personal identifiers in tests, Cloudflare account IDs, and Railway origins in deploy config', () => {
  const sandbox = mkdtempSync(join(tmpdir(), 'oss-proof-personal-'));
  // Assembled at runtime so this test file does not itself trip the sweep.
  const personalEmail = `${['ahmed', 'amer', 'samir'].join('.')}@linearbits.com`;
  const personalHost = `cdn.${['ahmed', 'amer', 'samir'].join('-')}.workers.dev`;
  try {
    makeValidExport(sandbox);
    mkdirSync(join(sandbox, 'packages/shared/src'), { recursive: true });
    writeFileSync(
      join(sandbox, 'packages/shared/src/owner.test.ts'),
      `const owner = '${personalEmail}';\n`,
    );
    mkdirSync(join(sandbox, 'web/scripts/lib'), { recursive: true });
    writeFileSync(
      join(sandbox, 'web/scripts/lib/qa.mjs'),
      `export const origins = ['https://${personalHost}', 'https://qa-hub.up.railway.app'];\n`,
    );
    mkdirSync(join(sandbox, 'linear-services/workers/cdn'), { recursive: true });
    writeFileSync(
      join(sandbox, 'linear-services/workers/cdn/wrangler.toml'),
      `name = "cdn"\naccount_id = "${'0123456789abcdef'.repeat(2)}"\n[vars]\nHUB = "https://hub-3554.up.railway.app"\n`,
    );
    writeFileSync(join(sandbox, 'backend/.env'), `SMTP_FROM=${personalEmail}\n`);

    const errors = checkOssProof(sandbox);
    assert.ok(
      errors.some((e) => e.startsWith('packages/shared/src/owner.test.ts: maintainer-personal')),
    );
    assert.ok(errors.some((e) => e.startsWith('web/scripts/lib/qa.mjs: maintainer-personal')));
    assert.ok(
      errors.some((e) => e.startsWith('web/scripts/lib/qa.mjs: hardcoded *.up.railway.app')),
    );
    assert.ok(errors.some((e) => e.includes('wrangler.toml: hardcoded Cloudflare account_id')));
    assert.ok(errors.some((e) => e.includes('wrangler.toml: hardcoded *.up.railway.app')));
    assert.ok(
      !errors.some((e) => e.startsWith('backend/.env')),
      'ignored local env files are not exported',
    );
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});
