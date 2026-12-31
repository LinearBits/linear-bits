#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const REPORT_MIGRATION = 'backend/db/migrations/platform/002_platform_defaults.sql';
const BACKEND_GO_MOD = 'backend/go.mod';
const PUBLIC_REPORT_SHA = 'cd70c5db68b6eecb0ccb6682565943b11d555dde5ac4b289bfbe5c2157e84a7c';
export const REQUIRED_SOURCE_TERMS = [
  'LICENSE',
  'LICENSE-AGPL',
  'NOTICE',
  'LICENSE-MAP.md',
  'LICENSE-CANVAS.md',
  'LICENSE-CONTENT.md',
  'COMMERCIAL-LICENSE.md',
  'ATTRIBUTIONS.md',
  'TRADEMARKS.md',
  'CLA.md',
  'web/LICENSE-MAP.md',
  'web/public/THIRD-PARTY-NOTICES.txt',
  'web/public/assets/fonts/excalifont/OFL.txt',
  ...[
    'dm-sans', 'fira-code', 'fraunces', 'geist-mono', 'ibm-plex-mono', 'inter', 'jetbrains-mono',
    'montserrat', 'open-sans', 'outfit', 'oxanium', 'plus-jakarta-sans', 'poppins', 'quicksand',
    'roboto-mono', 'roboto', 'source-code-pro', 'space-mono', 'ubuntu-mono',
  ].map((name) => `web/public/fonts/licenses/${name}.txt`),
  ...['ArchivoBlack', 'Cairo', 'Inter', 'Oswald'].map((name) => `web/public/erp-apps/price-tags/fonts/${name}-OFL.txt`),
  'web/scripts/book/fonts/OFL.txt',
  ...['draft-js-plugins', 'fontkit-components-1.1.1', 'fontkit-upstream', 'hocuspocus', 'react-three-fiber-9.8.2',
    'to-camel-case', 'to-style-1.3.3', 'uiw-4.25.14'].map((name) => `web/scripts/licenses/${name}.txt`),
  'web/src/components/shared/company-logos/SVG-LOGOS-LICENSE.txt',
  'web/src/lib/canvas/LICENSE',
  'web/src/store/canvas/LICENSE',
  'web/src/store/canvas-layout/LICENSE',
  'web/src/surfaces/career/interview/LICENSE',
  ...['board', 'canvas', 'collab', 'realtime'].map((name) => `web/src/surfaces/collaboration/${name}/LICENSE`),
  'web/src/surfaces/learning/learn/ai/LICENSE',
  'web/src/surfaces/learning/learn/studio/canvas/LICENSE',
  'backend/internal/domains/career/interview/LICENSE',
  'backend/internal/domains/collab/LICENSE',
  'backend/internal/domains/learning/problemcanvas/LICENSE',
  'backend/regression/LICENSE-MAP.md',
  'linear-services/hocuspocus/LICENSE',
  'linear-services/hocuspocus/LICENSE-CANVAS.md',
  'linear-services/hocuspocus/NOTICE',
  ...['animation-hub', 'course-workbench', 'study-journal'].flatMap((name) => [
    `extensions/${name}/LICENSE`, `extensions/${name}/NOTICE`,
  ]),
  'ml/packages/core/LICENSE',
  ...['gateway', 'hub', 'news', 'pad', 'resume', 'voice'].map((name) => `ml/services/${name}/LICENSE`),
  'ml/services/voice/THIRD_PARTY_MODELS.md',
  ...['CMUdict-BSD', 'Gruut-MIT', 'OpenVoice-MIT', 'SoXR-NOTICE', 'libsndfile-NOTICE']
    .map((name) => `ml/services/voice/licenses/${name}.txt`),
  'packages/anim-animations/NOTICE',
  'packages/recording-tools/NOTICE',
  ...[
    'anim-animations', 'anim-runtime', 'arch-tools', 'block-editor', 'code-puzzle',
    'credentials-contracts', 'design', 'draft-editor', 'realtime', 'recording-tools',
    'rooms-3d', 'sdk', 'shared', 'shell-kit', 'typealong',
  ].map((name) => `packages/${name}/LICENSE`),
];

export function sanitizeBackendGoMod(bytes) {
  const source = Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes);
  const filtered = source
    .split('\n')
    .filter((line) => {
      const directive = line.trim().replace(/^(?:require|replace|use)\s+/, '');
      return !/^"?github\.com\/LinearBits\/linear-(?:erp|job)"?(?:\s|$)/.test(directive)
        && !/(?:^|=>\s*)"?(?:\.\.\/)+linear-(?:erp|job)(?:-oss)?(?:\/|"|\s|$)/.test(directive);
    })
    .join('\n');
  return Buffer.from(filtered, 'utf8');
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function sanitizeReportMigration(bytes) {
  const checksum = sha256(bytes);
  if (checksum === PUBLIC_REPORT_SHA) return bytes;
  throw new Error('Unexpected platform report migration (platform/002_platform_defaults.sql) revision. Review the export before updating its accepted digest.');
}

export function assertPublicReportMigrations(root) {
  const path = join(root, REPORT_MIGRATION);
  if (!existsSync(path) || sha256(readFileSync(path)) !== PUBLIC_REPORT_SHA) {
    throw new Error(`${REPORT_MIGRATION}: expected the public migration with disabled reports and no default recipients.`);
  }
}

function git(cwd, args, options = {}) {
  return execFileSync('git', args, { cwd, ...options });
}

function gitText(cwd, args, options = {}) {
  return git(cwd, args, { ...options, encoding: 'utf8' }).trim();
}

function childExit(child, label) {
  return new Promise((resolveExit, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) resolveExit();
      else reject(new Error(`${label} failed (${signal ?? code}).`));
    });
  });
}

async function extractTree(repository, revision, destination, env) {
  mkdirSync(destination, { recursive: true });
  if (readdirSync(destination).length) {
    throw new Error(`Export directory is not empty: ${destination}`);
  }

  const archive = spawn('git', ['archive', '--format=tar', revision], {
    cwd: repository,
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const extract = spawn('tar', ['--ignore-zeros', '-xf', '-', '-C', destination], {
    stdio: ['pipe', 'ignore', 'inherit'],
  });
  const results = await Promise.allSettled([
    childExit(archive, 'git archive'),
    childExit(extract, 'tar extraction'),
    pipeline(archive.stdout, extract.stdin),
  ]);
  const failure = results.find(({ status }) => status === 'rejected');
  if (failure) throw failure.reason;
}

function writeArchive(repository, revision, destination, env) {
  mkdirSync(dirname(destination), { recursive: true });
  const staging = mkdtempSync(join(dirname(destination), '.archive-'));
  try {
    const temporary = join(staging, 'source.tar.gz');
    git(repository, [
      'archive', '--format=tar.gz', '--prefix=linear-bits/', '--output', temporary, revision,
    ], { env });
    linkSync(temporary, destination);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export async function prepareSourceExport({ repository = repositoryRoot, revision = 'HEAD', directory, archive }) {
  if (Boolean(directory) === Boolean(archive)) {
    throw new Error('Specify exactly one of --directory or --archive.');
  }
  directory = directory && resolve(directory);
  archive = archive && resolve(archive);
  if (archive && existsSync(archive)) throw new Error(`Archive already exists: ${archive}`);

  const source = gitText(repository, ['rev-parse', '--verify', '--end-of-options', `${revision}^{commit}`]);
  const format = gitText(repository, ['rev-parse', '--show-object-format']);
  const sourceObjects = gitText(repository, ['rev-parse', '--path-format=absolute', '--git-path', 'objects']);
  const scratch = mkdtempSync(join(tmpdir(), 'pad-source-tree-'));

  try {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
    Object.assign(env, {
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_ATTR_NOSYSTEM: '1',
    });
    git(scratch, ['init', '--quiet', '--bare', '--template=', `--object-format=${format}`], { env });
    writeFileSync(join(scratch, 'objects', 'info', 'alternates'), `${sourceObjects}\n`);

    const migrationBytes = git(scratch, ['cat-file', 'blob', `${source}:${REPORT_MIGRATION}`], { env });
    const sanitized = sanitizeReportMigration(migrationBytes);

    const replacements = [];
    if (!migrationBytes.equals(sanitized)) {
      replacements.push([REPORT_MIGRATION, sanitized]);
    }
    for (const file of [BACKEND_GO_MOD, 'go.work']) {
      const entry = gitText(scratch, ['ls-tree', source, '--', file], { env });
      if (!entry) continue;
      if (!entry.startsWith('100644 blob ')) throw new Error(`Expected a regular module file: ${file}`);
      const bytes = git(scratch, ['cat-file', 'blob', `${source}:${file}`], { env });
      const cleaned = sanitizeBackendGoMod(bytes);
      if (!bytes.equals(cleaned)) replacements.push([file, cleaned]);
    }

    // Use a temporary object store so a private migration checksum or sibling
    // module override in the maintainer repository does not leak into public exports.
    let exported = source;
    if (replacements.length > 0) {
      git(scratch, ['read-tree', source], { env });
      for (const [filePath, bytes] of replacements) {
        const blob = gitText(scratch, ['hash-object', '-w', '--stdin'], { env, input: bytes });
        git(scratch, ['update-index', '--cacheinfo', `100644,${blob},${filePath}`], { env });
      }
      const tree = gitText(scratch, ['write-tree'], { env });
      const timestamp = gitText(repository, ['show', '--no-patch', '--format=%ct', source]);
      const author = {
        GIT_AUTHOR_NAME: 'LinearBits Source Export',
        GIT_AUTHOR_EMAIL: 'source-export@example.invalid',
        GIT_AUTHOR_DATE: `@${timestamp} +0000`,
        GIT_COMMITTER_NAME: 'LinearBits Source Export',
        GIT_COMMITTER_EMAIL: 'source-export@example.invalid',
        GIT_COMMITTER_DATE: `@${timestamp} +0000`,
      };
      exported = gitText(scratch, ['commit-tree', tree, '-m', 'LinearBits source export'], {
        env: { ...env, ...author },
      });
    }

    git(scratch, ['read-tree', exported], { env });
    const essential = [REPORT_MIGRATION, ...REQUIRED_SOURCE_TERMS];
    const entries = gitText(scratch, ['ls-tree', exported, '--', ...essential, BACKEND_GO_MOD, 'go.work'], { env });
    const files = new Map(entries.split('\n').map((line) => {
      const [entry, file] = line.split('\t');
      return [file, entry];
    }));
    const verifiedTerms = new Set();
    for (const file of REQUIRED_SOURCE_TERMS) {
      const entry = files.get(file);
      if (!entry) throw new Error(`Incomplete source export: ${file}`);
      if (verifiedTerms.has(entry)) continue;
      if (!entry.startsWith('100644 blob ') || !gitText(scratch, ['cat-file', 'blob', `${exported}:${file}`], { env })) {
        throw new Error(`Expected a nonempty regular license file: ${file}`);
      }
      verifiedTerms.add(entry);
    }

    // Git archive prunes an ignored directory before checking its descendants.
    const paths = new Set([...essential, ...files.keys()]);
    for (const file of files.keys()) {
      for (let parent = dirname(file); parent !== '.'; parent = dirname(parent)) paths.add(parent);
    }
    const attrs = gitText(scratch, ['check-attr', '--cached', 'export-ignore', 'export-subst', '--', ...paths], { env });
    for (const attr of attrs.split('\n')) {
      if (!/: (?:unspecified|unset)$/.test(attr)) throw new Error(`Required export file excluded or rewritten: ${attr}`);
    }
    if (directory) {
      await extractTree(scratch, exported, directory, env);
      assertPublicReportMigrations(directory);
    } else {
      writeArchive(scratch, exported, archive, env);
    }
    return source;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({
      options: { revision: { type: 'string' }, directory: { type: 'string' }, archive: { type: 'string' } },
    });
    const revision = await prepareSourceExport(values);
    console.log(`Exported ${revision} to ${values.directory ?? values.archive}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
