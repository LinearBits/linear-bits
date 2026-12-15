#!/usr/bin/env node
/**
 * Locks the public surface of @linearbits/sdk: platform modules, ERP suites,
 * add-ons, and course/content packs (`/plugin`, `/course-*`) all compile
 * against these declarations, so changing them is a reviewed decision.
 *
 *   node scripts/check-linearbits-sdk-api.mjs             # verify
 *   node scripts/check-linearbits-sdk-api.mjs --update    # accept additive changes
 *   node scripts/check-linearbits-sdk-api.mjs --update --breaking
 *                                                         # accept removals after bumping LINEARBITS_SDK_VERSION
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sdkRoot = join(repoRoot, 'packages', 'sdk');
export const API_REPORT = join(sdkRoot, 'api', 'linearbits-sdk.api.d.ts');

const HEADER = `// Public API report for @linearbits/sdk. Generated; do not edit by hand.
// Regenerate with: node scripts/check-linearbits-sdk-api.mjs --update
`;

function listDeclarations(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return listDeclarations(path, base);
      return /\.d\.[cm]?ts$/.test(entry.name) ? [relative(base, path).replace(/\\/g, '/')] : [];
    })
    .sort();
}

/**
 * Exports of `packageJson` that ship plain JavaScript with no declaration
 * beside it, so the report below cannot lock them: each `./course/x.mjs` needs
 * `./course/x.d.mts` (`.js` needs `.d.ts`) unless the entry names `types`.
 */
export function undeclaredExports(packageJson, root = sdkRoot) {
  return Object.entries(packageJson.exports ?? {}).flatMap(([name, target]) => {
    if (typeof target === 'object' && target?.types) return [];
    const file = typeof target === 'string' ? target : (target?.import ?? target?.default);
    const declaration = file?.replace(/\.mjs$/, '.d.mts').replace(/\.js$/, '.d.ts');
    if (!declaration || declaration === file || declaration.startsWith('./dist/')) return [];
    return existsSync(join(root, declaration)) ? [] : [`${name} (${file}): add ${declaration}`];
  });
}

/** The SDK's emitted declarations and the declarations shipped with its course tools. */
export function emitApiReport() {
  const outDir = mkdtempSync(join(tmpdir(), 'linearbits-sdk-api-'));
  try {
    const localTsc = join(sdkRoot, 'node_modules', '.bin', 'tsc');
    const tsc = existsSync(localTsc) ? localTsc : join(repoRoot, 'node_modules', '.bin', 'tsc');
    const run = spawnSync(tsc, ['-p', join(sdkRoot, 'tsconfig.build.json'), '--outDir', outDir], {
      encoding: 'utf8',
    });
    if (run.status !== 0) {
      throw new Error(`linearbits-sdk declaration emit failed:\n${run.stdout}${run.stderr}`);
    }
    const emitted = listDeclarations(outDir);
    if (emitted.length === 0) throw new Error(`no declarations emitted under ${outDir}`);
    const courses = listDeclarations(join(sdkRoot, 'course')).map((file) => `course/${file}`);
    const sections = [
      ...emitted.map((file) => [file, join(outDir, file)]),
      ...courses.map((file) => [file, join(sdkRoot, file)]),
    ].map(([file, path]) => {
      const body = readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trimEnd();
      return `// --- ${file} ---\n${body}\n`;
    });
    return `${HEADER}\n${sections.join('\n')}`;
  } finally {
    rmSync(outDir, { recursive: true, force: true });
  }
}

const EXPORT_NAME =
  /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:function|const|let|interface|type|class|enum)\s+([A-Za-z_$][\w$]*)/gm;

export function exportedNames(report) {
  return new Set([...report.matchAll(EXPORT_NAME)].map((match) => match[1]));
}

// A destructured props parameter lists its binding names, which no caller sees, so
// a component that destructures one more optional prop stays additive; the
// parameter's type after the colon must still match, and a newly destructured
// name that the props type requires (and did not require before) is breaking.
const BINDING_LIST = /\(\{([^{}()]*)\}(?=:)/;
const BINDING_LISTS = new RegExp(BINDING_LIST.source, 'g');
const MEMBER = /^(?:readonly\s+)?(["']?)([^"'?:\s(<]+)\1(\?)?:/;

function memberList(report) {
  return (
    report
      .split('\n')
      .map((line) => line.trim())
      // Comments never break a consumer, so doc edits stay additive.
      .filter((line) => line && !/^(\/\/|\/\*|\*)/.test(line))
  );
}

const withoutBindings = (line) => line.replace(BINDING_LISTS, '({ … }');

function bindingNames(line) {
  const list = line.match(BINDING_LIST)?.[1] ?? '';
  return list
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part && !part.startsWith('...'))
    .map((part) =>
      part
        .split(':')[0]
        .trim()
        .replace(/^["']|["']$/g, ''),
    );
}

/** The members (name → optional) of the brace block opening on `lines[start]`. */
function blockMembers(lines, start) {
  const members = new Map();
  let depth = 0;
  for (let at = start; at < lines.length; at += 1) {
    const line = lines[at];
    if (at > start && depth === 1) {
      const member = line.match(MEMBER);
      if (member) members.set(member[2], member[3] === '?');
    }
    depth += (line.match(/\{/g) ?? []).length - (line.match(/\}/g) ?? []).length;
    if (depth <= 0) return { members, closing: line };
  }
  return { members, closing: '' };
}

/** The props type behind the destructured parameter on `lines[at]`, when it can be read. */
function propsOf(lines, at) {
  if (at < 0) return null;
  const line = lines[at];
  const match = line.match(BINDING_LIST);
  if (!match || match.index === undefined) return null;
  const rest = line.slice(match.index + match[0].length);
  if (/^:\s*\{$/.test(rest)) {
    const { members, closing } = blockMembers(lines, at);
    return { members, inherits: /^\}\s*&/.test(closing) };
  }
  const name = rest.match(/^:\s*([A-Za-z_$][\w$]*)(?:<[^()]*>)?\s*[),]/)?.[1];
  if (!name) return null;
  const head = new RegExp(
    `^(?:export\\s+)?(?:declare\\s+)?(?:interface\\s+${name}\\b[^{]*|type\\s+${name}\\b[^=]*=[^{]*)\\{$`,
  );
  const start = lines.findIndex((candidate) => head.test(candidate));
  if (start < 0) return null;
  const { members, closing } = blockMembers(lines, start);
  return { members, inherits: /\bextends\b|&/.test(lines[start]) || /^\}\s*&/.test(closing) };
}

/**
 * Whether `line` (gone from the next report) only changed its destructured
 * binding names, each new one optional or already in the props type.
 */
function bindingsOnly(line, previous, next, previousSet) {
  if (!BINDING_LIST.test(line)) return false;
  const shape = withoutBindings(line);
  const at = next.findIndex(
    (candidate) => !previousSet.has(candidate) && withoutBindings(candidate) === shape,
  );
  if (at < 0) return false;
  const before = new Set(bindingNames(line));
  const added = bindingNames(next[at]).filter((name) => !before.has(name));
  if (added.length === 0) return true;
  const fresh = propsOf(next, at);
  if (!fresh) return false;
  const old = propsOf(previous, previous.indexOf(line));
  return added.every((name) => {
    const optional = fresh.members.get(name);
    if (optional === undefined) return fresh.inherits;
    return optional || (old?.members.has(name) ?? false);
  });
}

function apiSections(report) {
  const [preamble, ...sections] = report.split(/^\/\/ --- (.+) ---\s*$/m);
  const result = new Map([['', preamble]]);
  for (let i = 0; i < sections.length; i += 2) {
    result.set(sections[i], sections[i + 1]);
  }
  return result;
}

function changedSectionLines(previous, next) {
  const previousLines = memberList(previous);
  const nextLines = memberList(next);
  const previousSet = new Set(previousLines);
  const nextSet = new Set(nextLines);
  return [...previousSet].filter(
    (line) => !nextSet.has(line) && !bindingsOnly(line, previousLines, nextLines, previousSet),
  );
}

export function compareApiReports(previous, next) {
  const before = exportedNames(previous);
  const after = exportedNames(next);
  const removed = [...before].filter((name) => !after.has(name)).sort();
  const added = [...after].filter((name) => !before.has(name)).sort();
  const nextSections = apiSections(next);
  const changedLines = [...apiSections(previous)].flatMap(([file, before]) =>
    changedSectionLines(before, nextSections.get(file) ?? ''),
  );
  return {
    identical: previous === next,
    removed,
    added,
    // A line that disappeared without its export disappearing means a field,
    // parameter, or union member changed — treat it as potentially breaking.
    breaking: removed.length > 0 || changedLines.length > 0,
    changedLines,
  };
}

function main() {
  const { values } = parseArgs({
    options: { update: { type: 'boolean' }, breaking: { type: 'boolean' } },
  });
  if (!existsSync(sdkRoot)) {
    throw new Error(`@linearbits/sdk API check requires the sibling checkout at ${sdkRoot}`);
  }
  const undeclared = undeclaredExports(
    JSON.parse(readFileSync(join(sdkRoot, 'package.json'), 'utf8')),
  );
  if (undeclared.length) {
    console.error('✗ @linearbits/sdk exports without declarations, which the API lock cannot see:');
    for (const entry of undeclared) console.error(`  ${entry}`);
    process.exit(1);
  }
  const next = emitApiReport();
  const previous = existsSync(API_REPORT) ? readFileSync(API_REPORT, 'utf8') : '';
  const diff = compareApiReports(previous, next);
  const shown = relative(repoRoot, API_REPORT);

  if (diff.identical) {
    console.log(`✓ @linearbits/sdk public API matches ${shown}`);
    return;
  }
  const describe = () => {
    if (diff.added.length) console.error(`  added exports: ${diff.added.join(', ')}`);
    if (diff.removed.length) console.error(`  removed exports: ${diff.removed.join(', ')}`);
    for (const line of diff.changedLines.slice(0, 20))
      console.error(`  changed or removed: ${line}`);
  };
  if (values.update) {
    if (previous && diff.breaking && !values.breaking) {
      console.error('✗ The @linearbits/sdk change removes or alters existing API:');
      describe();
      console.error(
        '\nERP modules and packs built on it may stop compiling. Add instead of changing, or bump\n' +
          'LINEARBITS_SDK_VERSION, document it in docs/EXTENDING.md, and rerun with --update --breaking.',
      );
      process.exit(1);
    }
    mkdirSync(dirname(API_REPORT), { recursive: true });
    writeFileSync(API_REPORT, next);
    console.log(`✓ updated ${shown}`);
    return;
  }
  console.error(`✗ @linearbits/sdk public API differs from ${shown}.`);
  describe();
  console.error(
    '\nIf the change is intentional, run `node scripts/check-linearbits-sdk-api.mjs --update` and\n' +
      `commit ${shown} with your change.`,
  );
  process.exit(1);
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
)
  main();
