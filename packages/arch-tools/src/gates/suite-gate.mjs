import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, relative } from 'node:path';
import {
  cyclePath,
  extractSpecifiers,
  findImportCycles,
  resolveLocalImport,
  specifierBasePath,
  toPosix,
  walkSources,
} from '../lib/graph.mjs';
import { countTextLines, evaluateFileSizeRatchet } from './check-file-size.mjs';
import {
  compareServerState,
  isServerStateScannedFile,
  lowerServerStateBaseline,
  readServerStateBaseline,
  scanServerState,
  totalServerState,
  writeServerStateBaseline,
} from './check-server-state.mjs';
import {
  compareSmallText,
  countSmallText,
  readSmallTextBaseline,
  SMALL_TEXT_HINT,
  writeSmallTextBaseline,
} from './check-small-text.mjs';

const DEFAULT_SUITE_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx']);
const DEFAULT_SKIP_DIRS = ['node_modules', 'dist', '.git'];

/** Production sources exclude declaration files, tests, and `__tests__/` folders. */
export function isSuiteProductionFile(rel) {
  if (rel.endsWith('.d.ts')) return false;
  if (/\.(test|spec)\./.test(basename(rel))) return false;
  return !rel.includes('/__tests__/');
}

/**
 * Builds a frozen-import classifier for host `@/<first-segment>` specifiers.
 * Pass `allow` to freeze everything outside an allow-list, or `deny` to freeze
 * only the named segments. Returns the frozen key (`@/hooks`) or null.
 */
export function hostAliasClassifier({ allow, deny }) {
  const allowSet = allow ? new Set(allow) : null;
  const denySet = deny ? new Set(deny) : null;
  return (spec) => {
    if (!spec.startsWith('@/')) return null;
    const first = spec.slice(2).split('/')[0];
    if (allowSet && allowSet.has(first)) return null;
    if (denySet && !denySet.has(first)) return null;
    return `@/${first}`;
  };
}

/** Reads a frozen-import baseline (`{ "<rel>": ["@/hooks", ...] }`); missing file = empty. */
export function readFrozenImportBaseline(file) {
  if (!file || !existsSync(file)) return {};
  return JSON.parse(readFileSync(file, 'utf8'));
}

/**
 * Compares the frozen keys each file imports today with its baseline. New keys
 * (in any file) fail; baseline keys a file no longer imports are stale, so the
 * baseline only ever shrinks.
 */
export function evaluateFrozenImports({ usage, baseline }) {
  const added = [];
  const stale = [];
  for (const [rel, keys] of Object.entries(usage)) {
    const allowed = new Set(baseline[rel] ?? []);
    for (const [key, spec] of keys) {
      if (!allowed.has(key)) added.push({ file: rel, key, spec });
    }
  }
  for (const [rel, keys] of Object.entries(baseline)) {
    const used = usage[rel];
    for (const key of keys) {
      if (!used || !used.has(key)) stale.push({ file: rel, key });
    }
  }
  const byFile = (a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.key < b.key ? -1 : 1);
  return { added: added.sort(byFile), stale: stale.sort(byFile) };
}

/**
 * Evaluates a sibling suite's web tree (linear-erp, linear-job) without exiting:
 * walks production sources under `webDir`, resolves imports through `aliases`
 * inside `boundaryRoot`, runs the suite's own `checkFile` rules, freezes
 * host-internal imports at their baselines, and applies the shared zero-cycle,
 * file-size and small-text ratchets. Returns sorted violation messages per category.
 */
export function evaluateSuiteArchGate({
  webDir,
  boundaryRoot,
  aliases = {},
  exts = DEFAULT_SUITE_EXTS,
  skipDirs = DEFAULT_SKIP_DIRS,
  isProductionFile = isSuiteProductionFile,
  isSizeExempt = () => false,
  checkFile = () => [],
  fileSize,
  frozenImports = [],
  serverState,
  smallText,
}) {
  const relOf = (absPath) => toPosix(relative(webDir, absPath));
  const files = walkSources(webDir, { exts, skipDirs, skipHidden: false }).filter((absPath) =>
    isProductionFile(relOf(absPath)),
  );
  const fileSet = new Set(files.map(relOf));

  const resolveTarget = (absFrom, spec) => {
    const base = specifierBasePath(absFrom, spec, aliases);
    if (!base) return null;
    const resolved = resolveLocalImport(absFrom, base, boundaryRoot);
    const target = resolved.path ?? (resolved.nonSource ? base : null);
    return target ? relOf(target) : null;
  };

  const graph = new Map();
  const fileLines = {};
  let smallTextCount = 0;
  const boundary = [];
  const usageByRule = frozenImports.map(() => ({}));

  for (const absPath of files) {
    const rel = relOf(absPath);
    const text = readFileSync(absPath, 'utf8');
    if (!isSizeExempt(rel)) fileLines[rel] = countTextLines(text);
    if (smallText) smallTextCount += countSmallText(text);
    const specs = extractSpecifiers(text);
    const imports = specs.map((spec) => ({ spec, target: resolveTarget(absPath, spec) }));

    const deps = new Set();
    for (const { target } of imports) {
      if (target && target !== rel && fileSet.has(target)) deps.add(target);
    }
    graph.set(rel, [...deps].sort());

    boundary.push(...checkFile({ rel, absPath, specs, imports }));

    frozenImports.forEach((rule, i) => {
      for (const spec of specs) {
        const key = rule.classify(spec);
        if (!key) continue;
        const keys = (usageByRule[i][rel] ??= new Map());
        if (!keys.has(key)) keys.set(key, spec);
      }
    });
  }

  const cycles = findImportCycles(graph.keys(), graph).map((group) =>
    cyclePath(group, graph).join(' -> '),
  );

  const size = [];
  if (fileSize) {
    const ratchet = evaluateFileSizeRatchet({
      fileLines,
      ratchet: fileSize.ratchet,
      maxLines: fileSize.maxLines,
      shrinkThreshold: Infinity,
      staleAtOrBelowMax: false,
      staleWhenMissing: fileSize.staleWhenMissing ?? true,
    });
    for (const g of ratchet.grew) {
      size.push(`${g.file}: ${g.measured} LOC > ratchet ceiling ${g.recorded}`);
    }
    for (const v of ratchet.newViolations) {
      size.push(`${v.file}: ${v.lines} LOC > ${v.maxLines} LOC cap`);
    }
    for (const s of ratchet.stale) {
      size.push(`${s.file}: stale ratchet entry (file removed or renamed; ceiling ${s.recorded})`);
    }
  }

  const frozen = [];
  const frozenResults = frozenImports.map((rule, i) => {
    const usage = usageByRule[i];
    const baseline = readFrozenImportBaseline(rule.baselineFile);
    const result = evaluateFrozenImports({ usage, baseline });
    const label = rule.baselineFile ? basename(rule.baselineFile) : 'its baseline';
    for (const a of result.added) {
      frozen.push(
        `${a.file}: new ${rule.name} import ${a.key} ("${a.spec}"). ${rule.hint ?? ''}`.trim(),
      );
    }
    for (const s of result.stale) {
      frozen.push(
        `${s.file}: stale ${rule.name} entry ${s.key} — remove it from ${label} (or run with --prune-frozen-imports)`,
      );
    }
    return { rule, usage, baseline, ...result };
  });

  const serverStateResult = serverState
    ? (() => {
        const found = scanServerState(serverState.rootDir ?? webDir, {
          skipDirs: serverState.skipDirs ?? skipDirs,
          isScannedFile: serverState.isScannedFile ?? isServerStateScannedFile,
        });
        const baseline = readServerStateBaseline(serverState.baselineFile);
        const problems = compareServerState(found, baseline);
        return { found, baseline, problems, totals: totalServerState(baseline) };
      })()
    : null;

  return {
    files: [...fileSet].sort(),
    boundary: boundary.sort(),
    cycles: cycles.sort(),
    size: size.sort(),
    frozen,
    frozenResults,
    serverState: serverStateResult ? serverStateResult.problems : [],
    serverStateResult,
    smallText: smallTextMessages(smallText, smallTextCount),
    smallTextCount,
  };
}

function smallTextMessages(config, count) {
  if (!config) return [];
  const { grown, shrunk } = compareSmallText(
    { web: count },
    readSmallTextBaseline(config.baselineFile),
  );
  if (grown.length > 0) return [`${count} sizes under 12px, more than before. ${SMALL_TEXT_HINT}`];
  if (shrunk.length > 0) return [`down to ${count} sizes under 12px. Record it with --update`];
  return [];
}

/**
 * Serializes a baseline one file per line with its keys inline, wrapping a row
 * past `printWidth` the way Prettier does, so a pruned file stays formatted.
 */
export function formatFrozenImportBaseline(baseline, { printWidth = 100 } = {}) {
  const rels = Object.keys(baseline).sort();
  if (rels.length === 0) return '{}\n';
  const rows = rels.map((rel, i) => {
    const comma = i === rels.length - 1 ? '' : ',';
    const keys = baseline[rel].map((k) => JSON.stringify(k));
    const inline = `  ${JSON.stringify(rel)}: [${keys.join(', ')}]${comma}`;
    if (inline.length <= printWidth) return inline;
    return `  ${JSON.stringify(rel)}: [\n${keys.map((k) => `    ${k}`).join(',\n')}\n  ]${comma}`;
  });
  return `{\n${rows.join('\n')}\n}\n`;
}

/** Rewrites each frozen-import baseline without its stale entries; never adds entries. */
export function pruneFrozenImportBaselines(frozenResults) {
  for (const { rule, baseline, stale } of frozenResults) {
    if (!rule.baselineFile || stale.length === 0) continue;
    const drop = new Set(stale.map((s) => `${s.file}\0${s.key}`));
    const next = {};
    for (const rel of Object.keys(baseline).sort()) {
      const keys = baseline[rel].filter((key) => !drop.has(`${rel}\0${key}`));
      if (keys.length > 0) next[rel] = keys;
    }
    writeFileSync(rule.baselineFile, formatFrozenImportBaseline(next));
  }
}

/**
 * CLI entry for a sibling suite gate: evaluates, prints, and returns the exit
 * code. `argv` containing `--prune-frozen-imports` drops stale baseline entries
 * first (shrink-only), then re-evaluates.
 */
export function runSuiteArchGate(config, { argv = process.argv.slice(2), log = console } = {}) {
  let result = evaluateSuiteArchGate(config);
  if (argv.includes('--prune-frozen-imports')) {
    pruneFrozenImportBaselines(result.frozenResults);
    result = evaluateSuiteArchGate(config);
  }
  if (
    config.serverState?.baselineFile &&
    result.serverStateResult &&
    (argv.includes('--update-server-state') || argv.includes('--update'))
  ) {
    const next = lowerServerStateBaseline(
      result.serverStateResult.found,
      result.serverStateResult.baseline,
    );
    writeServerStateBaseline(config.serverState.baselineFile, next);
    result = evaluateSuiteArchGate(config);
  }
  if (config.smallText && argv.includes('--update')) {
    const { web } = readSmallTextBaseline(config.smallText.baselineFile);
    if (result.smallTextCount < web) {
      writeSmallTextBaseline(config.smallText.baselineFile, { web: result.smallTextCount });
      result = evaluateSuiteArchGate(config);
    }
  }
  const { boundary, cycles, size, frozen, serverState, smallText, files } = result;
  const total =
    boundary.length +
    cycles.length +
    size.length +
    frozen.length +
    serverState.length +
    smallText.length;
  if (total > 0) {
    log.error(`${config.name} arch check FAILED (${total} violation(s)):`);
    for (const msg of boundary) log.error(`  [boundary] ${msg}`);
    for (const msg of cycles) log.error(`  [cycle] ${msg}`);
    for (const msg of size) log.error(`  [size] ${msg}`);
    for (const msg of frozen) log.error(`  [frozen-import] ${msg}`);
    for (const msg of serverState) log.error(`  [server-state] ${msg}`);
    for (const msg of smallText) log.error(`  [small-text] ${msg}`);
    return 1;
  }
  const grandfathered = config.fileSize ? Object.keys(config.fileSize.ratchet).length : 0;
  const frozenFiles = result.frozenResults
    .map((r) => `${Object.keys(r.baseline).length} ${r.rule.name} baseline files`)
    .join(', ');
  const serverStateSummary = result.serverStateResult
    ? `, ${result.serverStateResult.totals['module-state']} module-state, ${result.serverStateResult.totals['effect-guard']} effect-guard`
    : '';
  const smallTextSummary = config.smallText ? `, ${result.smallTextCount} sizes under 12px` : '';
  log.log(
    `${config.name} arch check passed (${files.length} files, 0 boundary violations, 0 cycles, ${grandfathered} grandfathered >${config.fileSize?.maxLines ?? 600} LOC files${frozenFiles ? `, ${frozenFiles}` : ''}${serverStateSummary}${smallTextSummary}).`,
  );
  return 0;
}
