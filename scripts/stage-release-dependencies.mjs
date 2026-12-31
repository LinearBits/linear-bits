#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  alternateName,
  archivedPin,
  dependencyPin,
  readArchivedRevisions,
} from './portable/release-pins.mjs';
import { parseArgs } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const creatorNotices = [
  'NOTICE',
  'LICENSE-MAP.md',
  'ATTRIBUTIONS.md',
  'TRADEMARKS.md',
  'COMMERCIAL-LICENSE.md',
  'CLA.md',
];
// The terms lesson text and artwork ship under, staged with the course packs
// and the encyclopedia (each pack also carries its own copies).
const contentNotices = ['NOTICE', 'LICENSE-MAP.md', 'LICENSE-CONTENT.md'];

function applicationLicenses(name) {
  if (/^linear-erp(?:-oss)?$/.test(name)) return ['LICENSE-AGPL', 'LICENSE-APACHE'];
  if (/^linear-job(?:-oss)?$/.test(name)) return ['LICENSE-AGPL'];
  return [];
}

function releasePaths(entry) {
  if (entry.name === 'linear-ext-study-journal') return [...entry.paths, 'LICENSE'];
  return [
    ...new Set([
      ...entry.paths,
      'LICENSE',
      ...applicationLicenses(entry.name),
      ...contentNotices,
      ...creatorNotices,
      'LICENSE-CANVAS.md',
    ]),
  ];
}

const creatorInputs = {
  name: 'linear-browser-extension',
  paths: [
    ...creatorNotices,
    'package.json',
    'package-lock.json',
    'scripts',
    'extensions/tsconfig.base.json',
    'extensions/creators',
    'extensions/leetcode/package.json',
  ],
  required: [
    ...creatorNotices,
    'LICENSE',
    'scripts/extension-notices.mjs',
    'package.json',
    'package-lock.json',
    'scripts/recording-tools-path.mjs',
    'extensions/tsconfig.base.json',
    'extensions/creators/package.json',
    'extensions/creators/scripts/customize-zip.mjs',
  ],
};

const layouts = {
  learn: [
    {
      name: 'linear-erp',
      paths: ['web', 'packages', 'addons'],
      required: ['web/apps/erp/shell/moduleRegistry.ts'],
    },
    {
      name: 'linear-job',
      paths: ['web'],
      required: [
        'web/apps/jobs/JobsApp.tsx',
        'web/jobsPlatform/JobsPlatformConsole.tsx',
        'web/modules/career/career-jobs/module.ts',
      ],
    },
    {
      // The Memory Language UI only: the repository's art and catalog stay out.
      name: 'linear-memory-language',
      paths: ['web', 'city/src/RoomSceneHost.tsx'],
      required: [
        'web/apps/memory-language/reader/MemoryLanguagePage.tsx',
        'web/memoryPlatform/MemoryLanguageReview2026_10_24.tsx',
        'web/modules/learning/memory-language/module.ts',
      ],
    },
    creatorInputs,
    {
      name: 'linear-courses',
      paths: ['package.json', 'tsconfig.base.json', 'courses', 'scripts', ...contentNotices],
      required: [
        'package.json',
        'courses/algorithms/package.json',
        'courses/go/package.json',
        'courses/math/package.json',
        ...contentNotices,
      ],
    },
    {
      name: 'linear-encyclopedia',
      paths: ['package.json', 'tsconfig.json', 'src', 'scripts', ...contentNotices],
      required: ['package.json', 'src/index.ts', 'scripts/build-catalog.mjs', ...contentNotices],
    },
  ],
  backend: [
    {
      name: 'linear-erp',
      paths: ['backend'],
      required: ['backend/go.mod', 'backend/cmd/migrate/main.go'],
    },
    {
      name: 'linear-job',
      paths: ['backend'],
      required: ['backend/go.mod'],
    },
  ],
  all: [
    {
      name: 'linear-erp',
      paths: ['backend', 'web', 'packages', 'addons'],
      required: [
        'backend/go.mod',
        'backend/cmd/migrate/main.go',
        'web/apps/erp/shell/moduleRegistry.ts',
      ],
    },
    {
      name: 'linear-job',
      paths: ['backend', 'web'],
      required: [
        'backend/go.mod',
        'web/apps/jobs/JobsApp.tsx',
        'web/jobsPlatform/JobsPlatformConsole.tsx',
        'web/modules/career/career-jobs/module.ts',
      ],
    },
    {
      // The Memory Language UI only: the repository's art and catalog stay out.
      name: 'linear-memory-language',
      paths: ['web', 'city/src/RoomSceneHost.tsx'],
      required: [
        'web/apps/memory-language/reader/MemoryLanguagePage.tsx',
        'web/memoryPlatform/MemoryLanguageReview2026_10_24.tsx',
        'web/modules/learning/memory-language/module.ts',
      ],
    },
    creatorInputs,
    {
      name: 'linear-courses',
      paths: ['package.json', 'tsconfig.base.json', 'courses', 'scripts', ...contentNotices],
      required: [
        'package.json',
        'courses/algorithms/package.json',
        'courses/go/package.json',
        'courses/math/package.json',
        ...contentNotices,
      ],
    },
    {
      name: 'linear-encyclopedia',
      paths: ['package.json', 'tsconfig.json', 'src', 'scripts', ...contentNotices],
      required: ['package.json', 'src/index.ts', 'scripts/build-catalog.mjs', ...contentNotices],
    },
  ],
  worker: [
    {
      name: 'linear-job',
      paths: ['browser/extensions/job-companion'],
      required: [
        'browser/extensions/job-companion/ai-apply.js',
        'browser/extensions/job-companion/ai-apply-page.js',
        'browser/extensions/job-companion/fill.js',
      ],
    },
  ],
  shop: [
    {
      name: 'linear-erp',
      paths: ['backend', 'web', 'packages', 'addons'],
      required: [
        'backend/go.mod',
        'backend/cmd/migrate/main.go',
        'web/apps/erp/shell/moduleRegistry.ts',
      ],
    },
  ],
};
const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const git = (cwd, args) =>
  execFileSync('git', ['--no-replace-objects', ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const commitSha = /^[a-f0-9]{40}$/;

export function releaseDependencyLayout(target) {
  if (!layouts[target]) throw new Error(`Unknown release dependency target: ${target}`);
  return layouts[target].map((entry) => ({
    ...entry,
    required: [...new Set([...entry.required, 'LICENSE'])],
  }));
}

function inside(base, path) {
  const name = relative(base, path);
  if (isAbsolute(name) || name === '..' || name.startsWith('../'))
    throw new Error('Dependency path escapes its staging root');
  return path;
}

export function githubHttpsFallback(url) {
  const trimmed = url.trim();
  const sshMatch = /^git@github\.com:([^/\s]+\/[^/\s]+?)(?:\.git)?$/.exec(trimmed);
  if (sshMatch) return `https://github.com/${sshMatch[1]}.git`;
  const sshProto = /^ssh:\/\/git@github\.com\/([^/\s]+\/[^/\s]+?)(?:\.git)?$/.exec(trimmed);
  if (sshProto) return `https://github.com/${sshProto[1]}.git`;
  return null;
}

function publishedHeads(source) {
  let output;
  try {
    output = git(source, ['ls-remote', '--heads', 'origin']);
  } catch (error) {
    // Public GitHub repos checked out via an SSH deploy key with
    // persist-credentials: false lose the key before staging runs. Retry over
    // anonymous HTTPS so public repos verify strictly while private repos
    // still fail closed without valid credentials.
    let origin = '';
    try {
      origin = git(source, ['remote', 'get-url', 'origin']);
    } catch {
      throw error;
    }
    const httpsUrl = githubHttpsFallback(origin);
    if (!httpsUrl) throw error;
    output = git(source, ['ls-remote', '--heads', httpsUrl]);
  }
  return output
    .split('\n')
    .map((line) => line.split(/\s/)[0])
    .filter((sha) => commitSha.test(sha));
}

function archivedLayout(sourceRoot, workspaceRef, target) {
  const dockerfile = git(sourceRoot, ['show', `${workspaceRef}:Dockerfile`]);
  const repositories = new Set(
    [...dockerfile.matchAll(/(?:^|\s)\.release-deps\/([a-z][a-z0-9-]*)(?=[/\s]|$)/g)].map(
      (match) => match[1],
    ),
  );
  if (!repositories.has('linear-erp') && !repositories.has('linear-erp')) {
    throw new Error(`Pad ${workspaceRef} does not declare hosted ERP source in its Dockerfile`);
  }
  const supported = new Set([
    'linear-erp',
    'linear-job',
    'linear-memory-language',
    'linear-browser-extension',
    'linear-courses',
    'linear-encyclopedia',
    'linear-erp-oss',
    'linear-job-oss',
    'linear-memory-language-oss',
    'linear-browser-extension-oss',
    'linear-courses-oss',
    'linear-encyclopedia-oss',
    'linear-ext-study-journal',
  ]);
  for (const name of repositories) {
    if (!supported.has(name)) throw new Error(`Unsupported archived release dependency: ${name}`);
  }
  const entries = releaseDependencyLayout(target)
    .flatMap((entry) => {
      const legacyName = alternateName(entry.name);
      if (repositories.has(entry.name)) return [entry];
      if (repositories.has(legacyName)) return [{ ...entry, name: legacyName }];
      return [];
    })
    .map((entry) => {
      if (entry.name === 'linear-courses' || entry.name === 'linear-encyclopedia') {
        return {
          ...entry,
          required: entry.required.filter((file) => !contentNotices.includes(file)),
        };
      }
      if (entry.name === 'linear-job' || entry.name === 'linear-job-oss') {
        return {
          ...entry,
          required: entry.required.filter((name) => !name.startsWith('web/jobsPlatform/')),
        };
      }
      if (
        (entry.name === 'linear-browser-extension' ||
          entry.name === 'linear-browser-extension-oss') &&
        !dockerfile.includes(`.release-deps/${entry.name}/NOTICE`)
      ) {
        // Older pins can lack notices. Keep every available file for whole-directory COPY builds.
        const legacy = (name) =>
          !creatorNotices.includes(name) &&
          name !== 'LICENSE' &&
          name !== 'scripts/extension-notices.mjs';
        return {
          ...entry,
          required: entry.required.filter(legacy),
        };
      }
      return entry;
    });
  if (target !== 'learn' && repositories.has('linear-ext-study-journal')) {
    entries.push({
      name: 'linear-ext-study-journal',
      paths: ['backend'],
      required: ['backend/go.mod'],
    });
  }
  return entries;
}

function stageArchivedDependency({ source, entry, base, revision, requirePushed }) {
  try {
    git(source, ['cat-file', '-e', `${revision}^{commit}`]);
  } catch (error) {
    throw new Error(
      `${entry.name} pinned commit ${revision} is unavailable in the local checkout`,
      {
        cause: error,
      },
    );
  }
  const pushed =
    requirePushed &&
    publishedHeads(source).some(
      (tip) =>
        spawnSync('git', ['--no-replace-objects', 'merge-base', '--is-ancestor', revision, tip], {
          cwd: source,
          stdio: 'ignore',
        }).status === 0,
    );
  if (requirePushed && !pushed) {
    throw new Error(
      `${entry.name} pinned commit ${revision} is not reachable from a published branch with available local history`,
    );
  }

  const paths = releasePaths(entry);
  const names = git(source, ['ls-tree', '-rz', '--full-tree', revision, '--', ...paths])
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf('\t');
      const name = line.slice(separator + 1);
      if (!/^100(?:644|755) blob /.test(line.slice(0, separator))) {
        throw new Error(`${entry.name}/${name} must be a regular tracked source file`);
      }
      return name;
    })
    .sort();
  for (const name of entry.required) {
    if (!names.includes(name))
      throw new Error(`${entry.name} is missing required release source ${name}`);
  }

  const archiveRoot = mkdtempSync(join(tmpdir(), 'linearbits-dependency-archive-'));
  const dest = join(base, entry.name);
  try {
    const objects = git(source, [
      'rev-parse',
      '--path-format=absolute',
      '--git-path',
      'objects',
    ]).trim();
    const format = git(source, ['rev-parse', '--show-object-format']).trim();
    git(archiveRoot, ['init', '--quiet', '--bare', `--object-format=${format}`]);
    writeFileSync(join(archiveRoot, 'objects/info/alternates'), `${objects}\n`);
    writeFileSync(join(archiveRoot, 'info/attributes'), '* -export-ignore -export-subst\n');
    const tar = join(archiveRoot, 'source.tar');
    const included = paths.filter((path) =>
      names.some((name) => name === path || name.startsWith(`${path}/`)),
    );
    git(archiveRoot, ['archive', '--format=tar', `--output=${tar}`, revision, '--', ...included]);
    mkdirSync(base, { recursive: true });
    mkdirSync(dest);
    execFileSync('tar', ['-xf', tar, '-C', dest]);
    const files = names.map((path) => ({
      path,
      sha256: digest(inside(dest, resolve(dest, path))),
    }));
    return { name: entry.name, revision, dirty: false, pushed, files };
  } finally {
    rmSync(archiveRoot, { recursive: true, force: true });
  }
}

/**
 * The sibling commits this checkout pins in `.github/workspace-revisions.json`:
 * the revisions CI built and tested. A production stage refuses any other.
 */
function readWorkingPins(sourceRoot) {
  const path = join(sourceRoot, '.github/workspace-revisions.json');
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new Error('--require-pinned needs a readable .github/workspace-revisions.json', {
      cause: error,
    });
  }
}

export function stageReleaseDependencies({
  root: sourceRoot = root,
  target,
  dest,
  requirePushed = false,
  requirePinned = false,
  workspaceRef,
}) {
  const base = join(resolve(dest), '.release-deps');
  if (existsSync(join(base, 'manifest.json')))
    throw new Error('Release dependencies already staged; use a fresh context');
  const manifest = { schemaVersion: 1, target, repositories: [] };
  const archivedRevisions = workspaceRef ? readArchivedRevisions(sourceRoot, workspaceRef) : null;
  const pins = requirePinned && !workspaceRef ? readWorkingPins(sourceRoot) : null;
  const entries = workspaceRef
    ? archivedLayout(sourceRoot, workspaceRef, target)
    : releaseDependencyLayout(target);
  for (const entry of entries) {
    const primarySource = resolve(sourceRoot, '..', entry.name);
    const altName = alternateName(entry.name);
    const source = existsSync(primarySource) ? primarySource : resolve(sourceRoot, '..', altName);
    if (workspaceRef) {
      manifest.repositories.push(
        stageArchivedDependency({
          source,
          entry,
          base,
          revision: archivedPin(archivedRevisions, entry.name),
          requirePushed,
        }),
      );
      continue;
    }
    const revision = git(source, ['rev-parse', 'HEAD']).trim();
    const pinnedRevision = dependencyPin(pins, entry.name);
    if (pins && pinnedRevision !== revision) {
      throw new Error(
        `${entry.name} is at ${revision.slice(0, 12)}, but .github/workspace-revisions.json pins ${String(pinnedRevision ?? 'nothing').slice(0, 12)}: check out the pin, or commit a new pin that CI has tested`,
      );
    }
    const status = git(source, ['status', '--porcelain', '--untracked-files=normal']);
    const dirty = Boolean(status.trim());
    let pushed = false;
    if (requirePushed) {
      if (dirty) throw new Error(`${entry.name} has uncommitted release inputs`);
      pushed = publishedHeads(source).includes(revision);
      if (!pushed) throw new Error(`${entry.name} ${revision} is not a pushed branch tip`);
    }
    const listArgs = [
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '-z',
      '--',
      ...releasePaths(entry),
    ];
    const listed = git(source, listArgs);
    const deletedArgs = ['ls-files', '--deleted', '-z', '--', ...releasePaths(entry)];
    const deletedListed = git(source, deletedArgs);
    const deleted = new Set(deletedListed.split('\0').filter(Boolean));
    const names = [...new Set(listed.split('\0').filter(Boolean))]
      .filter((name) => !deleted.has(name))
      .sort();
    for (const name of entry.required) {
      if (!names.includes(name))
        throw new Error(`${entry.name} is missing required release source ${name}`);
    }
    const files = [];
    for (const name of names) {
      const from = inside(source, resolve(source, name));
      const info = lstatSync(from);
      if (!info.isFile())
        throw new Error(`${entry.name}/${name} must be a regular tracked source file`);
      const to = inside(base, resolve(base, entry.name, name));
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
      chmodSync(to, info.mode & 0o777);
      files.push({ path: name, sha256: digest(to) });
    }
    if (
      revision !== git(source, ['rev-parse', 'HEAD']).trim() ||
      status !== git(source, ['status', '--porcelain', '--untracked-files=normal']) ||
      listed !== git(source, listArgs) ||
      deletedListed !== git(source, deletedArgs)
    ) {
      throw new Error(`${entry.name} changed while staging`);
    }
    for (const file of files) {
      if (digest(join(source, file.path)) !== file.sha256)
        throw new Error(`${entry.name}/${file.path} changed while staging`);
    }
    manifest.repositories.push({ name: entry.name, revision, dirty, pushed, files });
  }
  mkdirSync(base, { recursive: true });
  checkStagedDependencies({ target, dest, requirePushed, entries, archivedRevisions, manifest });
  writeFileSync(join(base, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export function checkReleaseDependencies({
  root: sourceRoot = root,
  target,
  dest,
  requirePushed = false,
  workspaceRef,
}) {
  const archivedRevisions = workspaceRef ? readArchivedRevisions(sourceRoot, workspaceRef) : null;
  const entries = workspaceRef
    ? archivedLayout(sourceRoot, workspaceRef, target)
    : releaseDependencyLayout(target);
  return checkStagedDependencies({ target, dest, requirePushed, entries, archivedRevisions });
}

function checkStagedDependencies({
  target,
  dest,
  requirePushed,
  entries,
  archivedRevisions,
  manifest,
}) {
  const base = realpathSync(join(resolve(dest), '.release-deps'));
  manifest ??= JSON.parse(readFileSync(join(base, 'manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || manifest.target !== target)
    throw new Error('Release dependency manifest target mismatch');
  for (const entry of entries) {
    const repo = manifest.repositories.find((candidate) => candidate.name === entry.name);
    if (!repo || !commitSha.test(repo.revision))
      throw new Error(`${entry.name} has no pinned release revision`);
    if (archivedRevisions && repo.revision !== archivedPin(archivedRevisions, entry.name))
      throw new Error(`${entry.name} staged revision does not match the Pad archive pin`);
    if (requirePushed && (repo.dirty || !repo.pushed))
      throw new Error(`${entry.name} was not staged from clean pushed source`);
    for (const name of entry.required) {
      if (!repo.files.some((file) => file.path === name))
        throw new Error(`${entry.name} is missing ${name}`);
    }
    const repoRoot = join(base, entry.name);
    if (!lstatSync(repoRoot).isDirectory())
      throw new Error(`${entry.name} must have a regular staged source directory`);
    for (const file of repo.files) {
      const path = inside(repoRoot, resolve(repoRoot, file.path));
      if (!lstatSync(path).isFile() || realpathSync(path) !== path || digest(path) !== file.sha256)
        throw new Error(`${repo.name}/${file.path} does not match its staged source hash`);
    }
    const licenses = applicationLicenses(entry.name);
    if (!licenses.length) continue;
    const license = readFileSync(join(repoRoot, 'LICENSE'), 'utf8').trim();
    if (!license) throw new Error(`${entry.name} has an empty LICENSE`);
    if (!license.startsWith('Business Source License 1.1')) continue;
    for (const name of licenses) {
      if (
        !repo.files.some((file) => file.path === name) ||
        !readFileSync(join(repoRoot, name), 'utf8').trim()
      )
        throw new Error(`${entry.name} is missing required release source ${name}`);
    }
  }
  return manifest;
}

if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { values } = parseArgs({
    options: {
      target: { type: 'string' },
      dest: { type: 'string' },
      'require-pushed': { type: 'boolean' },
      'require-pinned': { type: 'boolean' },
      'workspace-ref': { type: 'string' },
      check: { type: 'boolean' },
    },
  });
  if (!values.target || !values.dest) throw new Error('--target and --dest are required');
  const args = {
    target: values.target,
    dest: values.dest,
    requirePushed: values['require-pushed'] ?? false,
    requirePinned: values['require-pinned'] ?? false,
    workspaceRef: values['workspace-ref'],
  };
  const manifest = values.check ? checkReleaseDependencies(args) : stageReleaseDependencies(args);
  console.log(
    `Verified ${values.target} release dependencies: ${manifest.repositories.map((repo) => `${repo.name}@${repo.revision.slice(0, 12)}`).join(', ')}`,
  );
}
