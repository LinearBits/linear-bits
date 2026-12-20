#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const canonical = [
  'AGENTS.md',
  'README.md',
  'docs/README.md',
  'docs/ARCHITECTURE.md',
  'docs/MODULES.md',
  'docs/DEVELOPMENT.md',
  'docs/TESTING.md',
  'docs/BUILD.md',
  'docs/DATABASE.md',
  'docs/DEPLOYMENT.md',
  'docs/RELEASE_CHECKLIST.md',
];
const retired = [
  'CHANGELOG.md',
  'docs/ARCHITECTURE-BACKEND.md',
  'docs/ARCHITECTURE-FRONTEND.md',
  'docs/DEPLOY-RAILWAY.md',
  'docs/PRODUCTION-READINESS.md',
  'docs/studio-panel-consolidation-plan.md',
];

const errors = [];

const sourceExport = process.argv.includes('--source-export');
const gitRoot = [];
if (sourceExport) {
  const exportGitDir = mkdtempSync(path.join(tmpdir(), 'check-export-links-'));
  process.on('exit', () => rmSync(exportGitDir, { recursive: true, force: true }));
  execFileSync('git', ['init', '--quiet', '--bare', exportGitDir]);
  gitRoot.push('--git-dir', exportGitDir, '--work-tree', root);
}
const candidates = execFileSync(
  'git',
  [
    ...gitRoot,
    'ls-files',
    '-z',
    '--cached',
    '--others',
    '--exclude-standard',
    '--',
    '*.md',
    '*.mdx',
    '*.html',
  ],
  { cwd: root },
)
  .toString()
  .split('\0');
const files = candidates
  .filter(Boolean)
  .filter((file) => !file.endsWith('.html') || file.startsWith('docs/') || file.includes('/docs/'))
  .filter((file) => !/(?:^|\/)(?:REGRESSION_REPORT_|WORLD_CLASS_REGRESSION_)/.test(file));
const sparsePreviews = new Set(
  sourceExport
    ? []
    : execFileSync(
        'git',
        ['ls-files', '-t', '-z', '--', 'web/public/assets/memory-scene-previews/'],
        { cwd: root, encoding: 'utf8' },
      )
        .split('\0')
        .filter((entry) => entry.startsWith('S '))
        .map((entry) => entry.slice(2)),
);
for (const file of [...sparsePreviews]) {
  for (
    let directory = path.posix.dirname(file);
    directory !== '.';
    directory = path.posix.dirname(directory)
  ) {
    sparsePreviews.add(directory);
  }
}
const inlineLink = /!?\[[^\]]*\]\(([^)\n]+)\)/g;
const referenceLink = /^\s*\[[^\]]+\]:\s*(\S+)/gm;
const htmlLink = /\b(?:href|src)=["']([^"']+)["']/gi;
const fencedBlock = /^([ \t]*)(```+|~~~+)[^\n]*\n[\s\S]*?^\1\2[^\n]*$/gm;
const inlineCode = /(`+)((?:(?!\1)[\s\S])*?)\1/g;
const canonicalSet = new Set(canonical);
const backtickRepoPath =
  /^(?:web|backend|packages|packs|scripts|linear-services|ml|\.railway|\.github)\/[A-Za-z0-9._/:-]+(?:#[A-Za-z0-9._-]+)?$/;
const backtickSkipExact = new Set([
  'web/.env',
  'web/.env.local',
  'backend/.env',
  'web/tmp',
  'web/dist',
  'web/public/assets/memory-room-designer',
  'web/public/downloads/linearbits-capture-extension.zip',
  'packages/anim-animations/manifest.json',
  'web/src/plugins/_generated/discoveredCurricula.ts',
  'web/src/lib/_generated/discoveredPacks.ts',
  'web/src/lib/_generated/discoveredStudyKits.ts',
  'web/src/lib/_generated/packProblemMeta.ts',
]);
const backtickSkipPrefixes = [
  'web/dist/',
  'web/tmp/',
  'web/public/og/',
  'web/public/assets/memory-room-designer/',
];

const exportIgnoredRules = (() => {
  if (!sourceExport) return [];
  const rules = [{ exact: 'backend/private', prefix: 'backend/private/' }];
  const gitattributes = path.join(root, '.gitattributes');
  if (!existsSync(gitattributes)) return rules;
  for (const rawLine of readFileSync(gitattributes, 'utf8').split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(\S+)\s+(?:.*\s)?export-ignore(?:\s.*)?$/.exec(line);
    if (!match) continue;
    const pattern = match[1].replace(/^\/+/, '').replace(/\[\[:space:\]\]/g, ' ');
    if (pattern.includes('*')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      rules.push({ regex: new RegExp(`^${escaped}(?:/|$)`) });
    } else {
      rules.push({ exact: pattern, prefix: `${pattern}/` });
    }
  }
  return rules;
})();

function isExcludedFromSourceExport(repoRel) {
  if (!sourceExport) return false;
  const normalized = repoRel.split(path.sep).join('/').replace(/\/+$/, '');
  return exportIgnoredRules.some((rule) =>
    rule.regex
      ? rule.regex.test(normalized)
      : normalized === rule.exact || normalized.startsWith(rule.prefix),
  );
}

/**
 * A document that explains Markdown contains Markdown. `README.md` documents
 * the article format with `` `![alt](figure.svg)` `` and `` `[text](href)` ``,
 * and both were being read as real links to files that were never meant to
 * exist. Code is prose here, not a reference — drop it before scanning.
 */
function withoutCode(markdown) {
  return markdown.replace(fencedBlock, '').replace(inlineCode, '');
}

function checkBacktickRepoPaths(source, markdown) {
  if (!canonicalSet.has(source) && !(source.startsWith('docs/') && source.endsWith('.md'))) return;
  const withoutFences = markdown.replace(fencedBlock, '');
  for (const match of withoutFences.matchAll(inlineCode)) {
    const token = match[2].trim();
    if (!backtickRepoPath.test(token)) continue;
    if (/[*<>{}$]|(\.\.\.)/.test(token)) continue;
    const cleaned = token.replace(/[:#].*$/, '').replace(/\/+$/, '');
    if (!cleaned) continue;
    if (
      backtickSkipExact.has(cleaned) ||
      backtickSkipPrefixes.some((prefix) => cleaned.startsWith(prefix)) ||
      cleaned.includes('/node_modules/') ||
      cleaned.includes('/dist/') ||
      cleaned.includes('/.venv/') ||
      cleaned.includes('/coverage/') ||
      cleaned.includes('/playwright-report/') ||
      cleaned.includes('/test-results/') ||
      isExcludedFromSourceExport(cleaned)
    ) {
      continue;
    }
    const resolved = path.join(root, cleaned);
    if (!existsCaseExact(resolved) && !sparsePreviews.has(cleaned)) {
      errors.push(
        existsSync(resolved)
          ? `${source}: backtick path ${token} does not match the file's case on disk`
          : `${source}: missing backtick repo path ${token}`,
      );
    }
  }
}

/**
 * Article figures are authored as `../images/<name>` but the importer keys them
 * by basename alone (`figureUrl` in the article importer)
 * and serves them from `/articles/figures/`. There is no `images/` directory to
 * find, by design, so resolve the link the way the importer does.
 */
const ARTICLE_LOCATIONS = [['web/content/articles/', 'web/public/articles/figures']];

function articleFigureExists(source, target) {
  if (!/\.(?:svg|png|jpe?g|gif|webp)$/i.test(target)) return false;
  const name = target.split('/').pop();
  const location = ARTICLE_LOCATIONS.find(([prefix]) => source.startsWith(prefix));
  return !!name && !!location && existsSync(path.join(root, location[1], name));
}

/**
 * macOS is case-insensitive, so existsSync() happily accepts a link to
 * docs/architecture.md for a file tracked as docs/ARCHITECTURE.md. GitHub and
 * every Linux checkout do not, so the link 404s for readers while the gate stays
 * green on the author's laptop. Compare each segment against its real directory
 * entry instead. The canonical-document list below is held to the same rule: it
 * named docs/architecture.md for a file tracked as docs/ARCHITECTURE.md, and
 * only Linux noticed.
 */
const dirEntries = new Map();

function entriesOf(dir) {
  let names = dirEntries.get(dir);
  if (!names) {
    try {
      names = new Set(readdirSync(dir));
    } catch {
      names = new Set();
    }
    dirEntries.set(dir, names);
  }
  return names;
}

function existsCaseExact(resolved) {
  if (!existsSync(resolved)) return false;
  let current = resolved;
  while (current.startsWith(`${root}${path.sep}`)) {
    const parent = path.dirname(current);
    if (!entriesOf(parent).has(path.basename(current))) return false;
    current = parent;
  }
  return true;
}

function isIgnoredDesignedRender(source, resolved) {
  if (!source.startsWith('catalog/designed/')) return false;
  if (!resolved.startsWith(`${path.join(root, 'catalog/designed')}${path.sep}`)) return false;
  try {
    execFileSync('git', [...gitRoot, 'check-ignore', '-q', '--', path.relative(root, resolved)], {
      cwd: root,
      stdio: 'ignore',
    });
    return true;
  } catch {
    return false;
  }
}

// These run here, below the helpers, because existsCaseExact() reads dirEntries,
// a const that is still in its temporal dead zone anywhere above its declaration.
for (const file of canonical) {
  const resolved = path.join(root, file);
  if (existsCaseExact(resolved)) continue;
  errors.push(
    existsSync(resolved)
      ? `canonical document ${file} does not match the file's case on disk`
      : `missing canonical document: ${file}`,
  );
}
for (const file of retired) {
  if (existsSync(path.join(root, file))) errors.push(`retired duplicate still exists: ${file}`);
}

function checkTarget(source, rawTarget) {
  let target = rawTarget.trim();
  if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
  target = target.replace(/\s+["'][^"']*["']\s*$/, '');
  if (!target || /^(?:#|https?:|mailto:|data:|app:|\/)/i.test(target)) return;
  target = target.split('#', 1)[0].split('?', 1)[0];
  if (!target) return;
  try {
    target = decodeURIComponent(target);
  } catch {
    errors.push(`${source}: invalid encoded link ${rawTarget}`);
    return;
  }
  const resolved = path.resolve(root, path.dirname(source), target);
  if (!resolved.startsWith(`${root}${path.sep}`) && resolved !== root) return;
  if (
    !existsCaseExact(resolved) &&
    !sparsePreviews.has(path.relative(root, resolved).split(path.sep).join('/')) &&
    !articleFigureExists(source, target) &&
    !isIgnoredDesignedRender(source, resolved) &&
    !isExcludedFromSourceExport(path.relative(root, resolved))
  ) {
    errors.push(
      existsSync(resolved)
        ? `${source}: local link target ${target} does not match the file's case on disk`
        : `${source}: missing local link target ${target}`,
    );
  }
}

for (const file of files) {
  if (!existsSync(path.join(root, file))) continue;
  const source = readFileSync(path.join(root, file), 'utf8');
  if (file.endsWith('.html')) {
    for (const match of source.matchAll(htmlLink)) checkTarget(file, match[1]);
  } else {
    checkBacktickRepoPaths(file, source);
    const prose = withoutCode(source);
    for (const match of prose.matchAll(inlineLink)) checkTarget(file, match[1]);
    for (const match of prose.matchAll(referenceLink)) checkTarget(file, match[1]);
  }
}

if (errors.length) {
  console.error(`Documentation check failed (${errors.length}):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(
  `Documentation check passed: ${canonical.length} canonical files, ${files.length} documentation files.`,
);
