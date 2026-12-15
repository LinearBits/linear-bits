#!/usr/bin/env node
/**
 * build-manifest.mjs — emit packages/animations/manifest.json
 *
 * Source of truth: this repo (curated dirs + imported/manifest.ts + prepManifest.ts).
 * linear-bits's pluginMeta is derived FROM this file (build-plugin-meta) — never the reverse.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { isDeepStrictEqual } from 'node:util';
import { assertAnimationInventory } from './animation-inventory-contract.mjs';
import { courseAnimationVariants } from './course-animation-variants.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'manifest.json');
const CURATED_BARREL = path.join(SRC, 'curated.generated.ts');
const PUBLIC_CURATED_LOADERS = path.join(SRC, 'publicCurated.generated.ts');
const VARIANTS = path.join(ROOT, 'problemVariants.json');

const STRICT = process.argv.includes('--strict');
const CHECK = process.argv.includes('--check');
const MIN_COUNT = Number(process.env.MANIFEST_MIN_COUNT || 300);

/**
 * Load the replay variant projection and check it against the owning courses.
 * Merges problemVariants.json with optional per-problem drop-in
 * `src/<id>/variants.json` (or `variant.json`) files so contributors adding
 * alternative animations for their own problem never conflict on problemVariants.json.
 */
export function loadVariants() {
  if (!fs.existsSync(VARIANTS)) {
    throw new Error(`Variant registry is missing: ${path.relative(ROOT, VARIANTS)}`);
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(VARIANTS, 'utf8'));
  } catch (error) {
    throw new Error(`Variant registry is not valid JSON: ${error.message}`, { cause: error });
  }
  if (!raw?.variants || typeof raw.variants !== 'object' || Array.isArray(raw.variants)) {
    throw new Error('Variant registry must contain a variants object');
  }
  for (const [problemId, spec] of Object.entries(courseAnimationVariants())) {
    if (!isDeepStrictEqual(raw.variants[problemId], spec)) {
      throw new Error(`Course replay projection is stale for ${problemId}; run npm run sync:alternatives`);
    }
  }
  const merged = { ...raw.variants };
  for (const ent of fs.readdirSync(SRC, { withFileTypes: true })) {
    if (!ent.isDirectory() || NON_PLUGIN_SOURCE_DIRECTORIES.has(ent.name)) continue;
    const dropInPath = ['variants.json', 'variant.json']
      .map((name) => path.join(SRC, ent.name, name))
      .find((candidate) => fs.existsSync(candidate));
    if (!dropInPath) continue;
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(dropInPath, 'utf8'));
    } catch (error) {
      throw new Error(`Invalid drop-in variant file ${path.relative(ROOT, dropInPath)}: ${error.message}`, {
        cause: error,
      });
    }
    const entries = parsed?.variants && typeof parsed.variants === 'object'
      ? parsed.variants
      : parsed?.problemId
        ? { [parsed.problemId]: parsed }
        : { [ent.name]: parsed };
    for (const [pid, spec] of Object.entries(entries)) {
      if (Object.prototype.hasOwnProperty.call(merged, pid)) {
        throw new Error(
          `Duplicate variant definition for "${pid}" in ${path.relative(ROOT, dropInPath)} and problemVariants.json`,
        );
      }
      merged[pid] = spec;
    }
  }
  return merged;
}

/**
 * Build the problem view — each problem owns an ordered list of animation ids.
 * Problems absent from the variant registry are 1:1 (a single animation whose id
 * is the problem id). Also stamps `variant`/`problemId` onto animation entries.
 */
function buildProblems(anims, variants) {
  const byId = new Map(anims.map((a) => [a.id, a]));
  const variantOf = new Map(); // animationId -> problemId (for non-head variants)
  const warnings = [];
  for (const [pid, entry] of Object.entries(variants)) {
    if (!byId.has(pid)) {
      warnings.push(`[variants] unknown problem id "${pid}" — skipped`);
      continue;
    }
    const list = entry.animations ?? [];
    if (entry.default && !list.includes(entry.default)) {
      warnings.push(
        `[variants] problem "${pid}" default "${entry.default}" is not in its animations list`,
      );
    }
    for (const aid of list) {
      if (!byId.has(aid)) {
        warnings.push(`[variants] problem "${pid}" lists unknown animation "${aid}"`);
      } else if (aid !== pid) {
        if (variants[aid]) {
          warnings.push(
            `[variants] "${aid}" heads its own problem — it cannot also be a variant of "${pid}"; ignored`,
          );
          continue;
        }
        const owner = variantOf.get(aid);
        if (owner && owner !== pid) {
          warnings.push(
            `[variants] animation "${aid}" is claimed by both "${owner}" and "${pid}" — keeping "${owner}"`,
          );
        } else {
          variantOf.set(aid, pid);
        }
      }
    }
  }

  const problems = [];
  for (const a of anims) {
    if (variantOf.has(a.id)) continue; // owned by another problem's list
    const entry = variants[a.id];
    const ids = (entry?.animations ?? [a.id]).filter((id) => byId.has(id));
    if (!ids.includes(a.id)) ids.unshift(a.id);
    const def = entry?.default && ids.includes(entry.default) ? entry.default : ids[0];
    problems.push({
      id: a.id,
      title: a.title,
      difficulty: a.difficulty,
      tags: a.tags,
      summary: a.summary,
      tier: a.tier,
      group: a.group,
      ...(a.category ? { category: a.category } : {}),
      ...(a.number ? { number: a.number } : {}),
      animations: ids,
      defaultAnimation: def,
    });
    for (const aid of ids) {
      const anim = byId.get(aid);
      if (!anim) continue;
      anim.problemId = a.id;
      const label = entry?.labels?.[aid];
      if (label) anim.variant = label;
      else if (ids.length > 1) anim.variant = anim.title;
    }
  }
  return { problems, warnings };
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

/**
 * Locate the data array after `= [` (not the TypeScript `Foo[]` type suffix).
 * Exported for unit tests.
 */
export function findDataArrayStart(src) {
  // Prefer explicit assignment: NAME = [
  const assign = src.match(/=\s*\[/);
  if (assign && assign.index != null) {
    return assign.index + assign[0].indexOf('[');
  }
  // Fallback: first `[` that is not immediately closed as `[]` (empty type suffix)
  let i = 0;
  while (i < src.length) {
    const eq = src.indexOf('[', i);
    if (eq < 0) return -1;
    if (src[eq + 1] === ']') {
      i = eq + 2;
      continue;
    }
    return eq;
  }
  return -1;
}

/**
 * Find the matching `]` for an array that starts at `eq`, ignoring brackets
 * inside "…" / '…' string literals (prep manifests embed Go with `[]int`).
 */
export function findMatchingBracket(src, eq) {
  let depth = 0;
  let quote = null; // '"' | "'" | null
  for (let i = eq; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      if (c === '\\') {
        i++; // skip escaped char
        continue;
      }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Parse a TS file that exports a JSON-compatible array literal. Exported for tests. */
export function parseJsonishArrayFile(file, mapFn) {
  if (!fs.existsSync(file)) {
    throw new Error(`Manifest source is missing: ${file}`);
  }
  const src = read(file);
  const eq = findDataArrayStart(src);
  if (eq < 0) {
    throw new Error(`Manifest source has no assigned data array: ${file}`);
  }
  const end = findMatchingBracket(src, eq);
  if (end < 0) {
    throw new Error(`Manifest source has an unterminated data array: ${file}`);
  }
  let data;
  try {
    data = vm.runInNewContext(`(${src.slice(eq, end + 1)})`);
  } catch (err) {
    throw new Error(`Manifest source parse failed for ${path.basename(file)}: ${err.message}`, {
      cause: err,
    });
  }
  if (!Array.isArray(data)) {
    throw new Error(`Manifest source did not evaluate to an array: ${file}`);
  }
  return data.map((row, index) => {
    try {
      return mapFn(row, index);
    } catch (error) {
      throw new Error(
        `Manifest source mapping failed for ${path.basename(file)} row ${index + 1}: ${error.message}`,
        { cause: error },
      );
    }
  });
}

function extractMetaBlock(source) {
  const metaIdx = source.indexOf('meta:');
  if (metaIdx < 0) return null;
  const brace = source.indexOf('{', metaIdx);
  if (brace < 0) return null;
  let depth = 0;
  let end = -1;
  for (let i = brace; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end < 0) return null;
  const block = source.slice(brace, end + 1);
  try {
    return vm.runInNewContext(`(${block})`);
  } catch {
    const id = block.match(/id:\s*['"]([^'"]+)['"]/);
    if (!id) return null;
    const title = block.match(/title:\s*['"]([^'"]+)['"]/);
    const difficulty = block.match(/difficulty:\s*['"]([^'"]+)['"]/);
    const summary = block.match(/summary:\s*['"]([^'"]*)['"]/);
    const tagsMatch = block.match(/tags:\s*\[([^\]]*)\]/);
    const tags = tagsMatch
      ? [...tagsMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1])
      : [];
    return {
      id: id[1],
      title: title?.[1] ?? id[1],
      difficulty: difficulty?.[1] ?? 'Medium',
      tags,
      summary: summary?.[1] ?? '',
    };
  }
}

/** Map curated tags → Learn browse categories (prep uses the same names). */
const CURATED_TAG_CATEGORY = {
  'sliding-window': 'sliding-window',
  'prefix-sum': 'prefix-sum',
  trie: 'tries',
  tries: 'tries',
  intervals: 'intervals',
  'binary-search': 'binary-search',
  sorting: 'sorting',
  database: 'database',
};

function curatedCategory(tags) {
  for (const tag of tags ?? []) {
    const mapped = CURATED_TAG_CATEGORY[String(tag).toLowerCase()];
    if (mapped) return mapped;
  }
  return 'curated';
}

const NON_PLUGIN_SOURCE_DIRECTORIES = new Set([
  'imported',
  'prep',
  'quiz',
  '_shared',
  '_stubs',
  'content',
  'canvas',
  'curatedAlternatives',
]);

function curatedEntriesFromSource() {
  const out = [];
  const entries = fs
    .readdirSync(SRC, { withFileTypes: true })
    .filter((ent) => ent.isDirectory() && !NON_PLUGIN_SOURCE_DIRECTORIES.has(ent.name))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const ent of entries) {
    const indexPath = path.join(SRC, ent.name, 'index.tsx');
    const indexTs = path.join(SRC, ent.name, 'index.ts');
    const file = fs.existsSync(indexPath) ? indexPath : fs.existsSync(indexTs) ? indexTs : null;
    if (!file) {
      throw new Error(`Curated animation directory has no index module: ${ent.name}`);
    }
    const source = read(file);
    const meta = extractMetaBlock(source);
    if (!meta?.id) {
      throw new Error(`Curated animation metadata could not be read: ${path.relative(ROOT, file)}`);
    }
    const exportMatch = source.match(/export\s+const\s+([A-Za-z_$][A-Za-z0-9_$]*Plugin)\b/);
    const exportName = exportMatch ? exportMatch[1] : null;
    if (!exportName && !/\bexport\s+default\b/.test(source)) {
      throw new Error(
        `Curated animation must export a *Plugin constant or default export: ${path.relative(ROOT, file)}`,
      );
    }
    const tags = meta.tags ?? [];
    out.push({
      dir: ent.name,
      exportName,
      meta: {
        id: meta.id,
        title: meta.title ?? meta.id,
        difficulty: meta.difficulty ?? 'Medium',
        tags,
        summary: meta.summary ?? '',
        tier: 'curated',
        group: 'curated',
        category: curatedCategory(tags),
      },
    });
  }
  return out;
}

function curatedFromSource() {
  return curatedEntriesFromSource().map((entry) => entry.meta);
}

export function renderCuratedBarrel(entries) {
  const imports = [];
  const names = [];
  entries.forEach((entry, index) => {
    if (entry.exportName) {
      imports.push(`import { ${entry.exportName} } from './${entry.dir}';`);
      names.push(entry.exportName);
    } else {
      const localName = `curatedDefaultPlugin${index}`;
      imports.push(`import ${localName} from './${entry.dir}';`);
      names.push(localName);
    }
  });
  return (
    '// AUTO-GENERATED by scripts/build-manifest.mjs — do not edit by hand.\n' +
    '// Drop a directory under src/<id>/index.tsx and run `npm run build:manifest` in @linear-anim/animations.\n' +
    "import type { ProblemPlugin } from '@linear-anim/runtime';\n" +
    `${imports.join('\n')}\n\n` +
    `export const curatedPluginModules: readonly ProblemPlugin<any, any>[] = [\n` +
    `${names.map((name) => `  ${name},`).join('\n')}\n` +
    '];\n'
  );
}

export function renderPublicCuratedLoaders(entries) {
  const lines = entries.map((entry) => {
    const member = entry.exportName ?? 'default';
    return `  ${JSON.stringify(entry.meta.id)}: () => import('./${entry.dir}').then((module) => module.${member}),`;
  });
  return (
    '// AUTO-GENERATED by scripts/build-manifest.mjs — do not edit by hand.\n' +
    '// Drop a directory under src/<id>/index.tsx and run `npm run build:manifest` in @linear-anim/animations.\n' +
    "import type { ProblemPlugin } from '@linear-anim/runtime';\n\n" +
    'export type PublicCuratedLoader = () => Promise<ProblemPlugin<any, any>>;\n\n' +
    'export const curatedPluginLoaders: Record<string, PublicCuratedLoader> = {\n' +
    `${lines.join('\n')}\n` +
    '};\n'
  );
}

export function validateCatalogSources(sources) {
  const seen = new Map();
  const errors = [];
  const catalog = [];
  for (const { source, rows } of sources) {
    if (!Array.isArray(rows)) {
      errors.push(`${source}: parsed source is not an array`);
      continue;
    }
    for (const [index, row] of rows.entries()) {
      const id = typeof row?.id === 'string' ? row.id.trim().toLowerCase() : '';
      if (!id) {
        errors.push(`${source} row ${index + 1}: missing animation id`);
        continue;
      }
      if (row.id !== id) {
        errors.push(`${source} row ${index + 1}: animation id must be normalized (${row.id})`);
      }
      const owner = seen.get(id);
      if (owner) errors.push(`duplicate animation id "${id}" in ${owner} and ${source}`);
      else seen.set(id, `${source} row ${index + 1}`);
      catalog.push(row);
    }
  }
  if (errors.length) {
    throw new Error(`Manifest catalog integrity failed:\n- ${errors.join('\n- ')}`);
  }
  return catalog;
}

/**
 * Where an alternate-solution replay is authored, by its owner's group: prep
 * keeps slug-named files beside its simulators, the imported library and the
 * curated set name the file by the full problem id.
 */
export function alternativeFile(owner, approachId) {
  if (owner.group === 'prep') {
    const slug = owner.id.slice(`prep-${owner.category}-`.length);
    return `imported/prepSimulators/alternatives/${slug}--${approachId}.tsx`;
  }
  if (owner.group === 'imported') {
    return `imported/simulators/alternatives/${owner.id}--${approachId}.tsx`;
  }
  return `curatedAlternatives/${owner.id}--${approachId}.tsx`;
}

/**
 * Alternate-solution replays (`<problemId>--<approachId>`) are not problems of
 * their own: each one is listed under its problem in problemVariants.json and
 * authored in the file `alternativeFile` names. A listed id gets a catalog row
 * only when that file exists.
 */
export function alternativeRows(rows, variants, hasFile) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const out = [];
  for (const [problemId, entry] of Object.entries(variants)) {
    const owner = byId.get(problemId);
    if (!owner) continue;
    for (const animationId of entry.animations ?? []) {
      if (!animationId.startsWith(`${problemId}--`)) continue;
      const approachId = animationId.slice(problemId.length + 2);
      if (!hasFile(alternativeFile(owner, approachId))) continue;
      // No manifest number: share links resolve a number to its problem.
      const { number: _number, ...base } = owner;
      out.push({
        ...base,
        id: animationId,
        summary: entry.labels?.[animationId] ?? owner.summary,
        alternative: true,
      });
    }
  }
  return out;
}

function buildLocalCatalog() {
  return validateCatalogSources([
    { source: 'curated source directories', rows: curatedFromSource() },
    {
      source: 'imported/manifest.ts',
      rows: parseJsonishArrayFile(path.join(SRC, 'imported/manifest.ts'), (p) => ({
        id: p.id,
        title: p.title,
        difficulty: p.difficulty ?? 'Medium',
        tags: p.tags ?? [],
        // Prefer the longer visual/ask blurb over the short pattern label.
        summary: p.visual || p.ask || p.pattern || '',
        tier: 'imported',
        group: 'imported',
        category: p.category ?? 'imported',
        ...(p.number ? { number: String(p.number) } : {}),
      })),
    },
    {
      source: 'imported/prepManifest.ts',
      rows: parseJsonishArrayFile(path.join(SRC, 'imported/prepManifest.ts'), (p) => ({
        id: p.id,
        title: p.title,
        difficulty: p.difficulty ?? 'Medium',
        tags: p.tags ?? [],
        summary: p.visual || p.ask || p.pattern || '',
        tier: 'prep',
        group: 'prep',
        category: p.topic ?? 'prep',
        ...(p.number ? { number: String(p.number) } : {}),
      })),
    },
  ]);
}

export function stableManifestGeneratedAt(
  previous,
  next,
  { sourceDateEpoch = process.env.SOURCE_DATE_EPOCH, now = new Date() } = {},
) {
  if (previous && typeof previous === 'object' && typeof previous.generatedAt === 'string') {
    const { generatedAt, ...previousBody } = previous;
    if (JSON.stringify(previousBody) === JSON.stringify(next)) return generatedAt;
  }
  if (/^\d+$/.test(sourceDateEpoch ?? '')) {
    return new Date(Number(sourceDateEpoch) * 1000).toISOString();
  }
  return now.toISOString();
}

function previousManifest() {
  try {
    return JSON.parse(fs.readFileSync(OUT, 'utf8'));
  } catch {
    return null;
  }
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const variants = loadVariants();
  const problemRows = buildLocalCatalog();
  // The reviewed inventory counts problem animations; alternate-solution
  // replays ride on top of it.
  if (STRICT) assertAnimationInventory(problemRows.map(({ id }) => id));
  const alternatives = alternativeRows(problemRows, variants, (file) =>
    fs.existsSync(path.join(SRC, file)),
  ).map(({ alternative: _alternative, ...row }) => row);
  const unique = validateCatalogSources([
    { source: 'problem animations', rows: problemRows },
    { source: 'alternate-solution replays', rows: alternatives },
  ]).sort((a, b) => a.id.localeCompare(b.id));

  const { problems, warnings } = buildProblems(unique, variants);
  for (const w of warnings) console.warn(w);

  if (unique.length < MIN_COUNT) {
    const msg = `Manifest count ${unique.length} is below minimum ${MIN_COUNT} — local parse likely broken.`;
    if (STRICT) {
      console.error(msg);
      process.exit(1);
    }
    console.warn(msg);
  }
  if (STRICT && warnings.length) {
    console.error(`--strict: ${warnings.length} variant integrity warning(s)`);
    process.exit(1);
  }

  // Stable content ids are derived from the authored problem folders.
  const TRAILING_HYPHEN_ALLOWLIST = new Set([
    'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
  ]);
  const trailingHyphen = unique.filter(
    (a) => typeof a.id === 'string' && a.id.endsWith('-') && !TRAILING_HYPHEN_ALLOWLIST.has(a.id),
  );
  if (trailingHyphen.length) {
    const msg = `Animation ids must not end with '-': ${trailingHyphen.map((a) => a.id).join(', ')}`;
    if (STRICT) {
      console.error(msg);
      process.exit(1);
    }
    console.warn(msg);
  }

  const manifestBody = {
    version: 2,
    count: unique.length,
    problemCount: problems.length,
    animations: unique,
    problems,
  };
  const manifest = {
    version: manifestBody.version,
    generatedAt: stableManifestGeneratedAt(previousManifest(), manifestBody),
    count: manifestBody.count,
    problemCount: manifestBody.problemCount,
    animations: manifestBody.animations,
    problems: manifestBody.problems,
  };

  const json = JSON.stringify(manifest, null, 2) + '\n';
  const curatedEntries = curatedEntriesFromSource();
  const curatedBarrel = renderCuratedBarrel(curatedEntries);
  const publicCuratedLoaders = renderPublicCuratedLoaders(curatedEntries);

  if (CHECK) {
    const currentManifest = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    const currentBarrel = fs.existsSync(CURATED_BARREL)
      ? fs.readFileSync(CURATED_BARREL, 'utf8')
      : '';
      const currentPublicLoaders = fs.existsSync(PUBLIC_CURATED_LOADERS)
        ? fs.readFileSync(PUBLIC_CURATED_LOADERS, 'utf8')
        : '';
      if (
        currentManifest !== json ||
        currentBarrel !== curatedBarrel ||
        currentPublicLoaders !== publicCuratedLoaders
      ) {
        console.error(
          'Animation manifest or generated curated registries are out of date — run `npm --workspace @linear-anim/animations run build:manifest`.',
        );
        process.exit(1);
      }
      console.log(`Animation manifest and curated registries are up to date (${unique.length} animations).`);
      process.exit(0);
    }

    fs.writeFileSync(OUT, json);
    fs.writeFileSync(CURATED_BARREL, curatedBarrel);
    fs.writeFileSync(PUBLIC_CURATED_LOADERS, publicCuratedLoaders);
    // Keep served CDN copy in sync when dist/ already exists (local publish / Docker).

    console.log(
      `Wrote ${unique.length} animations · ${problems.length} problems → ${path.relative(ROOT, OUT)}`,
    );
    const byTier = {};
    for (const a of unique) byTier[a.tier] = (byTier[a.tier] ?? 0) + 1;
    console.log('By tier:', byTier);
    const multi = problems.filter((p) => p.animations.length > 1);
    if (multi.length) {
      console.log(
        `Multi-animation problems: ${multi.map((p) => `${p.id}(${p.animations.length})`).join(', ')}`,
      );
    }
  }
